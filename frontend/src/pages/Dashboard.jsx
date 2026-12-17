import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import {
  getCurrentUser, getUserTactileRequests, getPendingTactileRequest, submitTactileRequest, clearPendingTactileRequest,
} from '../services/authService';
import { Alert, Dialog, StatusTag, shortDate } from '../components/ui';
import { LoadingStatus, EmptyIcon, Reveal } from '../components/Motion';

// "My requests": a signed-in user's tactile requests, plus a request started before logging in.
const Dashboard = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [user, setUser] = useState(null);
  const [requests, setRequests] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [pending, setPending] = useState(() => getPendingTactileRequest());
  const [pendingInfo, setPendingInfo] = useState(() => getPendingTactileRequest()?.additionalInfo || '');
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState(location.state?.justRequested ? { type: 'success', text: 'Your request was sent.' } : null);
  const [selected, setSelected] = useState(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => { document.title = 'My requests | Describe-it'; }, []);

  const load = async () => {
    try {
      setRequests(await getUserTactileRequests());
      setLoadError('');
    } catch (err) {
      setRequests([]);
      setLoadError(err.message || 'Your requests could not be loaded.');
    }
  };

  useEffect(() => {
    getCurrentUser()
      .then((u) => {
        if (!u) { navigate('/login'); return; }
        setUser(u);
        load();
      })
      .catch(() => navigate('/login'));
  }, [navigate]);

  const sendPending = async () => {
    setSending(true);
    setNotice(null);
    try {
      const blob = await (await fetch(pending.imageDataUrl)).blob();
      await submitTactileRequest(new File([blob], 'image', { type: blob.type }), pending.description, pendingInfo);
      clearPendingTactileRequest();
      setPending(null);
      setNotice({ type: 'success', text: 'Your request was sent.' });
      load();
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'Your request could not be sent. Try again.' });
    } finally {
      setSending(false);
    }
  };

  const discard = () => {
    clearPendingTactileRequest();
    setPending(null);
    setConfirmDiscard(false);
    setNotice({ type: 'success', text: 'The unsent request was removed.' });
  };

  if (!user) return <div className="page"><LoadingStatus>Checking your account…</LoadingStatus></div>;

  return (
    <div className="page">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="text-h1">My requests</h1>
          <p className="text-muted mt-1">Signed in as {user.name} ({user.email})</p>
        </div>
        <Link to="/describe-image" className="btn-primary"><Plus className="w-5 h-5" aria-hidden="true" /> New request</Link>
      </div>

      {notice && <Alert type={notice.type} className="mb-6">{notice.text}</Alert>}

      {pending && (
        <section aria-labelledby="pending-title" className="card p-6 mb-8 border-2 border-accent reveal-in">
          <h2 id="pending-title" className="text-h2 mb-1">Not sent yet</h2>
          <p className="text-muted mb-5">You started this request before logging in. Check it and send it.</p>
          <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            {pending.imageDataUrl && (
              <img src={pending.imageDataUrl} alt="The image for this request" className="w-full max-h-72 object-contain rounded-control border-theme border-line bg-white p-2" />
            )}
            <div>
              <h3 className="font-bold mb-1">Description</h3>
              <p className="p-3 rounded-control bg-accent-tint mb-4 whitespace-pre-line">{pending.description}</p>
              <label htmlFor="pending-info" className="field-label">Anything else the tactile artist should know? <span className="font-normal text-muted">(optional)</span></label>
              <textarea id="pending-info" rows={3} value={pendingInfo} onChange={(e) => setPendingInfo(e.target.value)} className="field py-3" />
              <div className="mt-4 flex flex-wrap gap-3">
                <button type="button" onClick={sendPending} aria-disabled={sending} className="btn-primary">
                  {sending ? 'Sending…' : 'Send request'}
                </button>
                <button type="button" onClick={() => setConfirmDiscard(true)} className="btn-secondary">Remove</button>
              </div>
            </div>
          </div>
        </section>
      )}

      <h2 className="text-h2 mb-4">Your tactile requests</h2>
      {requests === null && <LoadingStatus>Loading your requests…</LoadingStatus>}
      {loadError && <Alert type="error" className="mb-4">{loadError}</Alert>}
      {requests?.length === 0 && !loadError && (
        <div className="card p-6 flex flex-col sm:flex-row gap-5 items-start">
          <EmptyIcon />
          <div>
            <h3 className="text-h3 mb-2">No requests yet</h3>
            <p className="text-muted mb-4">Upload an image, get a description, and ask for a tactile version.</p>
            <Link to="/describe-image" className="btn-secondary">Describe an image</Link>
          </div>
        </div>
      )}
      {requests?.length > 0 && (
        <Reveal as="ul" stagger className="grid gap-4 list-none p-0 m-0">
          {requests.map((r) => (
            <li key={r.id} className="card p-4 flex flex-col sm:flex-row gap-4 sm:items-center hover:border-accent transition-colors duration-150">
              <div className="w-full sm:w-28 h-28 shrink-0 rounded-control border-theme border-line bg-white flex items-center justify-center overflow-hidden">
                {r.imagePreview
                  ? <img src={r.imagePreview} alt="" className="w-full h-full object-contain p-1" />
                  : <span className="text-caption text-muted">No image</span>}
              </div>
              <div className="flex-1 min-w-0">
                <p className="line-clamp-2">{r.description}</p>
                <p className="mt-2 text-caption text-muted">
                  Requested {shortDate(r.requestDate)}
                  {r.estimatedCompletionDate && r.status !== 'Completed' ? ` · expected by ${shortDate(r.estimatedCompletionDate)}` : ''}
                </p>
              </div>
              <div className="flex sm:flex-col items-center sm:items-end gap-3">
                <StatusTag status={r.status} />
                <button type="button" onClick={() => setSelected(r)} className="btn-secondary min-h-[44px] px-4">
                  Details<span className="sr-only">: request from {shortDate(r.requestDate)}</span>
                </button>
              </div>
            </li>
          ))}
        </Reveal>
      )}

      <Dialog open={Boolean(selected)} onClose={() => setSelected(null)} title="Request details" wide>
        {selected && (
          <div className="space-y-4">
            {selected.imagePreview && (
              <img src={selected.imagePreview} alt="The image for this request" className="w-full max-h-96 object-contain rounded-control border-theme border-line bg-white p-2" />
            )}
            <p><strong>Status:</strong> <StatusTag status={selected.status} /></p>
            <div>
              <h3 className="font-bold mb-1">Description</h3>
              <p className="whitespace-pre-line">{selected.description}</p>
            </div>
            {selected.additionalInfo && (
              <div>
                <h3 className="font-bold mb-1">Additional information</h3>
                <p>{selected.additionalInfo}</p>
              </div>
            )}
            <p><strong>Requested:</strong> {shortDate(selected.requestDate)}</p>
            {selected.estimatedCompletionDate && <p><strong>Expected by:</strong> {shortDate(selected.estimatedCompletionDate)}</p>}
          </div>
        )}
      </Dialog>

      <Dialog
        open={confirmDiscard}
        onClose={() => setConfirmDiscard(false)}
        title="Remove the unsent request?"
        footer={(
          <>
            <button type="button" onClick={() => setConfirmDiscard(false)} className="btn-secondary">Keep it</button>
            <button type="button" onClick={discard} className="btn-primary !bg-[var(--error)]">Remove</button>
          </>
        )}
      >
        <p>The image and description you prepared will be removed from this browser. This cannot be undone.</p>
      </Dialog>
    </div>
  );
};

export default Dashboard;
