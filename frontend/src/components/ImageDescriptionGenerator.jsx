import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { generateDescriptions, checkJobStatus, getDownloadUrl } from '../services/descriptionGenerator';
import { Alert, FilePicker, PageHeader, ProgressBar } from './ui';

const AUDIENCES = [
  'Elementary school students',
  'Middle school students',
  'High school students',
  'College students',
  'Graduate students',
];

// Describe many images at once; the result is an Excel file to download.
const ImageDescriptionGenerator = () => {
  const [files, setFiles] = useState([]);
  const [subject, setSubject] = useState('');
  const [audience, setAudience] = useState('');
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [jobId, setJobId] = useState(null);
  const [jobStatus, setJobStatus] = useState(null); // null | processing | completed | error
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');

  const locked = submitting || jobStatus === 'processing' || jobStatus === 'completed';

  const submit = async (e) => {
    e.preventDefault();
    const found = {};
    if (!files.length) found.files = 'Choose at least one image or a .zip file.';
    if (!subject.trim()) found.subject = 'Enter the subject, for example Biology.';
    if (!audience) found.audience = 'Choose who the descriptions are for.';
    setErrors(found);
    if (Object.keys(found).length) return;

    setSubmitting(true);
    setError('');
    setProgress(10);
    try {
      const formData = new FormData();
      files.forEach((f) => formData.append('file', f));
      formData.append('subject', subject);
      formData.append('audience', audience);
      setProgress(30);
      const response = await generateDescriptions(formData);
      if (!response.success) throw new Error(response.error || 'unknown');
      setProgress(40);
      setJobId(response.job_id);
      setJobStatus('processing');
    } catch {
      setError('The images could not be sent. Check your connection and try again.');
      setJobStatus('error');
    } finally {
      setSubmitting(false);
    }
  };

  // Ask every 3 seconds whether the batch is done
  useEffect(() => {
    if (!jobId || jobStatus !== 'processing') return undefined;
    const timer = setInterval(async () => {
      try {
        const res = await checkJobStatus(jobId);
        if (res.status === 'completed') { setJobStatus('completed'); setProgress(100); }
        else if (res.status === 'not_found') { setJobStatus('error'); setError('The batch was lost on the server. Start again.'); }
        else setProgress((p) => Math.min(p + 5, 90));
      } catch {
        setJobStatus('error');
        setError('We could not check on your batch. Try again.');
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [jobId, jobStatus]);

  const reset = () => {
    setFiles([]); setSubject(''); setAudience(''); setErrors({});
    setJobId(null); setJobStatus(null); setProgress(0); setError('');
  };

  const fieldError = (key) => errors[key] && <p id={`batch-${key}-error`} className="mt-2 text-small text-error font-bold">{errors[key]}</p>;

  return (
    <div className="page">
      <PageHeader
        title="Describe many images"
        parent={{ to: '/tools', label: 'Tools' }}
        intro="Upload a set of images or a .zip file. You get an Excel file with a description for each image. These are AI drafts: check them before sharing."
      />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] items-start">
        <form onSubmit={submit} noValidate className="card p-6 space-y-6">
          <div>
            <label htmlFor="batch-subject" className="field-label">Subject</label>
            <input
              id="batch-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              disabled={locked}
              placeholder="For example: Biology"
              aria-invalid={errors.subject ? 'true' : undefined}
              aria-describedby={errors.subject ? 'batch-subject-error' : undefined}
              className="field"
            />
            {fieldError('subject')}
          </div>
          <div>
            <label htmlFor="batch-audience" className="field-label">Who are the descriptions for?</label>
            <select
              id="batch-audience"
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              disabled={locked}
              aria-invalid={errors.audience ? 'true' : undefined}
              aria-describedby={errors.audience ? 'batch-audience-error' : undefined}
              className="field"
            >
              <option value="">Choose an audience</option>
              {AUDIENCES.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
            {fieldError('audience')}
          </div>
          <div>
            <FilePicker
              label="Images"
              hint="PNG, JPG, GIF or BMP, or one .zip file with many images"
              accept=".zip,.png,.jpg,.jpeg,.gif,.bmp"
              multiple
              files={files}
              onChange={(list) => { setFiles(list); setErrors((e) => ({ ...e, files: undefined })); }}
              disabled={locked}
            />
            {fieldError('files')}
          </div>

          {(submitting || jobStatus === 'processing' || jobStatus === 'completed') && (
            <ProgressBar value={progress} done={jobStatus === 'completed'} label={jobStatus === 'completed' ? 'Done' : 'Describing your images…'} />
          )}
          {error && <Alert type="error">{error}</Alert>}

          <div className="flex flex-wrap gap-3">
            {jobStatus === 'completed' ? (
              <button type="button" onClick={() => window.open(getDownloadUrl(jobId), '_blank')} className="btn-primary">
                <Download className="w-5 h-5" aria-hidden="true" /> Download Excel file
              </button>
            ) : (
              <button type="submit" aria-disabled={locked} className="btn-primary">
                {locked ? 'Working…' : 'Write descriptions'}
              </button>
            )}
            <button type="button" onClick={reset} aria-disabled={submitting || jobStatus === 'processing'} className="btn-secondary">
              Start again
            </button>
          </div>
        </form>

        <aside aria-labelledby="batch-how" className="card p-6 bg-accent-tint border-accent">
          <h2 id="batch-how" className="text-h3 mb-3">How it works</h2>
          <ol className="list-decimal pl-5 space-y-2 text-small">
            <li>Enter the subject and who will read the descriptions.</li>
            <li>Add your images, or one .zip file.</li>
            <li>Wait while each image is described. You can leave this page open in the background.</li>
            <li>Download the Excel file and check each description.</li>
          </ol>
        </aside>
      </div>
    </div>
  );
};

export default ImageDescriptionGenerator;
