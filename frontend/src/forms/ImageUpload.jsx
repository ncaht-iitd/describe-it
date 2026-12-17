import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getUserImageDescription } from '../api/config';
import { getCurrentUser, submitTactileRequest } from '../services/authService';
import { Alert, FilePicker } from '../components/ui';
import { WritingIcon, TactileRiseIcon } from '../components/Motion';

const MAX_MB = 5;

// Describe one uploaded image, then optionally ask for a tactile version of it.
const ImageUpload = () => {
  const navigate = useNavigate();
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [additionalInfo, setAdditionalInfo] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [requesting, setRequesting] = useState(false);
  const [requestError, setRequestError] = useState('');
  const resultRef = useRef(null);

  // Free the preview when the image changes or the page closes
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const choose = ([picked]) => {
    setError('');
    setDescription('');
    if (!picked.type.startsWith('image/')) { setError('Choose an image file (PNG, JPEG, WebP or GIF).'); return; }
    if (picked.size > MAX_MB * 1024 * 1024) { setError(`The image must be smaller than ${MAX_MB} MB.`); return; }
    setFile(picked);
    setPreviewUrl(URL.createObjectURL(picked));
  };

  const generate = async () => {
    if (!file) { setError('Choose an image first.'); return; }
    setLoading(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('image', file);
      if (additionalInfo.trim()) formData.append('additionalInfo', additionalInfo);
      const response = await getUserImageDescription(formData);
      if (!response.description) throw new Error('empty');
      setDescription(response.description);
      setTimeout(() => resultRef.current?.focus(), 0);
    } catch (err) {
      setError(err.response?.data?.message || 'The description could not be written. Try again in a minute.');
    } finally {
      setLoading(false);
    }
  };

  const requestTactile = async () => {
    setRequesting(true);
    setRequestError('');
    try {
      const user = await getCurrentUser().catch(() => null);
      if (!user) {
        // Keep the request (image as a data URL) so it can be sent after logging in
        const reader = new FileReader();
        reader.onload = () => {
          try {
            localStorage.setItem('pendingTactileRequest', JSON.stringify({
              imageDataUrl: reader.result, description, additionalInfo, timestamp: new Date().toISOString(),
            }));
            navigate('/login');
          } catch {
            setRequestError('This image is too large to keep while you log in. Log in first, then upload it again.');
            setRequesting(false);
          }
        };
        reader.onerror = () => { setRequestError('The image could not be read. Try again.'); setRequesting(false); };
        reader.readAsDataURL(file);
        return;
      }
      await submitTactileRequest(file, description, additionalInfo);
      navigate('/dashboard', { state: { justRequested: true } });
    } catch (err) {
      setRequestError(err.message || 'Your request could not be sent. Try again.');
      setRequesting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="card p-6 space-y-5">
        <FilePicker
          label="Image"
          hint={`PNG, JPEG, WebP or GIF, up to ${MAX_MB} MB`}
          accept="image/*"
          files={file ? [file] : []}
          onChange={choose}
          disabled={loading}
        />

        {previewUrl && (
          <figure className="m-0 p-3 rounded-control border-theme border-line bg-white reveal-in">
            <img src={previewUrl} alt="The image you chose" className="w-full max-h-80 object-contain" />
          </figure>
        )}

        <div>
          <label htmlFor="describe-extra" className="field-label">Anything the description should know? <span className="font-normal text-muted">(optional)</span></label>
          <textarea
            id="describe-extra"
            rows={3}
            value={additionalInfo}
            onChange={(e) => setAdditionalInfo(e.target.value)}
            placeholder="For example: Class 8 science, chapter on sound"
            className="field py-3"
          />
        </div>

        {error && <Alert type="error">{error}</Alert>}

        <button type="button" onClick={generate} aria-disabled={loading} className="btn-primary">
          {loading ? 'Writing…' : 'Write a description'}
        </button>
        <div aria-live="polite">
          {loading && (
            <p className="flex items-center gap-3 font-bold">
              <WritingIcon size={40} /> Looking at the image and writing a description… This usually takes 10 to 30 seconds.
            </p>
          )}
        </div>
      </div>

      {description && (
        <section ref={resultRef} tabIndex={-1} aria-labelledby="describe-result" className="card p-6 border-2 border-accent focus:outline-none reveal-in">
          <h2 id="describe-result" className="text-h2 mb-1">Description</h2>
          <p className="text-caption text-muted mb-4">AI draft: check it before you share it.</p>
          <div className="prose-measure text-body-lg whitespace-pre-line">{description}</div>
        </section>
      )}

      {description && (
        <section aria-labelledby="tactile-offer" className="card p-6 flex flex-col sm:flex-row gap-5 items-start reveal-in">
          <TactileRiseIcon size={56} cycles={2} />
          <div className="flex-1">
            <h2 id="tactile-offer" className="text-h3 mb-2">Want a tactile version?</h2>
            <p className="text-muted mb-4">
              We can make a version of this image to print on swell paper or emboss. You need an account to follow your request.
            </p>
            {requestError && <Alert type="error" className="mb-4">{requestError}</Alert>}
            <button type="button" onClick={requestTactile} aria-disabled={requesting} className="btn-secondary">
              {requesting ? 'Sending your request…' : 'Request a tactile version'}
            </button>
          </div>
        </section>
      )}
    </div>
  );
};

export default ImageUpload;
