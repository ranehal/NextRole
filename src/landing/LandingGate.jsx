import React, { Suspense, lazy, useEffect } from 'react';

// The landing page (and GSAP with it) is a separate chunk. Opening the app
// straight on /#board never downloads it.
const Landing = lazy(() => import('./Landing.jsx'));

/** If the landing page ever throws, drop it and show the board instead. */
class Boundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.warn('[landing] failed to render; showing the board instead.', error);
    document.documentElement.classList.remove('nl-boot', 'nl-open');
    this.props.onFail?.();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export default function LandingGate({ open, onFail, ...props }) {
  // While the landing page covers the screen the window itself must not
  // scroll (the board underneath keeps its own saved scroll position).
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('nl-open', open);
    return () => root.classList.remove('nl-open');
  }, [open]);

  if (!open) return null;
  return (
    <Boundary onFail={onFail}>
      <Suspense fallback={null}>
        <Landing {...props} />
      </Suspense>
    </Boundary>
  );
}
