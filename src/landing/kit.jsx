import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ArrowUpRight } from 'lucide-react';

/**
 * Splits a line of copy into one <span> per word so each can be animated on
 * its own. Use "\n" for a line break. `lineClass[i]` styles line i, which is
 * how a headline gets one coloured line.
 *
 * Put the readable text on the heading itself (aria-label); these spans are
 * hidden from assistive tech so a screen reader does not read word by word.
 */
export function Words({ text, lineClass = [], wordClass = 'nl-w' }) {
  return text.split('\n').map((line, li) => (
    <span className={`nl-line ${lineClass[li] || ''}`} key={li} aria-hidden="true">
      {line.split(' ').map((word, wi) => (
        <React.Fragment key={wi}>
          <span className={wordClass}>{word}</span>{' '}
        </React.Fragment>
      ))}
    </span>
  ));
}

/** Small tracked uppercase label; the last word takes the accent colour. */
export function Eyebrow({ children, accent, className = '' }) {
  return (
    <p className={`nl-eyebrow ${className}`}>
      {children}
      {accent && <em> {accent}</em>}
    </p>
  );
}

/** The little "@name" speech bubbles that float around the cards. */
export function Tag({ children, tone = 'blue', className = '' }) {
  return (
    <span className={`nl-tag ${className}`} aria-hidden="true">
      <span className={`nl-tag__in nl-tag__in--${tone}`}>{children}</span>
    </span>
  );
}

export function Pill({ children, tone = 'dark', arrow = false, className = '', ...rest }) {
  return (
    <button type="button" className={`nl-pill nl-pill--${tone} ${className}`} {...rest}>
      <span>{children}</span>
      {arrow && <ArrowUpRight aria-hidden="true" />}
    </button>
  );
}

/**
 * The "Open board" button. Four small motions, each on its own layer so they
 * never fight over one `transform`:
 *   - the whole button leans towards the cursor (GSAP, on the <button>)
 *   - the pill presses in on click            (CSS, on .nl-go__in)
 *   - the label rolls up to an identical copy (CSS, on the label)
 *   - the arrow flies out and a new one in    (CSS, on the two icons)
 * plus a slow sheen across the dark version while idle.
 */
export function GoButton({ children, tone = 'dark', size = 'md', className = '', ...rest }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    // Only where there is a real pointer, and only if motion is welcome.
    if (!window.matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) return undefined;

    // quickTo keeps one tween alive and retargets it, which is what makes
    // following the cursor cheap enough to do on every pointermove.
    const xTo = gsap.quickTo(el, 'x', { duration: 0.45, ease: 'power3.out' });
    const yTo = gsap.quickTo(el, 'y', { duration: 0.45, ease: 'power3.out' });
    const move = (event) => {
      const box = el.getBoundingClientRect();
      xTo((event.clientX - (box.left + box.width / 2)) * 0.22);
      yTo((event.clientY - (box.top + box.height / 2)) * 0.34);
    };
    const leave = () => {
      xTo(0);
      yTo(0);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
      gsap.killTweensOf(el);
      gsap.set(el, { clearProps: 'transform' });
    };
  }, []);

  return (
    <button type="button" ref={ref} className={`nl-go nl-go--${tone} nl-go--${size} ${className}`} {...rest}>
      <span className="nl-go__in">
        <span className="nl-go__label">
          <span>{children}</span>
        </span>
        <span className="nl-go__arrow" aria-hidden="true">
          <ArrowUpRight />
          <ArrowUpRight />
        </span>
      </span>
    </button>
  );
}

export function TextLink({ children, className = '', ...rest }) {
  return (
    <button type="button" className={`nl-textlink ${className}`} {...rest}>
      {children}
    </button>
  );
}

/**
 * Config shared by every scrubbed scene.
 *
 * Deliberately no `invalidateOnRefresh`: it makes ScrollTrigger revert the
 * timeline on every refresh, which wipes hidden start states. Scenes whose
 * geometry depends on the viewport are rebuilt on resize instead (they list
 * `layoutKey` in their useGSAP dependencies).
 */
export function scrub(scroller, trigger, extra = {}) {
  return {
    scroller,
    trigger,
    start: 'top top',
    end: 'bottom bottom',
    scrub: 0.7,
    ...extra
  };
}

// Fresh objects every call: gsap.set() writes into the vars it is given, so a
// shared constant would be silently altered for the next caller.
export const blurIn = () => ({ opacity: 0, y: 14, filter: 'blur(12px)' });
export const blurOut = (extra) => ({ opacity: 1, y: 0, filter: 'blur(0px)', ...extra });
export const popIn = () => ({ scale: 0.4, opacity: 0 });
export const popOut = (extra) => ({ scale: 1, opacity: 1, duration: 0.5, ease: 'back.out(2.4)', ...extra });
