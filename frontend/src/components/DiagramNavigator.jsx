import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import PropTypes from 'prop-types';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { figureLabel, descriptionLink } from '../lib/figures';
import { getCollectionImages } from '../api/config';

// Step to the previous or next diagram in the list the visitor came from (a collection page
// or search results) without going back to that list. In a collection it carries on across
// pages. The list travels in the router state as `browse`:
//   { kind: 'collection' | 'search', items, label,
//     collection?: { id, page, pages, total, pageSize }, searchParams? }

/** Where "Back to the list" goes, with the state that page needs. */
export function backToList(browse) {
  if (browse.kind === 'collection') {
    const { id, page } = browse.collection;
    return { to: `/collections/${encodeURIComponent(id)}${page > 1 ? `?page=${page}` : ''}` };
  }
  return { to: '/search-results', state: { searchResults: browse.items, searchParams: browse.searchParams } };
}

function preload(image) {
  if (image?.image_url) { const img = new Image(); img.src = image.image_url; }
}

const DiagramNavigator = ({ image, browse, placement }) => {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const { items = [], collection } = browse;
  const index = items.findIndex((i) => i._id === image._id);
  const prev = index > 0 ? items[index - 1] : null;
  const next = index >= 0 && index < items.length - 1 ? items[index + 1] : null;
  const morePrev = !prev && collection && collection.page > 1;
  const moreNext = !next && collection && collection.page < collection.pages;

  const position = collection ? (collection.page - 1) * collection.pageSize + index + 1 : index + 1;
  const total = collection ? collection.total : items.length;

  // Fetch the neighbours' images now so the next page appears without a wait
  useEffect(() => { preload(prev); preload(next); }, [prev, next]);

  if (index < 0 || total < 2) return null;

  const open = (target, nextBrowse) => navigate(descriptionLink(target), {
    state: { imageData: target, browse: nextBrowse, focusHeading: true },
  });

  const go = async (direction) => {
    if (busy) return;
    setError('');
    const target = direction < 0 ? prev : next;
    if (target) { open(target, browse); return; }
    // At the edge of a collection page: load the neighbouring page and continue there
    setBusy(true);
    try {
      const page = collection.page + direction;
      const data = await getCollectionImages(collection.id, page, collection.pageSize);
      const list = data.data || [];
      const t = direction < 0 ? list[list.length - 1] : list[0];
      if (!t) throw new Error('empty');
      open(t, { ...browse, items: list, collection: { ...collection, page, pages: data.pages, total: data.total } });
    } catch {
      setError('The next diagrams did not load. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const back = backToList(browse);
  const step = 'group flex items-center gap-2 min-h-[48px] px-3 rounded-control border-2 border-control bg-surface text-ink no-underline transition-colors duration-150 hover:border-accent hover:text-accent text-left max-w-[16rem]';

  const stepButton = (direction, target, more) => {
    if (!target && !more) return <span className="hidden sm:block w-[10rem]" aria-hidden="true" />;
    const isPrev = direction < 0;
    return (
      <button type="button" onClick={() => go(direction)} aria-disabled={busy} className={`${step} ${isPrev ? '' : 'flex-row-reverse text-right ml-auto'}`}>
        {isPrev
          ? <ChevronLeft className="w-5 h-5 shrink-0 transition-transform duration-150 group-hover:-translate-x-0.5" aria-hidden="true" />
          : <ChevronRight className="w-5 h-5 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />}
        <span className="min-w-0">
          <span className="block font-bold text-label">{isPrev ? 'Previous' : 'Next'}</span>
          {target && <span className="block text-caption text-muted truncate">{figureLabel(target)}</span>}
        </span>
      </button>
    );
  };

  return (
    <nav
      aria-label={placement === 'bottom' ? 'Previous and next diagram, end of page' : 'Previous and next diagram'}
      className="card p-3 flex flex-wrap items-center gap-3"
    >
      {stepButton(-1, prev, morePrev)}
      <p className="flex-1 min-w-[10rem] text-center text-small">
        <span className="font-bold">Diagram {position.toLocaleString('en-IN')} of {total.toLocaleString('en-IN')}</span>
        <span className="block text-muted truncate">{browse.label}</span>
        <Link to={back.to} state={back.state} className="font-bold">Back to the list</Link>
      </p>
      {stepButton(1, next, moreNext)}
      <p aria-live="polite" className="w-full text-small text-muted text-center empty:hidden">{busy ? 'Loading the next diagrams…' : ''}</p>
      <div role="alert" className="w-full empty:hidden">
        {error && <p className="text-small text-error font-bold text-center">{error}</p>}
      </div>
    </nav>
  );
};

DiagramNavigator.propTypes = {
  image: PropTypes.shape({ _id: PropTypes.string.isRequired }).isRequired,
  browse: PropTypes.shape({
    kind: PropTypes.oneOf(['collection', 'search']).isRequired,
    items: PropTypes.array.isRequired,
    label: PropTypes.string,
    collection: PropTypes.object,
    searchParams: PropTypes.object,
  }).isRequired,
  placement: PropTypes.oneOf(['top', 'bottom']),
};

export default DiagramNavigator;
