import React, { useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import {
  ArrowLeft,
  ArrowRight,
  Archive,
  BarChart3,
  Briefcase,
  Bug,
  Check,
  CircleCheck,
  Code2,
  Compass,
  Database,
  Flame,
  Gem,
  Hexagon,
  Layers,
  Palette,
  PenTool,
  Rocket,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
  Zap
} from 'lucide-react';
import JobCard, { Logo, paletteAt } from './JobCard';
import { Words, Eyebrow, Tag, Pill, GoButton, TextLink, scrub, popIn, popOut } from './kit';
import { createChipSim } from './chips';
import { play } from './sfx';

const reveal = (scroller, trigger, start = 'top 80%') => ({ scroller, trigger, start });

/* ------------------------------------------------------------------ */
/* Among: two rows of company tiles riding a sine wave                  */
/* ------------------------------------------------------------------ */

export function Among({ scroller, tiles, reduced }) {
  const ref = useRef(null);
  const half = Math.ceil(tiles.length / 2);
  const rows = [tiles.slice(0, half), tiles.slice(half)];

  useGSAP(
    () => {
      const root = ref.current;
      const waves = gsap.utils.toArray('.nl-wave', root).map((el, r) => ({
        items: Array.from(el.children),
        dir: r ? -1 : 1,
        phase: r * 1.7,
        offset: 0
      }));
      let width = 0;
      let size = 0;
      let gap = 0;
      let active = false;
      let boost = 0;

      const measure = () => {
        width = root.clientWidth;
        size = waves[0].items[0]?.offsetWidth || 64;
        gap = size * 1.75;
      };

      // Each tile's x comes from a looping offset; its y and tilt come from
      // where that x falls on a sine curve. Moving x makes the row "swim".
      const paint = (dt) => {
        waves.forEach((wave) => {
          const total = wave.items.length * gap;
          wave.offset = (wave.offset + wave.dir * (reduced ? 0 : 26 + boost) * dt) % total;
          wave.items.forEach((item, i) => {
            const x = ((((i * gap + wave.offset) % total) + total) % total) - gap;
            const angle = (x / Math.max(width, 1)) * Math.PI * 2.2 + wave.phase;
            const y = Math.sin(angle) * size * 0.42;
            item.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${Math.cos(angle) * 7}deg)`;
          });
        });
      };

      const tick = (_time, deltaMs) => {
        if (!active) return;
        paint(Math.min(deltaMs, 50) / 1000);
        boost *= 0.93;
      };

      measure();
      paint(0);
      gsap.ticker.add(tick);
      ScrollTrigger.addEventListener('refresh', measure);

      ScrollTrigger.create({
        scroller,
        trigger: root,
        start: 'top bottom',
        end: 'bottom top',
        onToggle: (self) => {
          active = self.isActive;
        },
        // Scrolling pushes the rows along a little faster.
        onUpdate: (self) => {
          boost = Math.min(240, Math.abs(self.getVelocity()) * 0.05);
        }
      });

      const words = gsap.utils.toArray('.nl-w', root);
      gsap.fromTo(words, { opacity: 0, y: 14, filter: 'blur(12px)' }, {
        opacity: 1,
        y: 0,
        filter: 'blur(0px)',
        duration: 0.7,
        ease: 'power3.out',
        stagger: 0.07,
        scrollTrigger: reveal(scroller, '.nl-among__copy', 'top 76%')
      });
      gsap.from('.nl-among__copy .nl-small, .nl-among__mark', {
        opacity: 0,
        y: 12,
        duration: 0.6,
        delay: 0.35,
        ease: 'power3.out',
        scrollTrigger: reveal(scroller, '.nl-among__copy', 'top 76%')
      });

      return () => {
        gsap.ticker.remove(tick);
        ScrollTrigger.removeEventListener('refresh', measure);
      };
    },
    { scope: ref, dependencies: [scroller, reduced] }
  );

  return (
    <section className="nl-among" ref={ref} id="teams">
      {rows.map((row, r) => (
        <React.Fragment key={r}>
          <div className="nl-wave" aria-hidden="true">
            {row.map((company, i) => (
              <span className="nl-avatar" key={i} style={{ '--a-bg': paletteAt(i * 3 + r * 5).bg, '--a-ink': paletteAt(i * 3 + r * 5).ink }}>
                <Logo name={company?.name} src={company?.logo} />
              </span>
            ))}
          </div>
          {r === 0 && (
            <div className="nl-among__copy">
              <Users className="nl-among__mark" aria-hidden="true" />
              <h2 className="nl-h2" aria-label="You will find your team among them.">
                <Words text={'You will find your team\namong them'} />
              </h2>
              <p className="nl-small">Startups, agencies and product companies, all hiring on one board.</p>
            </div>
          )}
        </React.Fragment>
      ))}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Bento: what the board does, as four cards                            */
/* ------------------------------------------------------------------ */

const WHEEL = ['Google sign-in', 'No tracking', 'Local-first', 'Private by design', 'Cloud synced', 'Yours alone', 'No passwords'];

export function Bento({ scroller, minis, daily, numbers, onEnter }) {
  const ref = useRef(null);
  const [done, setDone] = useState([true, false, false]);
  // Until the data arrives, draw a quiet placeholder skyline.
  const bars = daily.length ? daily : Array.from({ length: 10 }, (_, i) => ({ date: String(i), count: 0 }));
  const peak = Math.max(1, ...bars.map((d) => d.count));

  useGSAP(
    () => {
      const root = ref.current;
      gsap.fromTo(gsap.utils.toArray('.nl-bento__head .nl-w', root), { opacity: 0, y: 14, filter: 'blur(12px)' }, {
        opacity: 1,
        y: 0,
        filter: 'blur(0px)',
        duration: 0.7,
        ease: 'power3.out',
        stagger: 0.07,
        scrollTrigger: reveal(scroller, '.nl-bento__head')
      });
      gsap.utils.toArray('.nl-bcard', root).forEach((card) => {
        gsap.from(card, {
          y: 60,
          opacity: 0,
          duration: 0.9,
          ease: 'power3.out',
          scrollTrigger: reveal(scroller, card, 'top 88%')
        });
      });
      gsap.from('.nl-bars i', {
        scaleY: 0,
        duration: 0.9,
        ease: 'power3.out',
        stagger: 0.06,
        scrollTrigger: reveal(scroller, '.nl-bars', 'top 85%')
      });
      // The right column drifts against the left one as the section passes.
      gsap.fromTo(
        '.nl-bento__col--r',
        { y: 40 },
        { y: -40, ease: 'none', scrollTrigger: { scroller, trigger: '.nl-bento__grid', start: 'top bottom', end: 'bottom top', scrub: true } }
      );
    },
    { scope: ref, dependencies: [scroller] }
  );

  const toggle = (i) => {
    setDone((list) => list.map((v, n) => (n === i ? !v : v)));
    play('pop');
  };

  return (
    <section className="nl-bento nl-wrap" ref={ref} id="tracker">
      <div className="nl-bento__head">
        <Eyebrow accent="tracker">Your private</Eyebrow>
        <h2 className="nl-h2" aria-label="Every application tells a story.">
          <Words text={'Every application\ntells a story'} />
        </h2>
      </div>

      <div className="nl-bento__grid">
        <div className="nl-bento__col">
          <article className="nl-bcard">
            <div className="nl-bcard__media nl-track">
              <span className="nl-live">
                <i /> Try it
              </span>
              <ul>
                {minis.map((job, i) => (
                  <li key={i}>
                    <button type="button" role="checkbox" aria-checked={done[i]} className={done[i] ? 'is-done' : ''} onClick={() => toggle(i)}>
                      <span className="nl-check">{done[i] && <Check aria-hidden="true" />}</span>
                      <span className="nl-track__title">{job?.title || 'Loading role…'}</span>
                      <span className="nl-track__co">{job?.company || ''}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <Tag className="nl-tag--static nl-track__tag" tone="blue">@applied</Tag>
            </div>
            <h3>Tick it off. Keep it yours.</h3>
            <p>Mark a role as applied and it stays marked, saved in this browser and never on a server.</p>
            <TextLink onClick={() => onEnter({ tab: 'applied' })}>See your applied roles</TextLink>
          </article>

          <article className="nl-bcard">
            <div className="nl-bcard__media nl-radar">
              <span className="nl-radar__ring" aria-hidden="true" />
              <span className="nl-radar__ring nl-radar__ring--2" aria-hidden="true" />
              <p className="nl-radar__num">
                <strong>{numbers.closingSoon.toLocaleString()}</strong>
                <span>roles closing within 3 days</span>
              </p>
            </div>
            <h3>Never miss a deadline.</h3>
            <p>Closing dates are read from every listing, sorted soonest first, and flagged before they pass.</p>
            <TextLink onClick={() => onEnter({ tab: 'deadline_soon' })}>See what closes soon</TextLink>
          </article>
        </div>

        <div className="nl-bento__col nl-bento__col--r">
          <article className="nl-bcard">
            <div className="nl-bcard__media nl-chart">
              <p className="nl-chart__label">
                <BarChart3 aria-hidden="true" /> New roles per day
                {daily.length > 0 && <span>last {daily.length} active days</span>}
              </p>
              <div className="nl-bars" aria-hidden="true">
                {bars.map((bar) => (
                  <i key={bar.date} title={`${bar.date}: ${bar.count} new roles`} style={{ height: `${Math.max(4, (bar.count / peak) * 100)}%` }} />
                ))}
              </div>
            </div>
            <h3>Watch the market move.</h3>
            <p>What appeared, what was delisted, which skills are asked for most: one toggle away on the board.</p>
            <TextLink onClick={() => onEnter()}>Open the analytics</TextLink>
          </article>

          <article className="nl-bcard nl-bcard--dark">
            <ShieldCheck className="nl-bcard__badge" aria-hidden="true" />
            <div className="nl-wheel" aria-hidden="true">
              <ul>
                {[...WHEEL, ...WHEEL].map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
            <p className="nl-sr">Private by design. Google sign-in, no passwords, no tracking; your progress stays in your browser.</p>
          </article>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Market: categories as a draggable row of art tiles                   */
/* ------------------------------------------------------------------ */

const CATEGORY_ICONS = [
  [/software|engineer/i, Code2],
  [/qa|test/i, Bug],
  [/full/i, Layers],
  [/design|ui/i, Palette],
  [/manage|program/i, Compass],
  [/front/i, PenTool],
  [/back/i, Database],
  [/data|ai/i, Sparkles],
  [/mobile|app/i, Smartphone],
  [/wordpress|cms/i, Hexagon]
];
const iconFor = (name) => (CATEGORY_ICONS.find(([re]) => re.test(name)) || [null, Briefcase])[1];

export function Market({ scroller, layoutKey, categories, onEnter }) {
  const ref = useRef(null);
  const rail = useRef(null);
  const thumb = useRef(null);
  const pin = useRef(null); // the ScrollTrigger that drives the row
  const list = categories.length ? categories : Array.from({ length: 5 }, () => null);

  useGSAP(
    () => {
      const root = ref.current;
      const q = gsap.utils.selector(root);
      const stage = q('.nl-stage')[0];
      const view = q('.nl-market__view')[0];
      const row = rail.current;

      // How far the row has to travel for its last tile to come fully into view.
      const distance = Math.max(0, row.scrollWidth - view.clientWidth);
      // One viewport to stand in, plus the travel: so 1px of vertical scroll
      // moves the row exactly 1px sideways.
      root.style.height = `${stage.offsetHeight + distance}px`;

      const visible = Math.min(1, view.clientWidth / row.scrollWidth);
      thumb.current.style.width = `${visible * 100}%`;
      thumb.current.style.left = '0%';

      const slide = gsap.to(row, {
        x: -distance,
        ease: 'none', // required: any easing breaks the 1:1 link with the scrollbar
        scrollTrigger: scrub(scroller, root, {
          onUpdate: (self) => {
            thumb.current.style.left = `${self.progress * (1 - visible) * 100}%`;
          }
        })
      });
      pin.current = slide.scrollTrigger;

      gsap.fromTo(q('.nl-market__copy .nl-w'), { opacity: 0, y: 14, filter: 'blur(12px)' }, {
        opacity: 1,
        y: 0,
        filter: 'blur(0px)',
        duration: 0.7,
        ease: 'power3.out',
        stagger: 0.09,
        scrollTrigger: reveal(scroller, root, 'top 55%')
      });
      gsap.from(q('.nl-market__copy > :not(h2)'), {
        opacity: 0,
        y: 14,
        duration: 0.6,
        delay: 0.3,
        ease: 'power3.out',
        stagger: 0.08,
        scrollTrigger: reveal(scroller, root, 'top 55%')
      });
      // Opacity only: this pill has a CSS transition on transform (its press
      // effect), and GSAP must never tween a property CSS is also transitioning.
      gsap.from(q('.nl-market__all'), { opacity: 0, duration: 0.6, delay: 0.5, scrollTrigger: reveal(scroller, root, 'top 55%') });
      // Tiles resolve out of a blur, one after another, as in the reference.
      // On the tile, not its artwork: the artwork's hover transition would
      // make GSAP misread where the entrance should end.
      gsap.from(q('.nl-tile'), {
        opacity: 0,
        x: 70,
        filter: 'blur(14px)',
        duration: 0.9,
        ease: 'power3.out',
        stagger: 0.08,
        scrollTrigger: reveal(scroller, root, 'top 55%')
      });

      return () => {
        pin.current = null;
      };
    },
    { scope: ref, dependencies: [scroller, layoutKey, categories.length], revertOnUpdate: true }
  );

  // The row has no scrollbar of its own, so the arrows and keyboard focus
  // move the page instead, staying inside this section's scroll range.
  const scrollRowTo = (offset) => {
    const trigger = pin.current;
    if (!trigger) return;
    const top = gsap.utils.clamp(trigger.start, trigger.end, trigger.start + offset);
    scroller.scrollTo({ top, behavior: 'smooth' });
  };

  const step = (dir) => {
    const trigger = pin.current;
    if (!trigger) return;
    const tile = rail.current.querySelector('.nl-tile');
    const travelled = scroller.scrollTop - trigger.start;
    scrollRowTo(travelled + dir * (tile.offsetWidth + 16) * 2);
  };

  // Tabbing to a tile that is off screen brings it into view.
  const revealTile = (event) => {
    if (event.currentTarget.matches(':focus-visible')) scrollRowTo(event.currentTarget.offsetLeft - 24);
  };

  return (
    <section className="nl-market" ref={ref} id="categories">
      <div className="nl-stage nl-market__stage">
        <div className="nl-market__copy">
          <Eyebrow accent="closer">Get more</Eyebrow>
          <h2 className="nl-h2" aria-label="A market for every skill.">
            <Words text={'A market\nfor every skill'} />
          </h2>
          <p className="nl-body">Browse the board by discipline. Each tile opens the table already filtered to that field.</p>
          <div className="nl-market__nav">
            <button type="button" className="nl-round nl-round--ghost" aria-label="Scroll categories back" onClick={() => step(-1)}>
              <ArrowLeft aria-hidden="true" />
            </button>
            <button type="button" className="nl-round nl-round--ghost" aria-label="Scroll categories forward" onClick={() => step(1)}>
              <ArrowRight aria-hidden="true" />
            </button>
          </div>
        </div>

        <Pill tone="magenta" className="nl-market__all" onClick={() => onEnter()}>
          View all
        </Pill>

        <div className="nl-market__view">
          <div className="nl-market__rail" ref={rail}>
            {list.map((category, i) => {
              const Icon = category ? iconFor(category.name) : Briefcase;
              return (
                <button
                  type="button"
                  className="nl-tile"
                  key={category?.name || i}
                  disabled={!category}
                  onFocus={revealTile}
                  onClick={() => category && onEnter({ category: category.name })}
                >
                  <span className={`nl-tile__art nl-tile__art--${i % 6}`}>
                    <Icon aria-hidden="true" />
                  </span>
                  <span className="nl-tile__name">{category?.name || 'Loading…'}</span>
                  <span className="nl-tile__count">{category ? `${category.count.toLocaleString()} roles` : ''}</span>
                </button>
              );
            })}
          </div>
          <div className="nl-market__track" aria-hidden="true">
            <span ref={thumb} />
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Zoom: one role fills the screen, then settles into a wall of roles   */
/* ------------------------------------------------------------------ */

const ZOOM_ICONS = [Search, Palette, Briefcase, Database, Code2];

export function Zoom({ scroller, layoutKey, jobs, onOpenJob }) {
  const ref = useRef(null);
  const centre = Math.floor(jobs.length / 2);
  const lead = jobs[centre];

  useGSAP(
    () => {
      const root = ref.current;
      const q = gsap.utils.selector(root);
      const stage = q('.nl-stage')[0];
      const hero = q('.nl-zoom__lead')[0];
      const tiles = q('.nl-zoom__cell');
      const pops = q('.nl-zoom__pop');
      const W = stage.clientWidth;
      const H = stage.clientHeight;

      // The lead card starts scaled up to nearly the full width of the stage.
      // topAt(f) is the y offset that puts its top edge at fraction f of the
      // stage height while it is that big.
      const big = (W * 0.94) / hero.offsetWidth;
      const topAt = (fraction) => H * (fraction - 0.5) + (hero.offsetHeight * big) / 2;

      // Each tile starts pushed outward from the centre, so the wall appears
      // to rush in from beyond the edges. Measured before any transform exists.
      const box = stage.getBoundingClientRect();
      const away = tiles.map((el) => {
        const cell = el.getBoundingClientRect();
        return {
          x: (cell.left + cell.width / 2 - (box.left + box.width / 2)) * 0.9,
          y: (cell.top + cell.height / 2 - (box.top + box.height / 2)) * 0.9
        };
      });

      gsap.set(hero, { scale: big, y: topAt(1.02) });
      gsap.set(tiles, { opacity: 0, scale: 1.7, x: (i) => away[i].x, y: (i) => away[i].y });
      gsap.set(q('.nl-zoom__lead .nl-card'), { opacity: 0 });
      gsap.set(pops, popIn());

      gsap
        .timeline({ defaults: { ease: 'none' }, scrollTrigger: scrub(scroller, root) })
        .to(hero, { y: topAt(0.74), duration: 1.3, ease: 'power2.out' }, 0.2)
        .to(q('.nl-zoom__icons'), { y: -H * 0.5, opacity: 0, duration: 1.2, ease: 'power2.in' }, 1.7)
        .to(hero, { scale: 1, y: 0, duration: 2, ease: 'power2.inOut' }, 1.7)
        .call(() => play('whoosh'), null, 1.9)
        .to(tiles, { opacity: 1, scale: 1, x: 0, y: 0, duration: 1.6, ease: 'power3.out', stagger: { each: 0.035, from: 'center' } }, 2.3)
        .to(q('.nl-zoom__lead .nl-card'), { opacity: 1, duration: 0.5 }, 3.2)
        .to(pops, popOut({ duration: 0.45, stagger: 0.2 }), 3.6)
        .call(() => play('pop'), null, 3.7)
        .to({}, { duration: 1.2 });
    },
    { scope: ref, dependencies: [scroller, layoutKey], revertOnUpdate: true }
  );

  // The icon row pops in as the scene arrives, on its own clock, so the stage
  // is never empty. (The scrub above only moves the row's container away.)
  useGSAP(
    () => {
      gsap.from(gsap.utils.toArray('.nl-zoom__icons span', ref.current), {
        scale: 0.3,
        opacity: 0,
        duration: 0.5,
        ease: 'back.out(2)',
        stagger: { each: 0.07, from: 'center' },
        scrollTrigger: { scroller, trigger: ref.current, start: 'top 60%', toggleActions: 'play none none reverse' }
      });
    },
    { scope: ref, dependencies: [scroller] }
  );

  return (
    <section className="nl-zoom" ref={ref} id="wall">
      <div className="nl-stage">
        <div className="nl-zoom__icons" aria-hidden="true">
          {ZOOM_ICONS.map((Icon, i) => (
            <span key={i} className={i === 2 ? 'is-lead' : ''}>
              <Icon />
            </span>
          ))}
        </div>

        <div className="nl-zoom__grid">
          {jobs.map((job, i) =>
            i === centre ? (
              <div className="nl-zoom__gap" key={i} />
            ) : (
              <div className="nl-zoom__cell" key={i}>
                <JobCard job={job} index={i * 3 + 1} onOpen={onOpenJob} />
              </div>
            )
          )}
        </div>

        <div className="nl-zoom__lead">
          <JobCard job={lead} index={7} onOpen={onOpenJob} focusable />
          <Tag className="nl-tag--static nl-zoom__pop nl-zoom__tag" tone="orange">@role-of-the-day</Tag>
          <span className="nl-zoom__pop nl-zoom__like" aria-hidden="true">
            <Flame /> Hot
          </span>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Numbers: three live counts, laid out like overlapping price cards    */
/* ------------------------------------------------------------------ */

export function Numbers({ scroller, numbers, loaded, onEnter }) {
  const ref = useRef(null);
  const cards = [
    { label: 'Live roles', value: numbers.live, note: 'open for applications', tab: 'all' },
    { label: 'Closing soon', value: numbers.closingSoon, note: 'within three days', tab: 'deadline_soon', hot: true },
    { label: 'Companies', value: numbers.companies, note: 'hiring on the board', tab: 'all' }
  ];

  useGSAP(
    () => {
      const root = ref.current;
      gsap.from('.nl-numbers__copy > *', {
        opacity: 0,
        y: 18,
        duration: 0.7,
        ease: 'power3.out',
        stagger: 0.08,
        scrollTrigger: reveal(scroller, root, 'top 75%')
      });
      gsap.from('.nl-stat', {
        y: 90,
        opacity: 0,
        rotation: (i) => (i - 1) * 14,
        duration: 0.9,
        ease: 'back.out(1.5)',
        stagger: 0.1,
        scrollTrigger: reveal(scroller, '.nl-numbers__cards', 'top 82%')
      });
      // Count up from zero once the cards are on screen.
      gsap.utils.toArray('.nl-stat strong', root).forEach((el) => {
        const target = Number(el.dataset.value) || 0;
        const counter = { v: 0 };
        gsap.to(counter, {
          v: target,
          duration: 1.4,
          ease: 'power2.out',
          scrollTrigger: reveal(scroller, '.nl-numbers__cards', 'top 82%'),
          onUpdate: () => {
            el.textContent = Math.round(counter.v).toLocaleString();
          }
        });
      });
    },
    { scope: ref, dependencies: [scroller, loaded], revertOnUpdate: true }
  );

  return (
    <section className="nl-numbers nl-wrap" ref={ref} id="numbers">
      <div className="nl-numbers__copy">
        <Zap className="nl-numbers__mark" aria-hidden="true" />
        <h3 className="nl-h3">The board, live</h3>
        <p className="nl-small">Counted from today's listings and refreshed from the cloud every time you open the board.</p>
      </div>
      <div className="nl-numbers__cards">
        {cards.map((card, i) => (
          <button type="button" className={`nl-stat ${card.hot ? 'nl-stat--hot' : ''}`} key={card.label} onClick={() => onEnter({ tab: card.tab })}>
            {/* GSAP animates the button; the tilt and hover lift live on this inner layer */}
            <span className="nl-stat__in" style={{ '--tilt': `${(i - 1) * 4}deg` }}>
              <span className="nl-stat__label">
                {card.label}
                {card.hot && <em>Hot</em>}
              </span>
              <strong data-value={card.value}>{loaded ? card.value.toLocaleString() : '—'}</strong>
              <span className="nl-stat__note">{card.note}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Lime: a marquee panel that icon chips fall into                      */
/* ------------------------------------------------------------------ */

const CHIP_ICONS = [Gem, Rocket, Hexagon, Compass, Sparkles, Code2, Palette, Layers, CircleCheck, Briefcase];
const PHRASES = ['Inspired by people', 'New roles daily', 'Apply with clarity', 'Careers can ride'];

export function Lime({ scroller, tiles, reduced }) {
  const ref = useRef(null);

  useGSAP(
    () => {
      const root = ref.current;
      const pit = root.querySelector('.nl-lime__pit');
      const sim = createChipSim(pit, Array.from(pit.children), { onHit: () => play('tock') });
      let dropped = false;

      const move = (event) => {
        const box = pit.getBoundingClientRect();
        sim.pointerMove(event.clientX - box.left, event.clientY - box.top);
      };
      const leave = () => sim.pointerLeave();
      root.addEventListener('pointermove', move);
      root.addEventListener('pointerleave', leave);
      ScrollTrigger.addEventListener('refresh', sim.resize);

      ScrollTrigger.create({
        scroller,
        trigger: root,
        start: 'top 62%',
        onEnter: () => {
          if (dropped) return;
          dropped = true;
          pit.classList.add('is-live');
          if (reduced) sim.settle();
          else sim.drop();
        }
      });

      gsap.fromTo(
        root,
        { clipPath: 'inset(6% 4% 6% 4% round 30px)' },
        { clipPath: 'inset(0% 0% 0% 0% round 24px)', ease: 'none', scrollTrigger: { scroller, trigger: root, start: 'top 95%', end: 'top 45%', scrub: 0.6 } }
      );

      return () => {
        sim.destroy();
        root.removeEventListener('pointermove', move);
        root.removeEventListener('pointerleave', leave);
        ScrollTrigger.removeEventListener('refresh', sim.resize);
      };
    },
    { scope: ref, dependencies: [scroller, reduced] }
  );

  const thumbs = tiles.filter(Boolean).slice(0, 8);

  return (
    <div className="nl-wrap">
      <section className="nl-lime" ref={ref} aria-label="Inspired by people. New roles daily. Apply with clarity.">
        <div className="nl-lime__marquee" aria-hidden="true">
          <div className="nl-lime__track">
            {[0, 1].map((copy) =>
              PHRASES.map((phrase, i) => (
                <span className="nl-lime__item" key={`${copy}-${i}`}>
                  {phrase}
                  <span className="nl-lime__thumbs">
                    {[0, 1].map((n) => {
                      const company = thumbs[(i * 2 + n) % Math.max(1, thumbs.length)];
                      return (
                        <span key={n} style={{ '--a-bg': paletteAt(i * 2 + n + 1).bg, '--a-ink': paletteAt(i * 2 + n + 1).ink }}>
                          <Logo name={company?.name} src={company?.logo} />
                        </span>
                      );
                    })}
                  </span>
                </span>
              ))
            )}
          </div>
        </div>
        <div className="nl-lime__pit" aria-hidden="true">
          {CHIP_ICONS.map((Icon, i) => (
            <span className="nl-chip" key={i}>
              <Icon />
            </span>
          ))}
        </div>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Duo + Footer                                                         */
/* ------------------------------------------------------------------ */

export function Duo({ scroller, tiles, onEnter }) {
  const ref = useRef(null);

  useGSAP(
    () => {
      gsap.utils.toArray('.nl-duo__card', ref.current).forEach((card, i) => {
        gsap.from(card, {
          y: 70,
          opacity: 0,
          duration: 1,
          delay: i * 0.1,
          ease: 'power3.out',
          scrollTrigger: reveal(scroller, ref.current, 'top 80%')
        });
        gsap.fromTo(
          card.querySelector('.nl-duo__art'),
          { yPercent: -8 },
          { yPercent: 8, ease: 'none', scrollTrigger: { scroller, trigger: card, start: 'top bottom', end: 'bottom top', scrub: true } }
        );
      });
    },
    { scope: ref, dependencies: [scroller] }
  );

  const faces = tiles.filter(Boolean).slice(0, 3);

  return (
    <section className="nl-duo nl-wrap" ref={ref}>
      <article className="nl-duo__card nl-duo__card--crimson">
        <div className="nl-duo__art" aria-hidden="true">
          <span className="nl-duo__blob" />
          <div className="nl-duo__faces">
            {faces.map((company, i) => (
              <span key={i} style={{ '--a-bg': paletteAt(i + 4).bg, '--a-ink': paletteAt(i + 4).ink }}>
                <Logo name={company.name} src={company.logo} />
              </span>
            ))}
          </div>
        </div>
        <div className="nl-duo__copy">
          <CircleCheck aria-hidden="true" />
          <h3 aria-label="Meet new teams">
            Meet <br />
            <span>new teams</span>
          </h3>
          <p>Founders and hiring managers post here daily. Find the ones building what you want to build.</p>
          <GoButton tone="light" onClick={() => onEnter()}>
            Open board
          </GoButton>
        </div>
      </article>

      <article className="nl-duo__card nl-duo__card--paper">
        <div className="nl-duo__art" aria-hidden="true">
          <div className="nl-flower">
            {Array.from({ length: 9 }, (_, i) => (
              <i key={i} style={{ '--n': i }} />
            ))}
          </div>
          <span className="nl-duo__ring" />
        </div>
        <div className="nl-duo__copy">
          <Archive aria-hidden="true" />
          <h3 aria-label="Archive of past roles">
            Archive <br />
            of past roles
          </h3>
          <p>Closed and delisted listings stay searchable, so you can see who was hiring, for what, and when.</p>
          <Pill onClick={() => onEnter({ tab: 'deadline_passed' })}>Archive</Pill>
        </div>
      </article>
    </section>
  );
}

export function Footer({ scroller, onEnter }) {
  const ref = useRef(null);

  useGSAP(
    () => {
      gsap.from(ref.current.querySelectorAll('.nl-footer__in > *'), {
        opacity: 0,
        y: 24,
        duration: 0.8,
        ease: 'power3.out',
        stagger: 0.08,
        scrollTrigger: reveal(scroller, ref.current, 'top 92%')
      });
    },
    { scope: ref, dependencies: [scroller] }
  );

  const columns = [
    {
      title: 'Get started',
      links: [
        { label: 'Open the board', action: undefined, dot: true },
        { label: 'Appeared today', action: { tab: 'today' } },
        { label: 'Closing soon', action: { tab: 'deadline_soon' } },
        { label: 'All roles', action: { tab: 'all' } }
      ]
    },
    {
      title: 'Your story',
      links: [
        { label: 'Applied tracker', action: { tab: 'applied' }, dot: true },
        { label: 'Archive', action: { tab: 'deadline_passed' } }
      ]
    }
  ];

  return (
    <footer className="nl-footer nl-wrap" ref={ref}>
      <div className="nl-footer__in">
        <div className="nl-footer__brand">
          <h3 className="nl-h3">Our board, your next role.</h3>
          <p className="nl-small">
            NextRole gathers live openings into one fast table. What you apply to is recorded in your own browser and
            nowhere else.
          </p>
        </div>
        {columns.map((column) => (
          <nav className="nl-footer__col" key={column.title} aria-label={column.title}>
            <p>{column.title}</p>
            {column.links.map((link) => (
              <button type="button" key={link.label} onClick={() => onEnter(link.action)}>
                {link.dot && <i />}
                {link.label}
              </button>
            ))}
          </nav>
        ))}
        <div className="nl-footer__col nl-footer__col--note">
          <p>Privacy</p>
          <span>Google sign-in, no passwords</span>
          <span>No tracking of your progress</span>
          <span>Local-first, cloud synced</span>
          <a href="/privacy.html">Privacy policy</a>
        </div>
        <p className="nl-footer__legal">
          <span>© {new Date().getFullYear()} NextRole. All rights reserved.</span>
          <a href="https://ranehal.cv" target="_blank" rel="noopener" lang="bn" className="nl-footer__sign">
            ভালোবাসা অবিরাম - NEHAL
          </a>
        </p>
      </div>
      <p className="nl-pull" aria-hidden="true">
        <span>Keep scrolling to open the board</span>
        <i />
      </p>
    </footer>
  );
}
