import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getAllTactileRequests, updateTactileRequestStatus, deleteTactileRequest, isAdmin } from '../services/authService';
import { Alert, Dialog, StatusTag, shortDate } from './ui';
import { LoadingStatus, EmptyIcon, Reveal } from './Motion';

const STATUSES = ['Requested', 'In Progress', 'Completed', 'Rejected'];
const toDateInput = (iso) => (iso ? new Date(iso).toISOString().slice(0, 10) : '');

// Admins: every user's tactile requests. Change status and expected date, view, or delete.
const AdminDashboard = () => {
  const navigate = useNavigate();
  const [requests, setRequests] = useState(null);
  const [filter, setFilter] = useState('all');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [deleting, setDeleting] = useState(null);

  useEffect(() => { document.title = 'All requests | Describe-it'; }, []);

  const load = async () => {
    try {
      setRequests(await getAllTactileRequests());
    } catch (err) {
      setRequests([]);
      setError(err.message || 'The requests could not be loaded.');
    }
  };

  useEffect(() => {
    isAdmin().then((yes) => (yes ? load() : navigate('/dashboard', { replace: true })));
  }, [navigate]);

  const update = async (r, changes, done) => {
    setBusyId(r.id);
    setError('');
    try {
      const saved = await updateTactileRequestStatus(r.id, changes.status ?? r.status, changes.estimatedCompletionDate);
      setRequests((list) => list.map((x) => (x.id === r.id ? { ...x, ...saved, imagePreview: x.imagePreview } : x)));
      setMessage(done);
    } catch (err) {
      setError(err.message || 'The request could not be updated.');
    } finally {
      setBusyId(null);
    }
  };

  const remove = async () => {
    const r = deleting;
    setDeleting(null);
    try {
      await deleteTactileRequest(r.id);
      setRequests((list) => list.filter((x) => x.id !== r.id));
      setMessage(`The request from ${r.userName} was deleted.`);
    } catch (err) {
      setError(err.message || 'The request could not be deleted.');
    }
  };

  const counts = useMemo(() => Object.fromEntries(STATUSES.map((s) => [s, (requests || []).filter((r) => r.status === s).length])), [requests]);
  const shown = (requests || []).filter((r) => filter === 'all' || r.status === filter);

  return (
    <div className="page">
      <h1 className="text-h1 mb-2">All requests</h1>
      <p className="text-muted mb-6">Tactile requests from every user. Changes are saved straight away.</p>

      {requests === null && <LoadingStatus>Loading requests…</LoadingStatus>}
      {error && <Alert type="error" className="mb-4">{error}</Alert>}
      <p aria-live="polite" className="sr-only">{message}</p>

      {requests && (
        <div role="group" aria-label="Show requests" className="flex flex-wrap gap-2 mb-6">
          {[['all', `All (${requests.length})`], ...STATUSES.map((s) => [s, `${s} (${counts[s]})`])].map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={`chip min-h-[44px] px-4 text-small font-bold transition-colors duration-150 ${filter === value ? 'bg-accent-tint border-accent text-accent' : 'hover:border-accent'}`}
            >
              {filter === value && <span aria-hidden="true">✓</span>} {label}
            </button>
          ))}
        </div>
      )}

      {requests && shown.length === 0 && (
        <div className="card p-6 flex items-center gap-4 text-muted"><EmptyIcon size={56} /> No requests here.</div>
      )}

      {shown.length > 0 && (
        <Reveal as="ul" stagger className="grid gap-4 list-none p-0 m-0">
          {shown.map((r) => (
            <li key={r.id} className="card p-4 grid gap-4 md:grid-cols-[7rem_minmax(0,1fr)_auto] md:items-center">
              <div className="w-full md:w-28 h-28 rounded-control border-theme border-line bg-white flex items-center justify-center overflow-hidden">
                {r.imagePreview ? <img src={r.imagePreview} alt="" className="w-full h-full object-contain p-1" /> : <span className="text-caption text-muted">No image</span>}
              </div>
              <div className="min-w-0">
                <p className="font-bold">{r.userName} <span className="font-normal text-muted text-small">{r.userEmail}</span></p>
                <p className="line-clamp-2 mt-1">{r.description}</p>
                <p className="text-caption text-muted mt-1">Requested {shortDate(r.requestDate)}</p>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label htmlFor={`status-${r.id}`} className="block text-caption font-bold mb-1">Status</label>
                  <select
                    id={`status-${r.id}`}
                    value={r.status}
                    disabled={busyId === r.id}
                    onChange={(e) => update(r, { status: e.target.value }, `Status changed to ${e.target.value}.`)}
                    className="field min-h-[44px] w-auto text-small"
                  >
                    {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor={`date-${r.id}`} className="block text-caption font-bold mb-1">Expected by</label>
                  <input
                    id={`date-${r.id}`}
                    type="date"
                    value={toDateInput(r.estimatedCompletionDate)}
                    disabled={busyId === r.id}
                    onChange={(e) => update(
                      r,
                      { estimatedCompletionDate: e.target.value ? new Date(`${e.target.value}T00:00:00Z`).toISOString() : null },
                      'Expected date changed.',
                    )}
                    className="field min-h-[44px] w-auto text-small"
                  />
                </div>
                <button type="button" onClick={() => setViewing(r)} className="btn-secondary min-h-[44px] px-4">
                  View<span className="sr-only"> request from {r.userName}</span>
                </button>
                <button type="button" onClick={() => setDeleting(r)} className="min-h-[44px] px-4 rounded-control font-bold text-error hover:underline">
                  Delete<span className="sr-only"> request from {r.userName}</span>
                </button>
              </div>
            </li>
          ))}
        </Reveal>
      )}

      <Dialog open={Boolean(viewing)} onClose={() => setViewing(null)} title="Request details" wide>
        {viewing && (
          <div className="space-y-4">
            <p><strong>From:</strong> {viewing.userName} ({viewing.userEmail})</p>
            {viewing.imagePreview && <img src={viewing.imagePreview} alt="The image for this request" className="w-full max-h-[28rem] object-contain rounded-control border-theme border-line bg-white p-2" />}
            <p><strong>Status:</strong> <StatusTag status={viewing.status} /></p>
            <div><h3 className="font-bold mb-1">Description</h3><p className="whitespace-pre-line">{viewing.description}</p></div>
            {viewing.additionalInfo && <div><h3 className="font-bold mb-1">Additional information</h3><p>{viewing.additionalInfo}</p></div>}
            <p><strong>Requested:</strong> {shortDate(viewing.requestDate)}{viewing.estimatedCompletionDate ? ` · expected by ${shortDate(viewing.estimatedCompletionDate)}` : ''}</p>
          </div>
        )}
      </Dialog>

      <Dialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Delete this request?"
        footer={(
          <>
            <button type="button" onClick={() => setDeleting(null)} className="btn-secondary">Keep it</button>
            <button type="button" onClick={remove} className="btn-primary !bg-[var(--error)]">Delete</button>
          </>
        )}
      >
        {deleting && <p>The request from {deleting.userName} and its image will be deleted for good.</p>}
      </Dialog>
    </div>
  );
};

export default AdminDashboard;
