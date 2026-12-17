import { useState } from 'react';
import { Download } from 'lucide-react';
import { uploadFilesForExtraction } from '../services/extractorService';
import { Alert, FilePicker, PageHeader } from './ui';
import { LoadingStatus } from './Motion';

// Pull every image out of PDFs (or a set of images) into one download.
const FileExtractor = () => {
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState(null);
  const [error, setError] = useState('');

  const choose = (list) => { setFiles(list); setError(''); setDownloadUrl(null); };

  const submit = async (e) => {
    e.preventDefault();
    if (!files.length) { setError('Choose at least one PDF or image.'); return; }
    setLoading(true);
    setError('');
    try {
      setDownloadUrl(await uploadFilesForExtraction(files));
    } catch (err) {
      setError(err.message || 'The images could not be extracted. Try again.');
      setDownloadUrl(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page">
      <PageHeader
        title="Extract images"
        parent={{ to: '/tools', label: 'Tools' }}
        intro="Upload textbook PDFs or images. You get one download with every image found, ready to describe."
      />
      <form onSubmit={submit} noValidate className="card p-6 space-y-5 max-w-2xl">
        <FilePicker
          label="PDFs or images"
          hint="PDF, JPG, PNG, GIF or BMP. You can choose several."
          accept=".pdf,.jpg,.jpeg,.png,.gif,.bmp"
          multiple
          files={files}
          onChange={choose}
          disabled={loading}
        />
        {error && <Alert type="error">{error}</Alert>}
        <button type="submit" aria-disabled={loading} className="btn-primary">
          {loading ? 'Extracting…' : 'Extract images'}
        </button>
        <div aria-live="polite">
          {loading && <LoadingStatus>Finding the images in your files… Large PDFs can take a minute.</LoadingStatus>}
        </div>
        {downloadUrl && (
          <Alert type="success" title="Your images are ready">
            <a href={downloadUrl} target="_blank" rel="noopener noreferrer" className="btn-primary mt-3">
              <Download className="w-5 h-5" aria-hidden="true" /> Download extracted images
            </a>
          </Alert>
        )}
      </form>
    </div>
  );
};

export default FileExtractor;
