import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { Briefcase, Volume2, VolumeX, Sun, Moon } from 'lucide-react';
import './landing.css';
import { buildLandingData } from './data';
import { Hero, Gateway, Trusted, Story } from './scenes-a';
import { Among, Bento, Market, Zoom, Numbers, Lime, Duo, Footer } from './scenes-b';
import { GoButton } from './kit';
import { usePullToBoard } from './usePullToBoard';
import { play, unlock, isSoundOn, setSoundOn, subscribeSound } from './sfx';

gsap.registerPlugin(useGSAP, ScrollTrigger);
ScrollTrigger.config({ ignoreMobileResize: true });

const NAV = [
  { label: 'Roles', to: 'roles' },
  { label: 'Live board', enter: true, dot: true },
  { label: 'Teams', to: 'teams' },
  { label: 'Tracker', to: 'tracker' },
  { label: 'Categories', to: 'categories' },
  { label: 'Numbers', to: 'numbers' }
];

const MIN_PRELOAD_MS = 1200; // long enough to read, short enough not to annoy
const MAX_PRELOAD_MS = 4500; // never hold the page hostage to a slow network

export default function Landing({ jobs, stats, loading, isDark, onToggleTheme, onEnter }) {
  const root = useRef(null);
  const [scroller, setScroller] = useState(null);
  // True only on a cold load, when index.html is already showing the preloader.
  const [boot] = useState(
    () => document.documentElement.classList.contains('nl-boot') && Boolean(document.getElementById('nl-preloader'))
  );
  const [started, setStarted] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [minElapsed, setMinElapsed] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const [fontsReady, setFontsReady] = useState(false);
  const [layoutKey, setLayoutKey] = useState(0);
  const leaving = useRef(false);
  const finishPreloader = useRef(null);

  const reduced = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const soundOn = useSyncExternalStore(subscribeSound, isSoundOn);
  const data = useMemo(() => buildLandingData(jobs, stats), [jobs, stats]);

  /* ---- sound: unlock on the first gesture, then tick / tap by delegation ---- */
  useEffect(() => {
    const el = root.current;
    let hovered = null;
    const onDown = (event) => {
      unlock();
      if (event.target.closest('button, a')) play('tap');
    };
    const onOver = (event) => {
      const hit = event.target.closest('button, a');
      if (hit && hit !== hovered) play('tick');
      hovered = hit;
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerover', onOver);
    window.addEventListener('keydown', unlock);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointerover', onOver);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  /* ---- readiness timers ---- */
  useEffect(() => {
    const a = setTimeout(() => setMinElapsed(true), MIN_PRELOAD_MS);
    const b = setTimeout(() => setGaveUp(true), MAX_PRELOAD_MS);
    let alive = true;
    (document.fonts?.ready || Promise.resolve()).then(() => alive && setFontsReady(true));
    return () => {
      alive = false;
      clearTimeout(a);
      clearTimeout(b);
    };
  }, []);

  /* ---- preloader: drive the counter that index.html painted, then lift it ---- */
  useGSAP(
    () => {
      if (!boot) return;
      const el = document.getElementById('nl-preloader');
      if (!el) return;
      const count = el.querySelector('[data-nl-count]');
      const bar = el.querySelector('[data-nl-bar]');
      const state = { v: 0 };
      const paint = () => {
        count.textContent = String(Math.round(state.v)).padStart(3, '0');
        bar.style.transform = `scaleX(${state.v / 100})`;
      };
      // Creep towards 86% while we wait; the last stretch runs when ready.
      const creep = gsap.to(state, { v: 86, duration: 3.2, ease: 'power2.out', onUpdate: paint });

      finishPreloader.current = () => {
        finishPreloader.current = null;
        creep.kill();
        const done = () => {
          el.remove();
          document.documentElement.classList.remove('nl-boot');
        };
        if (reduced) {
          setStarted(true);
          done();
          return;
        }
        gsap
          .timeline()
          .to(state, { v: 100, duration: 0.45, ease: 'power2.out', onUpdate: paint })
          .to(el.querySelectorAll('[data-nl-pre]'), { yPercent: -110, opacity: 0, duration: 0.45, ease: 'power3.in', stagger: 0.05 }, '+=0.12')
          .add(() => {
            setStarted(true);
            play('whoosh');
          })
          .to(el, { yPercent: -100, duration: 0.9, ease: 'expo.inOut' }, '-=0.1')
          .add(done);
      };
    },
    { dependencies: [boot, reduced] }
  );

  const dataReady = jobs.length > 0 || !loading;
  useEffect(() => {
    if (!scroller) return;
    if (!boot) {
      setStarted(true);
      return;
    }
    if ((minElapsed && dataReady && fontsReady) || gaveUp) finishPreloader.current?.();
  }, [boot, scroller, minElapsed, dataReady, fontsReady, gaveUp]);

  /* ---- coming back from the board: the page drops in from the top ---- */
  const { contextSafe } = useGSAP(
    () => {
      if (!boot && !reduced) gsap.from(root.current, { yPercent: -100, duration: 0.75, ease: 'expo.out' });
    },
    { scope: root, dependencies: [boot, reduced] }
  );

  /* ---- web fonts change every measurement, so re-measure once they land ---- */
  useEffect(() => {
    if (!scroller) return;
    const id = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => cancelAnimationFrame(id);
  }, [scroller, fontsReady, data.loaded, layoutKey]);

  useEffect(() => {
    if (!scroller) return;
    scroller.focus({ preventScroll: true }); // so arrow keys and space scroll the page
    const onScroll = () => setScrolled(scroller.scrollTop > 24);
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => scroller.removeEventListener('scroll', onScroll);
  }, [scroller]);

  /* ---- resize: scenes that pose cards from the viewport size rebuild themselves.
     Height-only changes under 120px are ignored: that is a phone's address bar
     sliding away, not a real resize. ---- */
  useEffect(() => {
    let width = window.innerWidth;
    let height = window.innerHeight;
    let timer = 0;
    const onResize = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (window.innerWidth === width && Math.abs(window.innerHeight - height) < 120) return;
        width = window.innerWidth;
        height = window.innerHeight;
        setLayoutKey((key) => key + 1);
      }, 180);
    };
    window.addEventListener('resize', onResize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  /* ---- leaving: the whole page lifts like a curtain, revealing the board ---- */
  const leave = contextSafe((action) => {
    if (leaving.current) return;
    leaving.current = true;
    play('chime');
    if (reduced) {
      onEnter(action);
      return;
    }
    gsap.to(root.current, {
      yPercent: -100,
      y: 0, // it may already be part-way up, pulled there from the footer
      overwrite: true,
      borderBottomLeftRadius: 44,
      borderBottomRightRadius: 44,
      duration: 0.85,
      ease: 'expo.inOut',
      onComplete: () => onEnter(action)
    });
  });

  usePullToBoard({ scroller, root, leaving, reduced, onOpen: leave });

  const openJob = (job) => leave({ job });

  const scrollTo = (id) => {
    const target = id === 'top' ? scroller : scroller?.querySelector(`#${id}`);
    if (!target) return;
    scroller.scrollTo({ top: id === 'top' ? 0 : target.offsetTop, behavior: reduced ? 'auto' : 'smooth' });
  };

  const scene = { scroller, reduced, layoutKey };

  return (
    <div className="nl" ref={root} data-theme={isDark ? 'dark' : 'light'}>
      <header className={`nl-nav ${scrolled ? 'is-scrolled' : ''} ${started ? 'is-in' : ''}`}>
        <button type="button" className="nl-brand" onClick={() => scrollTo('top')} aria-label="NextRole, back to top">
          <span className="nl-brand__mark">
            <Briefcase aria-hidden="true" />
          </span>
          NextRole
        </button>

        <nav className="nl-nav__links" aria-label="Sections">
          {NAV.map((item) => (
            <button type="button" key={item.label} onClick={() => (item.enter ? leave() : scrollTo(item.to))}>
              {item.dot && <i />}
              {item.label}
            </button>
          ))}
        </nav>

        <div className="nl-nav__tools">
          <button
            type="button"
            className="nl-icon"
            onClick={() => setSoundOn(!soundOn)}
            aria-pressed={soundOn}
            aria-label={soundOn ? 'Turn sound off' : 'Turn sound on'}
            title={soundOn ? 'Sound on' : 'Sound off'}
          >
            {soundOn ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}
          </button>
          <button
            type="button"
            className="nl-icon"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={isDark ? 'Dark theme' : 'Light theme'}
          >
            {isDark ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
          </button>
          <GoButton size="sm" className="nl-nav__cta" onClick={() => leave()}>
            Open board
          </GoButton>
        </div>
      </header>

      <div className="nl-scroll" ref={setScroller} tabIndex={-1}>
        {scroller && (
          <main>
            <Hero
              {...scene}
              jobs={data.hero}
              numbers={data.numbers}
              loaded={data.loaded}
              start={started}
              onOpenJob={openJob}
              onEnter={leave}
              onMore={() => scrollTo('tracker')}
            />
            <Gateway {...scene} featured={data.featured} onOpenJob={openJob} />
            <Trusted {...scene} companies={data.companyNames} />
            <Story
              {...scene}
              remote={data.storyRemote}
              onsite={data.storyOnsite}
              counts={{ remote: data.numbers.remote, onsite: Math.max(0, data.numbers.total - data.numbers.remote) }}
              onOpenJob={openJob}
              onEnter={leave}
            />
            <Among {...scene} tiles={data.companyTiles} />
            <Bento {...scene} minis={data.minis} daily={data.daily} numbers={data.numbers} onEnter={leave} />
            <Market {...scene} categories={data.categories} onEnter={leave} />
            <Zoom {...scene} jobs={data.zoom} onOpenJob={openJob} />
            <Numbers {...scene} numbers={data.numbers} loaded={data.loaded} onEnter={leave} />
            <Lime {...scene} tiles={data.companyTiles} />
            <Duo {...scene} tiles={data.companyTiles} onEnter={leave} />
            <Footer {...scene} onEnter={leave} />
          </main>
        )}
      </div>
    </div>
  );
}
