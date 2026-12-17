// Accounts and tactile requests, end to end against an in-memory MongoDB.
process.env.AUTH_PER_15_MINUTES = "1000";
process.env.ADMIN_EMAILS = "boss@example.org";

const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const request = require("supertest");
const sharp = require("sharp");
const { MongoMemoryServer } = require("mongodb-memory-server-core");

const app = require("../app");
const User = require("../models/User");
const Session = require("../models/Session");
const TactileRequest = require("../models/TactileRequest");

let mongo;
let png;

before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await User.init(); // build the unique email index before tests race to sign up
  png = await sharp({ create: { width: 3000, height: 1000, channels: 3, background: "#fff" } }).png().toBuffer();
});

after(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), Session.deleteMany({}), TactileRequest.deleteMany({})]);
});

const signup = (email = "asha@example.org", password = "correct horse", name = "Asha") =>
  request(app).post("/api/auth/signup").send({ name, email, password });

const bearer = (token) => ({ Authorization: `Bearer ${token}` });

const sendRequest = (token, description = "A labelled diagram of the heart.") =>
  request(app).post("/api/tactile-requests").set(bearer(token))
    .field("description", description).field("additionalInfo", "Raised outlines please")
    .attach("image", png, { filename: "heart.png", contentType: "image/png" });

// ---------- accounts ----------

test("signing up creates an account, signs you in and never stores the password", async () => {
  const res = await signup("  Asha@Example.org ").expect(201);
  assert.ok(res.body.token);
  assert.deepEqual(res.body.user, { id: res.body.user.id, name: "Asha", email: "asha@example.org", isAdmin: false });

  const stored = await User.findOne({ email: "asha@example.org" }).select("+password_hash").lean();
  assert.match(stored.password_hash, /^scrypt\$/);
  assert.ok(!JSON.stringify(stored).includes("correct horse"));

  const me = await request(app).get("/api/me").set(bearer(res.body.token)).expect(200);
  assert.equal(me.body.user.email, "asha@example.org");
});

test("sign up checks the name, email and password", async () => {
  assert.match((await signup("asha@example.org", "short").expect(400)).body.error, /at least 8/);
  assert.match((await signup("not-an-email").expect(400)).body.error, /valid email/);
  assert.match((await signup("asha@example.org", "long enough", "").expect(400)).body.error, /name/);
});

test("one account per email, whatever the capitals", async () => {
  await signup("asha@example.org").expect(201);
  const res = await signup("ASHA@example.org").expect(409);
  assert.match(res.body.error, /already exists/);
});

test("logging in works with the right password only, with the same message for unknown emails", async () => {
  await signup().expect(201);
  const ok = await request(app).post("/api/auth/login").send({ email: "ASHA@example.org", password: "correct horse" }).expect(200);
  assert.ok(ok.body.token);

  const wrong = await request(app).post("/api/auth/login").send({ email: "asha@example.org", password: "wrong horse" }).expect(401);
  const unknown = await request(app).post("/api/auth/login").send({ email: "nobody@example.org", password: "wrong horse" }).expect(401);
  assert.equal(wrong.body.error, unknown.body.error);
});

test("logging out ends that session only", async () => {
  const first = (await signup().expect(201)).body.token;
  const second = (await request(app).post("/api/auth/login").send({ email: "asha@example.org", password: "correct horse" })).body.token;

  await request(app).post("/api/auth/logout").set(bearer(first)).expect(200);
  assert.equal((await request(app).get("/api/me").set(bearer(first))).body.user, null);
  assert.equal((await request(app).get("/api/me").set(bearer(second))).body.user.name, "Asha");
});

test("a made-up or expired token is not signed in", async () => {
  assert.equal((await request(app).get("/api/me").set(bearer("made-up"))).body.user, null);
  const token = (await signup().expect(201)).body.token;
  await Session.updateMany({}, { expires_at: new Date(Date.now() - 1000) });
  assert.equal((await request(app).get("/api/me").set(bearer(token))).body.user, null);
});

test("admins are users with the admin role or an email in ADMIN_EMAILS", async () => {
  const boss = (await signup("boss@example.org").expect(201)).body;
  assert.equal(boss.user.isAdmin, true);

  const token = (await signup("staff@example.org").expect(201)).body.token;
  await User.updateOne({ email: "staff@example.org" }, { role: "admin" });
  assert.equal((await request(app).get("/api/me").set(bearer(token))).body.user.isAdmin, true);
});

// ---------- tactile requests ----------

test("a tactile request needs you to be logged in", async () => {
  await request(app).post("/api/tactile-requests").field("description", "x").expect(401);
  await request(app).get("/api/tactile-requests").expect(401);
});

