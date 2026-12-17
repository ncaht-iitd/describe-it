"""Describe service: alt text and a long description for one image, from any configured model.

Run locally (from the `services` folder):
    uvicorn describe_service.main:app --reload --port 8001

Only the gateway (Describe-it server) should call this service. Every /v1 request must send
SERVICE_TOKEN in the X-Service-Token header. Without SERVICE_TOKEN set, only requests from this
same computer are served (local development); a deployed copy must always set it.
"""
import base64
import json
import os
import re
import secrets
from pathlib import Path

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from describeit_models import GenerationError, available_models, find_model, generate

load_dotenv(Path(__file__).with_name(".env"))

PROMPTS_DIR = Path(__file__).with_name("prompts")
DEFAULT_PROMPT = os.environ.get("DEFAULT_PROMPT", "describe-v2")
MAX_IMAGE_BYTES = 10 * 1024 * 1024
ALLOWED_TYPES = {"image/png", "image/jpeg", "image/webp", "image/gif"}

app = FastAPI(title="Describe-it Describe service", version="1.0.0")


LOCAL_CLIENTS = {"127.0.0.1", "::1", "localhost"}


def require_token(request: Request, x_service_token: str | None = Header(default=None)) -> None:
    expected = os.environ.get("SERVICE_TOKEN", "")
    if not expected:
        # No token configured: fine on a developer's own computer, never on a public address,
        # where anyone could otherwise spend the model API keys.
        if request.client is None or request.client.host not in LOCAL_CLIENTS:
            raise HTTPException(status_code=503, detail="SERVICE_TOKEN is not set on the Describe service.")
        return
    if not x_service_token or not secrets.compare_digest(x_service_token, expected):
        raise HTTPException(status_code=401, detail="Missing or wrong service token.")


# ---------- prompts ----------

def prompt_versions() -> list[str]:
    return sorted(p.stem for p in PROMPTS_DIR.glob("describe-v*.md"))


PARTS = ("alt_text", "long_description")
SECTION_FOR = {"alt_text": "ALT_TEXT", "long_description": "LONG_DESCRIPTION"}


def read_sections(version: str) -> dict[str, str]:
    """The prompt file's sections, keyed by heading: {"SYSTEM": ..., "ALT_TEXT": ..., "USER": ...}."""
    if version not in prompt_versions():
        raise HTTPException(status_code=400, detail=f"Unknown prompt version: {version}")
    text = (PROMPTS_DIR / f"{version}.md").read_text(encoding="utf-8")
    text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
    parts = re.split(r"^=== ([A-Z_]+) ===[ \t]*$", text, flags=re.M)
    return {name: body.strip() for name, body in zip(parts[1::2], parts[2::2])}


def load_prompt(version: str, outputs: list[str] | None = None) -> tuple[str, str]:
    """System and user text asking for `outputs` (alt_text and/or long_description)."""
    outputs = [p for p in PARTS if p in (outputs or PARTS)]
    sections = read_sections(version)
    if "SYSTEM" not in sections or "USER" not in sections:
        raise HTTPException(status_code=500, detail=f"Prompt {version} needs SYSTEM and USER sections.")

    if not all(SECTION_FOR[p] in sections for p in PARTS):
        # Older prompts (describe-v1) are one block that always asks for both
        if outputs != list(PARTS):
            raise HTTPException(status_code=400, detail=f"Prompt {version} always writes both; use describe-v2 or later.")
        return sections["SYSTEM"], sections["USER"]

    asked = [sections[SECTION_FOR[p]] for p in outputs]
    if len(asked) == 1:
        tasks = "Write one thing:\n\n" + asked[0]
    else:
        tasks = "Write two things:\n\n" + "\n\n".join(f"{i}. {t}" for i, t in enumerate(asked, 1))
    shape = "{" + ", ".join(f'"{p}": "..."' for p in outputs) + "}"
    system = "\n\n".join(filter(None, [
        sections["SYSTEM"],
        tasks,
        sections.get("RULES", ""),
        f"Respond with JSON only, no other text, in exactly this form:\n{shape}",
    ]))
    return system, sections["USER"]


# ---------- output parsing ----------

def parse_description(text: str, outputs: list[str] | None = None) -> dict:
    """Pull {"alt_text", "long_description"} out of a model's answer (parts not asked for are "").

    Models sometimes wrap JSON in ``` fences or add a sentence around it.
    """
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip(), flags=re.I)
    candidates = [cleaned]
    match = re.search(r"\{.*\}", cleaned, flags=re.S)
    if match:
        candidates.append(match.group(0))
    for candidate in candidates:
        try:
            data = json.loads(candidate)
        except json.JSONDecodeError:
            continue
        if not isinstance(data, dict):
            continue
        wanted = outputs or list(PARTS)
        found = {p: str(data.get(p, "") or "").strip() if p in wanted else "" for p in PARTS}
        if all(found[p] for p in wanted):
            return found
    raise GenerationError("The model's answer was not in the expected format. Try again or choose another model.")


# ---------- API ----------

class Context(BaseModel):
    subject: str = ""
    grade: str = ""
    chapter: str = ""
    caption: str = ""
    extra: str = Field(default="", description="Anything else the model should know")


class DescribeRequest(BaseModel):
    image_base64: str
    media_type: str = "image/png"
    model: str
    prompt_version: str | None = None
    context: Context = Context()
    # What to write: the alt text, the long description, or both (the default)
    outputs: list[Literal["alt_text", "long_description"]] = Field(default_factory=lambda: list(PARTS))

    @field_validator("outputs")
    @classmethod
    def at_least_one(cls, value: list[str]) -> list[str]:
        if not value:
            raise ValueError("Ask for alt_text, long_description or both.")
        return [p for p in PARTS if p in value]


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "service": "describe", "models": len(available_models())}


@app.get("/v1/models", dependencies=[Depends(require_token)])
def models() -> dict:
    return {
        "models": [m.public() for m in available_models()],
        "prompt_versions": prompt_versions(),
        "default_prompt": DEFAULT_PROMPT,
    }


@app.post("/v1/describe", dependencies=[Depends(require_token)])
def describe(req: DescribeRequest) -> dict:
    model = find_model(req.model)
    if model is None:
        raise HTTPException(status_code=400, detail=f"Model not available: {req.model}")
    if req.media_type not in ALLOWED_TYPES:
        raise HTTPException(status_code=415, detail=f"Unsupported image type: {req.media_type}")
    try:
        image = base64.b64decode(req.image_base64, validate=True)
    except ValueError:
        raise HTTPException(status_code=400, detail="image_base64 is not valid base64.")
    if not image or len(image) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="The image is empty or larger than 10 MB.")

    version = req.prompt_version or DEFAULT_PROMPT
    system, user_template = load_prompt(version, req.outputs)
    ctx = req.context
    user = user_template.format(
        subject=ctx.subject or "not given",
        grade=ctx.grade or "not given",
        chapter=ctx.chapter or "not given",
        caption=ctx.caption or "not given",
        extra=f"Other notes: {ctx.extra}" if ctx.extra else "",
    ).strip()

    try:
        result = generate(model, system, user, image, req.media_type)
        parsed = parse_description(result.text, req.outputs)
    except GenerationError as exc:
        raise HTTPException(status_code=502, detail=str(exc))

    return {
        **parsed,
        "model": {"id": model.id, "label": model.label, "provider": model.provider, "name": result.model},
        "prompt_version": version,
        "outputs": req.outputs,
        "usage": {"input_tokens": result.input_tokens, "output_tokens": result.output_tokens},
        "seconds": result.seconds,
    }
