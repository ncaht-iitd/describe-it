import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import PropTypes from 'prop-types';
import { AlertCircle, CheckCircle2, Info, UploadCloud, X } from 'lucide-react';

// Small building blocks from the design guide (section 6), shared by the tool and account pages
// so every page looks and behaves the same: alerts, status tags, a file picker, a progress bar,
// a dialog and a page header.

/** Page title with an optional breadcrumb back to a parent page and an intro line. */
export function PageHeader({ title, intro, parent }) {
  useEffect(() => { document.title = `${title} | Describe-it`; }, [title]);
  return (
    <>
      {parent && (
        <nav aria-label="Breadcrumb" className="mb-4 text-small">
          <Link to={parent.to}>{parent.label}</Link>
        </nav>
      )}
      <h1 className="text-h1 mb-3">{title}</h1>
      {intro && <p className="text-body-lg text-muted prose-measure mb-8">{intro}</p>}
    </>
  );
}
PageHeader.propTypes = {
  title: PropTypes.string.isRequired,
  intro: PropTypes.node,
  parent: PropTypes.shape({ to: PropTypes.string, label: PropTypes.string }),
};

const ALERT = {
  error: { Icon: AlertCircle, cls: 'border-[var(--error)] text-error', label: 'Problem' },
  success: { Icon: CheckCircle2, cls: 'border-[var(--success)] text-success', label: 'Done' },
  info: { Icon: Info, cls: 'border-accent bg-accent-tint text-ink', label: 'Note' },
};

/** Icon + bold label + text. Errors are announced (role="alert"); the others politely. */
export function Alert({ type = 'info', title, children, className = '' }) {
  const { Icon, cls, label } = ALERT[type];
  return (
    <div role={type === 'error' ? 'alert' : 'status'} className={`flex gap-3 items-start p-4 rounded-control border-2 bg-surface ${cls} ${className}`}>
      <Icon className="w-6 h-6 shrink-0 mt-0.5" aria-hidden="true" />
      <div className="min-w-0">
        <p className="font-bold">{title || label}</p>
        {children && <div className="text-ink mt-1">{children}</div>}
      </div>
    </div>
  );
}
Alert.propTypes = { type: PropTypes.oneOf(['error', 'success', 'info']), title: PropTypes.node, children: PropTypes.node, className: PropTypes.string };

const STATUS = {
  Requested: 'border-accent text-accent',
  'In Progress': 'border-[var(--ink)] text-ink',
  Completed: 'border-[var(--success)] text-success',
  Generated: 'border-[var(--success)] text-success',
  Rejected: 'border-[var(--error)] text-error',
};

/** Request status as text in a pill; colour is never the only signal. */
export function StatusTag({ status }) {
  const label = status === 'Generated' ? 'Completed' : status || 'Unknown';
  return <span className={`chip font-bold border-2 ${STATUS[status] || ''}`}>{label}</span>;
}
StatusTag.propTypes = { status: PropTypes.string };

/** A labelled file input that also accepts drag and drop. The native input stays focusable. */
export function FilePicker({ label, hint, accept, multiple = false, files = [], onChange, disabled = false }) {
  const id = useId();
  const [over, setOver] = useState(false);
  const pick = (list) => { if (!disabled && list?.length) onChange(Array.from(list)); };
  const names = files.map((f) => f.name);

  return (
    <div>
      <span className="field-label" id={`${id}-label`}>{label}</span>
      <label
        htmlFor={id}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files); }}
        className={`group flex flex-col items-center justify-center gap-2 p-6 text-center rounded-card border-2 border-dashed cursor-pointer transition-colors duration-150
          focus-within:border-accent focus-within:bg-accent-tint
          ${over ? 'border-accent bg-accent-tint' : 'border-control bg-surface hover:border-accent'} ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
      >
        <UploadCloud className="w-9 h-9 text-accent transition-transform duration-200 group-hover:-translate-y-0.5" aria-hidden="true" />
        <span className="font-bold text-label">{multiple ? 'Choose files' : 'Choose a file'} <span className="font-normal text-muted">or drop {multiple ? 'them' : 'it'} here</span></span>
        {hint && <span id={`${id}-hint`} className="text-caption text-muted">{hint}</span>}
        <input
          id={id}
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          onChange={(e) => pick(e.target.files)}
          aria-labelledby={`${id}-label`}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className="sr-only"
        />
      </label>
      <p aria-live="polite" className="mt-2 text-small empty:hidden">
        {names.length === 1 && <>Selected: <strong>{names[0]}</strong></>}
        {names.length > 1 && <><strong>{names.length} files</strong> selected: {names.slice(0, 3).join(', ')}{names.length > 3 ? '…' : ''}</>}
      </p>
    </div>
  );
}
FilePicker.propTypes = {
  label: PropTypes.string.isRequired,
  hint: PropTypes.string,
  accept: PropTypes.string,
  multiple: PropTypes.bool,
  files: PropTypes.array,
  onChange: PropTypes.func.isRequired,
  disabled: PropTypes.bool,
};

/** Progress with a visible percentage and a native progressbar role. */
export function ProgressBar({ value, label, done = false }) {
  return (
    <div>
      <div className="flex justify-between text-small mb-2">
        <span className="font-bold">{label}</span>
        <span>{Math.round(value)}%</span>
      </div>
      <div role="progressbar" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}
        className="h-3 rounded-full bg-accent-tint border-theme border-line overflow-hidden">
        <div className={`h-full rounded-full transition-[width] duration-500 ease-out ${done ? 'bg-[var(--success)]' : 'bg-accent'}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}
ProgressBar.propTypes = { value: PropTypes.number.isRequired, label: PropTypes.string.isRequired, done: PropTypes.bool };

/** Modal dialog on the native <dialog>: Esc closes, focus stays inside and returns afterwards. */
export function Dialog({ open, onClose, title, children, footer, wide = false }) {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-title`}
      onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className={`dialog p-0 rounded-card border-theme border-line bg-surface text-ink w-[calc(100%-2rem)] ${wide ? 'max-w-3xl' : 'max-w-lg'}`}
    >
      {open && (
        <div className="p-6">
          <div className="flex items-start justify-between gap-4 mb-4">
            <h2 id={`${id}-title`} className="text-h2">{title}</h2>
            <button type="button" onClick={onClose} className="shrink-0 inline-flex items-center justify-center w-11 h-11 rounded-control hover:bg-accent-tint" aria-label="Close">
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
          {children}
          {footer && <div className="mt-6 flex flex-wrap justify-end gap-3">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}
Dialog.propTypes = {
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  title: PropTypes.node.isRequired,
  children: PropTypes.node,
  footer: PropTypes.node,
  wide: PropTypes.bool,
};

/** Date in the site's style, e.g. "17 Dec 2026". */
export const shortDate = (iso) => {
  if (!iso) return '';
  try { return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(new Date(iso)); } catch { return ''; }
};