test("sending a request stores a resized copy of the image", async () => {
  const token = (await signup().expect(201)).body.token;
  const res = await sendRequest(token).expect(201);
  assert.equal(res.body.data.status, "Requested");
  assert.equal(res.body.data.additionalInfo, "Raised outlines please");
  assert.equal(res.body.data.hasImage, true);
  assert.ok(res.body.data.estimatedCompletionDate);

  const image = await request(app).get(`/api/tactile-requests/${res.body.data.id}/image`).set(bearer(token))
    .buffer(true).parse((r, cb) => { const c = []; r.on("data", (d) => c.push(d)); r.on("end", () => cb(null, Buffer.concat(c))); })
    .expect(200);
  assert.equal(image.headers["content-type"], "image/png");
  const meta = await sharp(image.body).metadata();
  assert.equal(meta.width, 2000); // shrunk from 3000
});

test("a request needs an image that really is an image, and a description", async () => {
  const token = (await signup().expect(201)).body.token;
  await request(app).post("/api/tactile-requests").set(bearer(token)).field("description", "x").expect(400);
  await request(app).post("/api/tactile-requests").set(bearer(token))
    .attach("image", png, { filename: "a.png", contentType: "image/png" }).expect(400);
  const res = await request(app).post("/api/tactile-requests").set(bearer(token)).field("description", "x")
    .attach("image", Buffer.from("not an image"), { filename: "a.png", contentType: "image/png" }).expect(400);
  assert.match(res.body.error, /not an image/);
});

test("users see only their own requests; admins can see everyone's", async () => {
  const asha = (await signup("asha@example.org").expect(201)).body.token;
  const ravi = (await signup("ravi@example.org", "correct horse", "Ravi").expect(201)).body.token;
  const boss = (await signup("boss@example.org", "correct horse", "Boss").expect(201)).body.token;
  const ashaReq = (await sendRequest(asha, "Asha's diagram")).body.data;
  await sendRequest(ravi, "Ravi's diagram");

  const own = (await request(app).get("/api/tactile-requests").set(bearer(asha))).body.data;
  assert.deepEqual(own.map((r) => r.description), ["Asha's diagram"]);
  // ?all=true does nothing for someone who is not an admin
  assert.equal((await request(app).get("/api/tactile-requests?all=true").set(bearer(asha))).body.data.length, 1);
  await request(app).get(`/api/tactile-requests/${ashaReq.id}/image`).set(bearer(ravi)).expect(404);

  const all = (await request(app).get("/api/tactile-requests?all=true").set(bearer(boss))).body.data;
  assert.equal(all.length, 2);
  assert.ok(all.some((r) => r.userName === "Asha" && r.userEmail === "asha@example.org"));
  await request(app).get(`/api/tactile-requests/${ashaReq.id}/image`).set(bearer(boss)).expect(200);
});

test("only admins change a request's status and date", async () => {
  const asha = (await signup("asha@example.org").expect(201)).body.token;
  const boss = (await signup("boss@example.org").expect(201)).body.token;
  const { id } = (await sendRequest(asha)).body.data;

  await request(app).patch(`/api/tactile-requests/${id}`).set(bearer(asha)).send({ status: "Completed" }).expect(403);
  await request(app).patch(`/api/tactile-requests/${id}`).set(bearer(boss)).send({ status: "Finished" }).expect(400);

  const res = await request(app).patch(`/api/tactile-requests/${id}`).set(bearer(boss))
    .send({ status: "In Progress", estimatedCompletionDate: "2027-01-15T00:00:00.000Z" }).expect(200);
  assert.equal(res.body.data.status, "In Progress");
  assert.equal(res.body.data.estimatedCompletionDate, "2027-01-15T00:00:00.000Z");
});

test("the person who asked, or an admin, can delete a request", async () => {
  const asha = (await signup("asha@example.org").expect(201)).body.token;
  const ravi = (await signup("ravi@example.org").expect(201)).body.token;
  const boss = (await signup("boss@example.org").expect(201)).body.token;
  const first = (await sendRequest(asha)).body.data.id;
  const second = (await sendRequest(asha)).body.data.id;

  await request(app).delete(`/api/tactile-requests/${first}`).set(bearer(ravi)).expect(404);
  await request(app).delete(`/api/tactile-requests/${first}`).set(bearer(asha)).expect(200);
  await request(app).delete(`/api/tactile-requests/${second}`).set(bearer(boss)).expect(200);
  assert.equal(await TactileRequest.countDocuments(), 0);
});
