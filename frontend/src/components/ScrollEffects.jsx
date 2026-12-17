import { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';

// Scroll-driven touches that follow the visitor's own scrolling (nothing moves by itself):
// the header gains a shadow once the page scrolls, a thin line under it shows how far down
// the page you are, and a "Back to top" button appears on long pages.
// They only set a CSS variable and two data attributes, so scrolling never re-renders the page.

export function useScrollEffects(headerRef) {
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return undefined;
    let frame = 0;
    const update = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const y = window.scrollY;
      header.dataset.scrolled = String(y > 8);
      header.style.setProperty('--progress', max > 200 ? Math.min(y / max, 1).toFixed(4) : '0');
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [headerRef]);
}

/** Appears after scrolling down about two screens; moves focus to the page's main content. */
export function BackToTop() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const onScroll = () => setShown(window.scrollY > window.innerHeight * 1.5);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const goUp = () => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      || document.documentElement.dataset.reading === 'on';
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
    document.getElementById('main')?.focus({ preventScroll: true });
  };

  return (
    <button
      type="button"
      onClick={goUp}
      data-shown={shown}
      aria-hidden={!shown}
      tabIndex={shown ? 0 : -1}
      className="to-top fixed bottom-4 left-4 z-30 inline-flex items-center gap-2 min-h-[48px] px-4 rounded-full border-2 border-control bg-surface text-ink font-bold text-label shadow-md hover:border-accent hover:text-accent print:hidden"
    >
      <ArrowUp className="w-5 h-5" aria-hidden="true" /> Back to top
    </button>
  );
}
