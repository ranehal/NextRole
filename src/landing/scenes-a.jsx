import React, { useRef, useState, useEffect } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Tag as TagIcon,
  Eye,
  PenTool,
  Layers,
  Compass,
  Code2,
  Database,
  Palette,
  Smartphone,
  Bug
} from 'lucide-react';
import JobCard, { Logo, initialsOf } from './JobCard';
import { Words, Eyebrow, Tag, Pill, GoButton, TextLink, scrub, blurIn, blurOut, popIn, popOut } from './kit';
import { cleanSalary, modeOf } from './data';
import { play } from './sfx';

/** A set of job cards that GSAP poses as a fan, a stack, a cascade or a grid. */
function Deck({ jobs, order, onOpen, focusable = false }) {
  return (
    <div className="nl-deck">
      {jobs.map((job, i) => (
        <div className="nl-deck__slot" key={i} style={{ zIndex: i + 1 }}>
          <div className="nl-deck__in">
            <JobCard job={job} index={order ? order[i % order.length] : i} onOpen={onOpen} focusable={focusable} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** One named pose from a poses object, as GSAP function-based values. */
function poseOf(poses, key) {
  return {
    x: (i) => poses[key][i].x,
    y: (i) => poses[key][i].y,
    rotation: (i) => poses[key][i].rot,
    rotationY: (i) => poses[key][i].ry || 0,
    scale: (i) => poses[key][i].s
  };
}

/* ------------------------------------------------------------------ */
/* Hero: the deck tumbles in, fans out, then deals into a cascade      */
/* ------------------------------------------------------------------ */

// Every position is an offset from the centre of the stage, in pixels, so the
// same choreography holds from a phone to a wide monitor.
function heroPoses(W, H, n) {
  const mobile = W < 760;
  const fanW = mobile ? W * 0.25 : Math.min(W * 0.165, H * 0.29, 250);
  const base = fanW * 1.28; // real DOM width: cards are only ever scaled down
  const ratio = 1.12;
  const fanScale = fanW / base;
  const step = fanW * (mobile ? 0.45 : 0.6);
  const mid = (n - 1) / 2;
  const fanY = H * (mobile ? 0.07 : 0.12);

  const fan = [];
  const stack = [];
  const cascade = [];
  for (let i = 0; i < n; i++) {
    const k = i - mid;
    fan.push({
      x: k * step,
      y: fanY + Math.abs(k) ** 1.7 * fanW * 0.018,
      rot: k * 2.2 + (i % 2 ? 1.6 : -1.6),
      ry: k * -5,
      s: fanScale
    });
    stack.push({ x: k * 3, y: fanY + H * 0.1 - k * 3, rot: k * 1.4, ry: 0, s: fanScale * 0.92 });
    cascade.push({
      x: mobile ? (-0.24 + i * 0.1) * W : (0.06 + i * 0.076) * W,
      y: mobile ? (0.16 + i * 0.05) * H : (0.13 + i * 0.058) * H,
      rot: 0,
      ry: 0,
      s: 1
    });
  }
  return { W, H, base, ratio, fanW, fanScale, fan, stack, cascade };
}

const HERO_ORDER = [1, 6, 2, 3, 7, 5, 0];

export function Hero({ scroller, layoutKey, jobs, numbers, loaded, start, reduced, onOpenJob, onEnter, onMore }) {
  const ref = useRef(null);
  const intro = useRef(null);
  const played = useRef(false);

  useGSAP(
    () => {
      const root = ref.current;
      const q = gsap.utils.selector(root);
      const stage = q('.nl-stage')[0];
      const slots = q('.nl-deck__slot');
      const inners = q('.nl-deck__in');
      const tagsA = q('.nl-tag--a');
      const tagsB = q('.nl-tag--b');
      const tagInsA = q('.nl-tag--a .nl-tag__in');
      const tagInsB = q('.nl-tag--b .nl-tag__in');
      const wordsA = q('.nl-hero__a .nl-w');
      const wordsB = q('.nl-hero__b .nl-w');
      const n = slots.length;

      const p = heroPoses(stage.clientWidth, stage.clientHeight, n);
      stage.style.setProperty('--cw', `${p.base}px`);
      stage.style.setProperty('--ch', `${p.base * p.ratio}px`);
      const fanH = p.fanW * p.ratio;
      const fullH = p.base * p.ratio;
      gsap.set(tagsA[0], { x: p.fan[0].x - p.fanW * 0.2, y: p.fan[0].y - fanH * 0.5 - 38 });
      // keep the right-hand tag on screen on narrow viewports
      gsap.set(tagsA[1], { x: Math.min(p.fan[n - 1].x + p.fanW * 0.1, p.W / 2 - 78), y: p.fan[n - 1].y - fanH * 0.5 - 46 });
      gsap.set(tagsB[0], { x: p.cascade[0].x + p.base * 0.1, y: p.cascade[0].y - fullH * 0.5 - 26 });
      gsap.set(tagsB[1], { x: p.cascade[3].x + p.base * 0.12, y: p.cascade[3].y - fullH * 0.5 - 26 });

      // --- Scroll: fan → stack → cascade. Poses live on the outer slot. ---
      // Start states are set explicitly, then every tween is a plain .to().
      gsap.set(slots, poseOf(p, 'fan'));
      gsap.set(q('.nl-hero__b .nl-eyebrow'), { opacity: 0, y: 10 });
      gsap.set(wordsB, blurIn());
      gsap.set(q('.nl-hero__bsub > *'), { autoAlpha: 0, y: 16 }); // autoAlpha also hides from clicks
      gsap.set(tagInsB, popIn());

      gsap
        .timeline({ defaults: { ease: 'none' }, scrollTrigger: scrub(scroller, root) })
        .to(q('.nl-hero__a'), { yPercent: -40, opacity: 0, filter: 'blur(10px)', duration: 1.5, ease: 'power1.in' }, 0)
        .to(q('.nl-hero__sub'), { y: -30, autoAlpha: 0, duration: 0.9 }, 0)
        .to(tagsA, { opacity: 0, duration: 0.7 }, 0)
        .to(slots, { ...poseOf(p, 'stack'), duration: 2.2, ease: 'power2.inOut', stagger: { each: 0.04, from: 'edges' } }, 0.1)
        .to(q('.nl-hero__b .nl-eyebrow'), { opacity: 1, y: 0, duration: 0.5 }, 2.5)
        .to(wordsB, blurOut({ duration: 0.6, stagger: 0.14 }), 2.7)
        .to(slots, { ...poseOf(p, 'cascade'), duration: 1.9, ease: 'power3.out', stagger: 0.11 }, 4.1)
        .call(() => play('deal'), null, 4.2)
        .to(q('.nl-hero__bsub > *'), { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.15 }, 5.2)
        .to(tagInsB, popOut({ stagger: 0.35 }), 5.8)
        .to({}, { duration: 1.5 });

      // --- Load: one card tumbles up, then the deck opens. Runs on the inner
      // wrapper as an offset from the pose, so it never fights the scrub. ---
      const rad = (deg) => (deg * Math.PI) / 180;
      // Offsets that cancel a slot's fan position, i.e. put that card at centre.
      const home = (i) => {
        const f = p.fan[i];
        return {
          x: (-f.x * Math.cos(rad(f.rot))) / f.s,
          y: (f.x * Math.sin(rad(f.rot))) / f.s,
          rotation: -f.rot
        };
      };
      const top = n - 1;
      const tl = gsap.timeline({ paused: true, defaults: { ease: 'power3.out' } });

      if (reduced) {
        tl.fromTo(stage, { opacity: 0 }, { opacity: 1, duration: 0.3 });
      } else {
        gsap.set(inners, { x: (i) => home(i).x, y: (i) => home(i).y, rotation: (i) => home(i).rotation, opacity: 0 });
        gsap.set(inners[top], { y: (p.H * 0.8) / p.fanScale, rotation: 34, opacity: 1 });
        gsap.set(wordsA, blurIn());
        gsap.set(tagInsA, popIn());
        gsap.set(q('.nl-hero__sub > *'), { opacity: 0, y: 14 });

        tl.to(wordsA, blurOut({ duration: 0.7, stagger: 0.07 }), 0.05)
          .to(inners[top], { y: home(top).y, rotation: home(top).rotation, duration: 1.05 }, 0)
          .set(inners, { opacity: 1 }, 0.82)
          .call(() => play('deal'), null, 0.86)
          .to(inners, { x: 0, y: 0, rotation: 0, duration: 0.95, ease: 'expo.out', stagger: { each: 0.035, from: 'end' } }, 0.86)
          .to(tagInsA, popOut({ stagger: 0.14 }), 1.35)
          .call(() => play('pop'), null, 1.38)
          .to(q('.nl-hero__sub > *'), { opacity: 1, y: 0, duration: 0.6, stagger: 0.09 }, 1.3);
      }
      intro.current = tl;
      // Rebuilt after a resize: the intro has already been seen, so skip to its end.
      if (played.current) tl.progress(1);
    },
    { scope: ref, dependencies: [scroller, reduced, layoutKey], revertOnUpdate: true }
  );

  // The intro waits for the preloader to hand over.
  useEffect(() => {
    if (!start || played.current) return;
    played.current = true;
    intro.current?.play();
  }, [start]);

  const roles = loaded ? numbers.live.toLocaleString() : '—';
  const companies = loaded ? numbers.companies.toLocaleString() : '—';

  return (
    <section className="nl-hero" ref={ref} id="top">
      <div className="nl-stage">
        <div className="nl-hero__a">
          <h1 className="nl-h1" aria-label="A place to land your next role.">
            <Words text={'A place to land your\nnext role.'} />
          </h1>
        </div>

        <div className="nl-hero__b">
          <Eyebrow accent="board">Live</Eyebrow>
          <h2 className="nl-h1" aria-label="Search, track, and land roles on one live board.">
            <Words text={'Search, track,\n& land roles on\none live board.'} lineClass={['', 'nl-crimson', '']} />
          </h2>
          <div className="nl-hero__bsub">
            <p className="nl-body">
              Every opening in one sortable table, with the full description a click away and your applications
              tracked privately in this browser.
            </p>
            <div className="nl-row">
              <GoButton onClick={() => onEnter()}>Open the board</GoButton>
              <TextLink onClick={onMore}>Read more</TextLink>
            </div>
          </div>
        </div>

        <Deck jobs={jobs} order={HERO_ORDER} onOpen={onOpenJob} />

        <Tag className="nl-tag--a" tone="blue">@remote</Tag>
        <Tag className="nl-tag--a" tone="green">@hiring</Tag>
        <Tag className="nl-tag--b" tone="red">@closing-soon</Tag>
        <Tag className="nl-tag--b" tone="dark">@new-today</Tag>

        <div className="nl-hero__sub">
          <p className="nl-body">
            {roles} live roles from {companies} companies, gathered on one board.
          </p>
          <div className="nl-row">
            <GoButton onClick={() => onEnter()}>Open the board</GoButton>
            <TextLink onClick={onMore}>Read more</TextLink>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Gateway: one featured role on a large colour panel                   */
/* ------------------------------------------------------------------ */

export function Gateway({ scroller, featured, onOpenJob }) {
  const ref = useRef(null);
  const [index, setIndex] = useState(0);
  const job = featured[index % featured.length];

  const move = (delta) => {
    play('whoosh');
    setIndex((v) => (v + delta + featured.length) % featured.length);
  };

  useGSAP(
    () => {
      gsap.from('.nl-gate__head > *', {
        y: 28,
        opacity: 0,
        duration: 0.8,
        ease: 'power3.out',
        stagger: 0.08,
        scrollTrigger: { scroller, trigger: ref.current, start: 'top 78%' }
      });
      gsap.fromTo(
        '.nl-gate__panel',
        { clipPath: 'inset(7% 5% 7% 5% round 30px)', y: 50 },
        {
          clipPath: 'inset(0% 0% 0% 0% round 22px)',
          y: 0,
          ease: 'none',
          scrollTrigger: { scroller, trigger: '.nl-gate__panel', start: 'top 96%', end: 'top 38%', scrub: 0.6 }
        }
      );
      gsap.fromTo(
        '.nl-gate__glyph',
        { yPercent: 12 },
        {
          yPercent: -12,
          ease: 'none',
          scrollTrigger: { scroller, trigger: '.nl-gate__panel', start: 'top bottom', end: 'bottom top', scrub: true }
        }
      );
    },
    { scope: ref, dependencies: [scroller] }
  );

  const chips = job
    ? [modeOf(job), job.employment_type, cleanSalary(job.salary), job.deadline_display && `Closes ${job.deadline_display}`].filter(
        Boolean
      )
    : [];

  return (
    <section className="nl-gate nl-wrap" ref={ref} id="featured">
      <div className="nl-gate__head">
        <Eyebrow accent="soon">Featured · closing</Eyebrow>
        <h2 className="nl-h2" aria-label="Gateway to hiring teams.">
          Gateway to
          <br />
          hiring teams.
        </h2>
        <Tag className="nl-tag--static nl-gate__tag" tone="dark">@featured</Tag>
      </div>

      <div className="nl-gate__panel">
        <span className="nl-gate__sun" aria-hidden="true" />
        <span className="nl-gate__glyph" aria-hidden="true">
          {job ? initialsOf(job.company) : 'NR'}
        </span>

        <p className="nl-gate__count" aria-hidden="true">
          0{index + 1} <i>/</i> 0{featured.length}
        </p>

        <div className="nl-gate__body" key={index}>
          {job ? (
            <>
              <p className="nl-gate__co">
                <Logo name={job.company} src={job.company_logo} />
                <span>{job.company}</span>
              </p>
              <h3 className="nl-gate__title">{job.title}</h3>
              <ul className="nl-chips">
                {chips.map((chip) => (
                  <li key={chip}>{chip}</li>
                ))}
              </ul>
            </>
          ) : (
            <h3 className="nl-gate__title nl-gate__title--wait">Loading live roles…</h3>
          )}
        </div>

        {job && (
          <Pill tone="light" className="nl-gate__view" onClick={() => onOpenJob(job)}>
            View role
          </Pill>
        )}
        <div className="nl-gate__arrows">
          <button type="button" className="nl-round" aria-label="Previous featured role" onClick={() => move(-1)}>
            <ArrowLeft aria-hidden="true" />
          </button>
          <button type="button" className="nl-round" aria-label="Next featured role" onClick={() => move(1)}>
            <ArrowRight aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Trusted: the companies currently hiring, as a slow marquee            */
/* ------------------------------------------------------------------ */

export function Trusted({ scroller, companies }) {
  const ref = useRef(null);
  const names = companies.filter(Boolean);

  useGSAP(
    () => {
      gsap.from('.nl-trust__head > *', {
        y: 20,
        opacity: 0,
        duration: 0.7,
        ease: 'power3.out',
        stagger: 0.08,
        scrollTrigger: { scroller, trigger: ref.current, start: 'top 82%' }
      });
    },
    { scope: ref, dependencies: [scroller] }
  );

  return (
    <section className="nl-trust nl-wrap" ref={ref}>
      <div className="nl-trust__head">
        <h3 className="nl-h3">
          Hiring now on <span className="nl-mute">the board.</span>
        </h3>
        <p className="nl-small">Real teams with open roles today, pulled straight from the listings.</p>
      </div>
      <div className="nl-marquee" aria-hidden="true">
        <div className="nl-marquee__track">
          {[...names, ...names].map((company, i) => (
            <span className="nl-wordmark" key={i}>
              <Logo name={company.name} src={company.logo} />
              {company.name}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Story: a stack flies through the copy, cascades, then files itself   */
/* into a folder beside "One board for every stack & mode."             */
/* ------------------------------------------------------------------ */

function storyPoses(W, H, n) {
  const mobile = W < 820;
  const base = mobile ? Math.min(W * 0.3, H * 0.2) : Math.min(W * 0.15, H * 0.27, 230);
  const ratio = 1.25;

  const cell = mobile ? Math.min(W * 0.27, H * 0.16) : Math.min(W * 0.135, (H * 0.56) / 2.6, 200);
  const gapX = cell * 1.1;
  const gapY = cell * ratio * 1.08;
  const gx = mobile ? 0 : W * 0.235;
  const gy = mobile ? H * 0.2 : H * 0.1;
  const pad = cell * 0.14;
  const bar = cell * 0.27;
  const tabs = cell * 0.26;

  const above = [];
  const stack = [];
  const cascade = [];
  const grid = [];
  for (let i = 0; i < n; i++) {
    above.push({ x: W * 0.03 + i * 5, y: -H * 0.95 - i * 8, rot: -22 + i * 5, s: 0.86 });
    stack.push({ x: W * 0.03 + i * 5, y: -H * 0.13 - i * 6, rot: -9 + i * 3.4, s: 0.86 });
    cascade.push({
      x: mobile ? (-0.27 + i * 0.105) * W : (-0.29 + i * 0.115) * W,
      y: mobile ? (-0.16 + i * 0.07) * H : (-0.21 + i * 0.085) * H,
      rot: 0,
      s: mobile ? 0.8 : 0.94
    });
    grid.push({
      x: gx + ((i % 3) - 1) * gapX,
      y: gy + (Math.floor(i / 3) - 0.5) * gapY,
      rot: 0,
      s: cell / base
    });
  }

  const gridH = gapY + cell * ratio;
  const folder = {
    w: gapX * 2 + cell + pad * 2,
    h: tabs + bar + gridH + pad * 2,
    x: gx,
    y: gy - (tabs + bar) / 2,
    bar,
    tabs
  };
  return { W, H, base, ratio, above, stack, cascade, grid, folder };
}

// Words of the statement. Objects are a coloured word or an inline icon.
const STORY_LINES = [
  ['Whether', "you're", 'a', 'graduate', 'hunting', 'a', 'first', 'offer'],
  ['/', 'or', 'a', 'senior', 'seeking', { word: 'sharper', tone: 'nl-teal' }, 'roles', { icon: 'case' }, 'NextRole'],
  ['connects', 'you', 'to', 'every', 'opening', { icon: 'tag' }, 'worth', 'applying', 'for.']
];
const STORY_TEXT =
  "Whether you're a graduate hunting a first offer, or a senior seeking sharper roles, NextRole connects you to every opening worth applying for.";

const VISION_ICONS = [
  { Icon: PenTool, x: 14, y: 4, r: -8 },
  { Icon: Palette, x: 0, y: 36, r: 18 },
  { Icon: Layers, x: 22, y: 40, r: -4 },
  { Icon: Compass, x: 47, y: 46, r: 12 },
  { Icon: Code2, x: 74, y: 30, r: -14 },
  { Icon: Database, x: 12, y: 74, r: 8 },
  { Icon: Smartphone, x: 33, y: 78, r: -20 },
  { Icon: Bug, x: 62, y: 76, r: 26 }
];

export function Story({ scroller, layoutKey, remote, onsite, counts, onOpenJob, onEnter }) {
  const ref = useRef(null);
  const [tab, setTab] = useState('remote');
  const jobs = tab === 'remote' ? remote : onsite;

  const { contextSafe } = useGSAP(
    () => {
      const root = ref.current;
      const q = gsap.utils.selector(root);
      const stage = q('.nl-stage')[0];
      const slots = q('.nl-deck__slot');
      const folder = q('.nl-folder')[0];
      const tags = q('.nl-tag');
      const tagIns = q('.nl-tag__in');
      const words = q('.nl-story__text .nl-w');
      const visionWords = q('.nl-vision .nl-w');
      const icons = q('.nl-vision__icons > span');

      const p = storyPoses(stage.clientWidth, stage.clientHeight, slots.length);
      stage.style.setProperty('--cw', `${p.base}px`);
      stage.style.setProperty('--ch', `${p.base * p.ratio}px`);
      folder.style.width = `${p.folder.w}px`;
      folder.style.height = `${p.folder.h}px`;
      folder.style.setProperty('--bar', `${p.folder.bar}px`);
      folder.style.setProperty('--tabs', `${p.folder.tabs}px`);
      gsap.set(folder, { xPercent: -50, yPercent: -50, x: p.folder.x, y: p.folder.y, autoAlpha: 0 });
      gsap.set(tags[0], { x: -p.W * 0.3, y: -p.H * 0.17 });
      gsap.set(tags[1], { x: p.W * 0.27, y: -p.H * 0.15 });

      gsap.set(q('.nl-story__text'), { yPercent: -50 });
      gsap.set(words, { opacity: 0.14 });
      gsap.set(slots, poseOf(p, 'above'));
      gsap.set(tagIns, popIn());
      gsap.set(q('.nl-vision__eye'), { opacity: 0, scale: 0.5 });
      gsap.set(visionWords, blurIn());
      gsap.set(q('.nl-vision__sub'), { autoAlpha: 0, y: 14 });
      gsap.set(icons, { scale: 0, opacity: 0 });

      gsap
        .timeline({ defaults: { ease: 'none' }, scrollTrigger: scrub(scroller, root) })
        // 1. the copy lights up word by word while the stack drops through it
        .to(words, { opacity: 1, duration: 0.35, stagger: 0.085 }, 0)
        .to(slots, { ...poseOf(p, 'stack'), duration: 1.7, ease: 'power2.out', stagger: 0.03 }, 0)
        .to(tagIns, popOut({ duration: 0.45, stagger: 0.3 }), 1)
        // 2. copy leaves, stack spreads into a diagonal cascade
        .to(q('.nl-story__text'), { yPercent: -120, opacity: 0, duration: 1.2, ease: 'power1.in' }, 2.7)
        .to(tags, { opacity: 0, duration: 0.5 }, 2.7)
        .to(slots, { ...poseOf(p, 'cascade'), duration: 1.6, ease: 'power2.inOut', stagger: 0.07 }, 2.6)
        .call(() => play('deal'), null, 2.9)
        // 3. cascade files into the folder grid; the vision copy arrives
        .to(slots, { ...poseOf(p, 'grid'), duration: 1.7, ease: 'power2.inOut', stagger: 0.05 }, 4.7)
        .to(q('.nl-vision__eye'), { opacity: 1, scale: 1, duration: 0.4 }, 5.2)
        .to(visionWords, blurOut({ duration: 0.5, stagger: 0.1 }), 5.3)
        .to(folder, { autoAlpha: 1, duration: 0.6 }, 5.8)
        .to(q('.nl-vision__sub'), { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.12 }, 6)
        .to(icons, { scale: 1, opacity: 1, duration: 0.5, ease: 'back.out(2)', stagger: 0.07 }, 6.1)
        .call(() => play('pop'), null, 6.2)
        .to({}, { duration: 1.7 });
    },
    { scope: ref, dependencies: [scroller, layoutKey], revertOnUpdate: true }
  );

  const switchTab = contextSafe((next) => {
    if (next === tab) return;
    play('deal');
    const cards = ref.current.querySelectorAll('.nl-deck__in');
    gsap
      .timeline()
      .to(cards, { rotationY: 90, opacity: 0, duration: 0.18, ease: 'power2.in', stagger: 0.03 })
      .add(() => setTab(next))
      .to(cards, { rotationY: 0, opacity: 1, duration: 0.34, ease: 'power2.out', stagger: 0.03 });
  });

  const count = tab === 'remote' ? counts.remote : counts.onsite;

  return (
    <section className="nl-story" ref={ref} id="roles">
      <div className="nl-stage">
        <p className="nl-story__text" aria-label={STORY_TEXT}>
          {STORY_LINES.map((line, li) => (
            <span className="nl-line" key={li} aria-hidden="true">
              {line.map((part, wi) => {
                if (typeof part === 'string') {
                  return (
                    <React.Fragment key={wi}>
                      <span className="nl-w">{part}</span>{' '}
                    </React.Fragment>
                  );
                }
                if (part.icon) {
                  return (
                    <React.Fragment key={wi}>
                      <span className={`nl-w nl-inline nl-inline--${part.icon}`}>
                        {part.icon === 'case' ? <Briefcase /> : <TagIcon />}
                      </span>{' '}
                    </React.Fragment>
                  );
                }
                return (
                  <React.Fragment key={wi}>
                    <span className={`nl-w ${part.tone}`}>{part.word}</span>{' '}
                  </React.Fragment>
                );
              })}
            </span>
          ))}
        </p>

        <div className="nl-vision">
          <Eye className="nl-vision__eye" aria-hidden="true" />
          <h2 className="nl-h2 nl-h2--sm" aria-label="One board for every stack and mode.">
            <Words text={'One board\nfor every stack & mode.'} />
          </h2>
          <p className="nl-body nl-vision__sub">
            Each listing is tagged by category, experience, skills and work mode, so the board bends to the way you
            search.
          </p>
          <TextLink className="nl-vision__sub" onClick={() => onEnter()}>
            Read more
          </TextLink>
          <div className="nl-vision__icons" aria-hidden="true">
            {VISION_ICONS.map(({ Icon, x, y, r }, i) => (
              <span key={i} style={{ left: `${x}%`, top: `${y}%`, rotate: `${r}deg` }}>
                <Icon />
              </span>
            ))}
          </div>
        </div>

        <div className="nl-folder">
          <div className="nl-folder__tabs" role="tablist" aria-label="Work mode">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'remote'}
              className={tab === 'remote' ? 'is-on' : ''}
              onClick={() => switchTab('remote')}
            >
              Remote
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'onsite'}
              className={tab === 'onsite' ? 'is-on' : ''}
              onClick={() => switchTab('onsite')}
            >
              On-site
            </button>
            <span className="nl-folder__chip">
              <i /> {count ? `${count.toLocaleString()} roles` : 'Live'}
            </span>
          </div>
          <div className="nl-folder__bar">
            <span>{tab === 'remote' ? 'Remote' : 'On-site & hybrid'}</span>
          </div>
          <div className="nl-folder__body" />
        </div>

        <Deck jobs={jobs} order={[6, 9, 2, 8, 7, 5]} onOpen={onOpenJob} />

        <Tag tone="dark">@graduate</Tag>
        <Tag tone="blue">@senior</Tag>
      </div>
    </section>
  );
}
