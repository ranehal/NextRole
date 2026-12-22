import { useEffect, useRef } from 'react';
import gsap from 'gsap';

const COMMIT = 0.26; // share of the screen that must be uncovered to open the board
const PEEK = 0.1; // the most that leftover scroll momentum may uncover
const FRESH_MS = 140; // a gap this long between wheel events starts a new gesture
const SETTLE_MS = 500; // time at the bottom after which wheel input counts as deliberate

/**
 * Scrolling on past the end of the landing page lifts it off the board behind.
 * Pull far enough and it opens; let go early and the page drops back.
 *
 * Trackpads keep sending wheel events after the fingers lift. That momentum
 * may only peek, so a fast flick to the footer never opens the board.
 */
export function usePullToBoard({ scroller, root, leaving, reduced, onOpen }) {
  const open = useRef(onOpen);
  useEffect(() => {
    open.current = onOpen;
  });

  useEffect(() => {
    if (!scroller) return undefined;
    const page = root.current;
    let pull = 0; // raw distance scrolled past the end, in px
    let lastWheel = 0;
    let bottomSince = 0;
    let deliberate = false;
    let idle = 0;
    let touchY = null;

    const atBottom = () => scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2;

    // The page follows closely at first, then resists.
    const offset = () => {
      const limit = window.innerHeight * 0.6;
      return limit * (1 - Math.exp(-pull / limit));
    };

    const paint = (instant) => {
      const y = offset();
      const progress = Math.min(1, y / (window.innerHeight * COMMIT));
      page.style.setProperty('--nl-pull', progress.toFixed(3));
      gsap.to(page, {
        y: -y,
        borderBottomLeftRadius: 44 * progress,
        borderBottomRightRadius: 44 * progress,
        duration: instant || reduced ? 0 : 0.25,
        ease: 'power3.out',
        overwrite: true
      });
    };

    const reset = () => {
      if (!pull || leaving.current) return;
      pull = 0;
      page.style.setProperty('--nl-pull', 0);
      gsap.to(page, {
        y: 0,
        borderBottomLeftRadius: 0,
        borderBottomRightRadius: 0,
        duration: reduced ? 0 : 0.6,
        ease: 'expo.out',
        overwrite: true
      });
    };

    const commit = () => {
      if (offset() < window.innerHeight * COMMIT) return false;
      clearTimeout(idle);
      open.current();
      return true;
    };

    const onWheel = (event) => {
      if (leaving.current || event.ctrlKey) return; // ctrl + wheel is zoom
      const now = performance.now();
      const fresh = now - lastWheel > FRESH_MS;
      lastWheel = now;

      if (!atBottom()) {
        bottomSince = 0;
        deliberate = false;
        return;
      }
      if (!bottomSince) bottomSince = now;
      if (fresh || now - bottomSince > SETTLE_MS) deliberate = true;

      // Firefox reports lines (1) or pages (2) instead of pixels.
      const unit = event.deltaMode === 1 ? 32 : event.deltaMode === 2 ? window.innerHeight : 1;
      const delta = event.deltaY * unit;
      if (delta <= 0 && !pull) return;
      event.preventDefault(); // while pulled, scrolling back up lowers the page first

      const before = pull;
      pull = Math.max(0, pull + delta);
      if (!deliberate && offset() > window.innerHeight * PEEK) pull = before;
      paint();
      if (commit()) return;
      clearTimeout(idle);
      idle = setTimeout(reset, 260);
    };

    const onTouchStart = (event) => {
      touchY = event.touches.length === 1 && atBottom() ? event.touches[0].clientY : null;
    };
    const onTouchMove = (event) => {
      if (leaving.current || event.touches.length !== 1) return;
      const y = event.touches[0].clientY;
      if (touchY === null) {
        if (atBottom()) touchY = y; // reached the end mid-swipe: pull from here
        return;
      }
      const distance = touchY - y;
      if (distance <= 0 && !pull) {
        touchY = null; // scrolling back up into the page
        return;
      }
      if (event.cancelable) event.preventDefault();
      pull = Math.max(0, distance);
      paint(true);
    };
    const onTouchEnd = () => {
      touchY = null;
      if (leaving.current || commit()) return;
      reset();
    };
    const onTouchCancel = () => {
      touchY = null;
      reset();
    };

    scroller.addEventListener('wheel', onWheel, { passive: false });
    scroller.addEventListener('touchstart', onTouchStart, { passive: true });
    scroller.addEventListener('touchmove', onTouchMove, { passive: false });
    scroller.addEventListener('touchend', onTouchEnd);
    scroller.addEventListener('touchcancel', onTouchCancel);
    return () => {
      clearTimeout(idle);
      scroller.removeEventListener('wheel', onWheel);
      scroller.removeEventListener('touchstart', onTouchStart);
      scroller.removeEventListener('touchmove', onTouchMove);
      scroller.removeEventListener('touchend', onTouchEnd);
      scroller.removeEventListener('touchcancel', onTouchCancel);
    };
  }, [scroller, root, leaving, reduced]);
}
