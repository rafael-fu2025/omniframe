// After Effects–grade compositing, camera choreography, and kinetic motion toolkit for OmniFrame.
// 100% deterministic as a function of time `t` and `frame`.

import { clamp, lerp, easeOutCubic, easeInOutCubic, spring } from '../runtime/easing.js';

/**
 * Evaluates a multi-keyframe track: [{ t, v, ease? }, ...]
 */
export function keyframeTrack(t, keys) {
  if (!keys || keys.length === 0) return 0;
  if (t <= keys[0].t) return keys[0].v;
  if (t >= keys[keys.length - 1].t) return keys[keys.length - 1].v;
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (t >= a.t && t <= b.t) {
      const raw = (t - a.t) / Math.max(1e-6, b.t - a.t);
      const easeFn = b.ease || easeInOutCubic;
      return lerp(a.v, b.v, easeFn(raw));
    }
  }
  return keys[keys.length - 1].v;
}

/**
 * Anticipation + overshoot snap curve (Disney principles):
 * pulls back slightly before snapping forward and settling.
 */
export function easeAnticipateSnap(t) {
  const x = clamp(t, 0, 1);
  if (x < 0.18) {
    const p = x / 0.18;
    return -0.12 * Math.sin(p * Math.PI);
  }
  const p = (x - 0.18) / 0.82;
  return 1 + 2.2 * Math.pow(p - 1, 3) + 1.2 * Math.pow(p - 1, 2);
}

/**
 * Deterministic impact impulse (returns 1 -> 0 decaying burst after `hitTime`).
 */
export function impactPulse(t, hitTime, decay = 9.0) {
  if (t < hitTime) return 0;
  return Math.exp(-(t - hitTime) * decay);
}

/**
 * Deterministic camera shake offset at time `t` triggered by impact timestamps.
 */
export function cameraShake(t, hitTimes = [], intensity = 18, decay = 11) {
  let sx = 0;
  let sy = 0;
  let rot = 0;
  for (const hit of hitTimes) {
    const p = impactPulse(t, hit, decay);
    if (p > 0.005) {
      const dt = t - hit;
      sx += Math.sin(dt * 95) * intensity * p;
      sy += Math.cos(dt * 123) * intensity * p;
      rot += Math.sin(dt * 77) * (intensity * 0.08) * p;
    }
  }
  return { x: sx, y: sy, rot };
}

/**
 * Mounts a deterministic per-frame 35mm film grain canvas overlay (zero gradients, tactile cinema feel).
 */
export function mountFilmGrain({ opacity = 0.075, scale = 4 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = `
    position: fixed; inset: 0; width: 100%; height: 100%;
    pointer-events: none; z-index: 9999; opacity: ${opacity};
    mix-blend-mode: overlay;
  `;
  document.body.appendChild(canvas);
  const w = Math.max(120, Math.round(window.innerWidth / scale));
  const h = Math.max(120, Math.round(window.innerHeight / scale));
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);

  return {
    update(frame) {
      // Fast deterministic LCG noise keyed to frame (changes every 2 frames like 12fps film grain)
      let seed = (Math.floor(frame / 2) + 1) * 1664525 + 1013904223;
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        seed = (seed * 1664525 + 1013904223) | 0;
        const v = (seed >>> 24) & 255;
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
        d[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    },
  };
}

/**
 * Injects an SVG Turbulent Displace filter (like After Effects "Turbulent Displace" / hand-drawn line boil).
 */
export function mountLineBoilFilter(id = 'ae-boil', { baseFrequency = 0.018, scale = 3.2 } = {}) {
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.style.position = 'absolute';
  svg.innerHTML = `
    <defs>
      <filter id="${id}">
        <feTurbulence id="${id}-turb" type="fractalNoise" baseFrequency="${baseFrequency}" numOctaves="2" seed="1" result="noise"/>
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="${scale}" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
    </defs>
  `;
  document.body.appendChild(svg);
  const turb = document.getElementById(`${id}-turb`);
  return {
    update(frame, boilFps = 8, fps = 30) {
      const step = Math.floor((frame / fps) * boilFps);
      turb.setAttribute('seed', String((step % 97) + 1));
    },
  };
}

/**
 * Builds per-character 3D kinetic typography spans for After Effects–style split-char motion.
 */
export function buildCharRig(container, text) {
  container.innerHTML = '';
  const chars = [];
  for (const ch of text) {
    const span = document.createElement('span');
    span.style.display = 'inline-block';
    span.style.willChange = 'transform, opacity';
    span.textContent = ch === ' ' ? '\u00A0' : ch;
    container.appendChild(span);
    chars.push(span);
  }
  return {
    chars,
    animateFlipIn(t, { startAt = 0, step = 0.025, stiffness = 240, damping = 16 } = {}) {
      chars.forEach((el, i) => {
        const lt = t - (startAt + i * step);
        const s = spring(lt, { stiffness, damping });
        const op = clamp(lt * 10, 0, 1);
        const rx = (1 - s) * -85;
        const ty = (1 - s) * 60;
        const sy = 0.65 + 0.35 * s;
        el.style.opacity = String(op);
        el.style.transform = `perspective(700px) translate3d(0, ${ty.toFixed(1)}px, 0) rotateX(${rx.toFixed(1)}deg) scaleY(${sy.toFixed(3)})`;
      });
    },
  };
}

/**
 * Pre-simulates a deterministic 2nd-order critically damped spring camera at 120 Hz.
 * Eliminates stepping/jitter on 60fps macro pans and line transitions while exposing
 * instantaneous horizontal velocity (`vx`) for organic gimbal banking.
 *
 * @param {(time: number) => { x: number, y: number }} targetFn Continuous target position as a function of time
 * @param {object} [opts]
 * @param {number} [opts.duration=30] Total timeline duration in seconds
 * @param {number} [opts.omegaX=6.2] Horizontal spring frequency (higher = snappier tracking)
 * @param {number} [opts.omegaY=5.4] Vertical spring frequency
 * @param {number} [opts.simHz=120] Internal simulation sample rate
 */
export function createSpringCamera(targetFn, {
  duration = 30,
  omegaX = 6.2,
  omegaY = 5.4,
  simHz = 120,
} = {}) {
  const dt = 1 / simHz;
  const steps = Math.max(4, Math.ceil((duration + 1) * simHz));
  const trackX = new Float32Array(steps);
  const trackY = new Float32Array(steps);
  const trackVx = new Float32Array(steps);

  const init = targetFn(0);
  let x = init.x;
  let y = init.y;
  let vx = 0;
  let vy = 0;

  for (let i = 0; i < steps; i++) {
    const tgt = targetFn(i * dt);
    const ax = (tgt.x - x) * (omegaX * omegaX) - 2 * omegaX * vx;
    const ay = (tgt.y - y) * (omegaY * omegaY) - 2 * omegaY * vy;
    vx += ax * dt;
    vy += ay * dt;
    x += vx * dt;
    y += vy * dt;
    trackX[i] = x;
    trackY[i] = y;
    trackVx[i] = vx;
  }

  return {
    sample(t) {
      const idx = clamp(t * simHz, 0, steps - 2);
      const i0 = Math.floor(idx);
      const f = idx - i0;
      return {
        x: lerp(trackX[i0], trackX[i0 + 1], f),
        y: lerp(trackY[i0], trackY[i0 + 1], f),
        vx: lerp(trackVx[i0], trackVx[i0 + 1], f),
      };
    },
  };
}
