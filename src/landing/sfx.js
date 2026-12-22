// Synthesised interface sounds. Nothing is downloaded: every sound is a few
// oscillators or a burst of filtered noise, built on demand.
//
// Browsers refuse to start audio before the visitor interacts with the page,
// so the AudioContext is only created inside unlock(), which the landing page
// calls from its first pointerdown / keydown.

const STORAGE_KEY = 'nextrole_sound';

let ctx = null;
let master = null;
let noiseBuffer = null;
let enabled = true;
try {
  enabled = localStorage.getItem(STORAGE_KEY) !== 'off';
} catch {
  /* storage unavailable: keep the default */
}

const listeners = new Set();
const lastPlayed = {};

// Minimum gap between two plays of the same sound, in ms. Hover and collision
// sounds fire in bursts; without this they smear into a buzz.
const MIN_GAP = { tick: 55, tock: 80, pop: 70, whoosh: 450, deal: 600 };

function ensureContext() {
  if (ctx) return ctx;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  ctx = new AudioCtx();
  master = ctx.createGain();
  master.gain.value = 0.55;
  master.connect(ctx.destination);

  const length = ctx.sampleRate;
  noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return ctx;
}

function tone({ type = 'sine', from, to = from, dur = 0.08, gain = 0.2, delay = 0, attack = 0.004 }) {
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.03);
}

function noise({ dur = 0.25, gain = 0.1, from = 400, to = 2400, q = 0.8, delay = 0 }) {
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, t);
  filter.frequency.exponentialRampToValueAtTime(to, t + dur);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + dur * 0.35);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(amp).connect(master);
  src.start(t, Math.random() * 0.5, dur + 0.05);
}

const VOICES = {
  // hover: a dry, very quiet tick
  tick: () => tone({ type: 'triangle', from: 2100, to: 1500, dur: 0.035, gain: 0.045 }),
  // press: a soft low thud with a little air on top
  tap: () => {
    tone({ from: 240, to: 120, dur: 0.09, gain: 0.2 });
    noise({ dur: 0.03, gain: 0.035, from: 3000, to: 1500 });
  },
  // tags and chips appearing
  pop: () => tone({ from: 520, to: 880, dur: 0.07, gain: 0.09 }),
  // a scene sliding in
  whoosh: () => noise({ dur: 0.42, gain: 0.06, from: 260, to: 2200, q: 0.7 }),
  // the deck fanning out: five quick paper flicks
  deal: () => {
    for (let i = 0; i < 5; i++) {
      noise({ dur: 0.05, gain: 0.045, from: 2600, to: 900, q: 1.2, delay: i * 0.055 });
    }
  },
  // chips landing on each other
  tock: () => tone({ from: 190, to: 140, dur: 0.05, gain: 0.07 }),
  // arriving: a rising three-note chord
  chime: () => {
    [523.25, 783.99, 1046.5].forEach((freq, i) => {
      tone({ from: freq, dur: 0.9, gain: 0.06, delay: i * 0.07, attack: 0.012 });
    });
  }
};

/** Start (or resume) audio. Must be called from a user gesture. */
export function unlock() {
  if (!enabled) return;
  const c = ensureContext();
  if (c && c.state === 'suspended') c.resume();
}

export function play(name) {
  if (!enabled || !ctx || ctx.state !== 'running') return;
  const now = performance.now();
  if (now - (lastPlayed[name] || 0) < (MIN_GAP[name] || 0)) return;
  lastPlayed[name] = now;
  VOICES[name]?.();
}

export function isSoundOn() {
  return enabled;
}

export function setSoundOn(next) {
  enabled = Boolean(next);
  try {
    localStorage.setItem(STORAGE_KEY, enabled ? 'on' : 'off');
  } catch {
    /* ignore */
  }
  if (enabled) {
    unlock();
    // The context may still be resuming; give it a beat before confirming.
    setTimeout(() => play('chime'), 60);
  }
  listeners.forEach((fn) => fn());
}

export function subscribeSound(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
