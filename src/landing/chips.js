// A tiny circle-physics simulation for the falling icon chips.
//
// Each chip is a circle with a position and a velocity. Every frame applies
// gravity, moves the circles, then pushes apart any that overlap each other
// or the walls. That is all a rigid-body engine does for circles, and at a
// dozen bodies it does not need a library.

const GRAVITY = 2600; // px / s²
const BOUNCE = 0.32; // how much speed survives a collision
const FLOOR_GRIP = 0.86; // sideways speed kept per step while resting
const SLEEP_SPEED = 7; // px / s below which a chip counts as still

export function createChipSim(container, elements, { onHit } = {}) {
  let width = 0;
  let height = 0;
  let frame = 0;
  let last = 0;
  let stillFrames = 0;
  const pointer = { x: -9999, y: -9999, active: false };

  const bodies = elements.map((el) => ({
    el,
    r: 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    angle: 0
  }));

  function measure() {
    width = container.clientWidth;
    height = container.clientHeight;
    bodies.forEach((b) => {
      b.r = b.el.offsetWidth / 2;
    });
  }

  function paint() {
    bodies.forEach((b) => {
      b.el.style.transform = `translate3d(${b.x - b.r}px, ${b.y - b.r}px, 0) rotate(${b.angle}rad)`;
    });
  }

  function step(dt) {
    let loudest = 0;

    bodies.forEach((b) => {
      b.vy += GRAVITY * dt;

      if (pointer.active) {
        const dx = b.x - pointer.x;
        const dy = b.y - pointer.y;
        const dist = Math.hypot(dx, dy) || 1;
        const reach = b.r + 70;
        if (dist < reach) {
          const push = (1 - dist / reach) * 5200 * dt;
          b.vx += (dx / dist) * push;
          b.vy += (dy / dist) * push;
        }
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += (b.vx / Math.max(b.r, 1)) * dt;

      if (b.x < b.r) {
        b.x = b.r;
        b.vx = Math.abs(b.vx) * BOUNCE;
      } else if (b.x > width - b.r) {
        b.x = width - b.r;
        b.vx = -Math.abs(b.vx) * BOUNCE;
      }
      if (b.y > height - b.r) {
        if (b.vy > 260) loudest = Math.max(loudest, b.vy);
        b.y = height - b.r;
        b.vy = -Math.abs(b.vy) * BOUNCE;
        b.vx *= FLOOR_GRIP;
        if (Math.abs(b.vy) < 40) b.vy = 0;
      }
    });

    // Resolve overlaps. A few passes let a pile settle instead of jittering.
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) {
          const a = bodies[i];
          const b = bodies[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 0.001;
          const overlap = a.r + b.r - dist;
          if (overlap <= 0) continue;

          const nx = dx / dist;
          const ny = dy / dist;
          a.x -= nx * overlap * 0.5;
          a.y -= ny * overlap * 0.5;
          b.x += nx * overlap * 0.5;
          b.y += ny * overlap * 0.5;

          const closing = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (closing < 0) {
            const impulse = (-(1 + BOUNCE) * closing) / 2;
            a.vx -= impulse * nx;
            a.vy -= impulse * ny;
            b.vx += impulse * nx;
            b.vy += impulse * ny;
            if (-closing > 320) loudest = Math.max(loudest, -closing);
          }
        }
      }
    }

    if (loudest && onHit) onHit(loudest);
  }

  function isStill() {
    return bodies.every((b) => Math.hypot(b.vx, b.vy) < SLEEP_SPEED && b.y > 0);
  }

  function loop(now) {
    const elapsed = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    // Two half-steps per frame: fast chips otherwise tunnel through each other.
    step(elapsed / 2);
    step(elapsed / 2);
    paint();

    stillFrames = isStill() && !pointer.active ? stillFrames + 1 : 0;
    if (stillFrames > 40) {
      frame = 0; // asleep: stop burning frames until something wakes it
      return;
    }
    frame = requestAnimationFrame(loop);
  }

  function wake() {
    stillFrames = 0;
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(loop);
  }

  function scatterAbove() {
    measure();
    bodies.forEach((b, i) => {
      b.x = b.r + Math.random() * Math.max(1, width * 0.6 - b.r * 2);
      b.y = -b.r - i * b.r * 1.6 - Math.random() * 60;
      b.vx = (Math.random() - 0.3) * 260;
      b.vy = Math.random() * 120;
      b.angle = Math.random() * Math.PI;
    });
  }

  return {
    /** Let the chips fall in from above the container. */
    drop() {
      scatterAbove();
      paint();
      wake();
    },
    /** Skip the fall: run the simulation to rest and show the result. */
    settle() {
      scatterAbove();
      for (let i = 0; i < 900 && !(i > 120 && isStill()); i++) step(1 / 120);
      bodies.forEach((b) => {
        b.vx = 0;
        b.vy = 0;
      });
      paint();
    },
    pointerMove(x, y) {
      pointer.x = x;
      pointer.y = y;
      pointer.active = true;
      wake();
    },
    pointerLeave() {
      pointer.active = false;
    },
    resize() {
      measure();
      wake();
    },
    destroy() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    }
  };
}
