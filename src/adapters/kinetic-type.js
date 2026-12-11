// Kinetic typography adapter: staggered word reveals, spring pop-ins, and safe zones.

import { spring, clamp } from '../runtime/easing.js';

export function buildKineticLines(container, lines, { highlightWords = [] } = {}) {
  const hiSet = new Set(highlightWords.map((w) => w.toLowerCase()));
  const wordEls = [];
  container.innerHTML = '';

  lines.forEach((lineText) => {
    const lineEl = document.createElement('div');
    lineEl.className = 'of-line';
    lineText.split(/\s+/).forEach((word) => {
      const span = document.createElement('span');
      span.className = 'of-word';
      if (hiSet.has(word.replace(/[^a-z0-9]/gi, '').toLowerCase())) {
        span.classList.add('of-highlight');
      }
      span.textContent = word;
      lineEl.appendChild(span);
      wordEls.push(span);
    });
    container.appendChild(lineEl);
  });

  return {
    update(t, { startAt = 0.15, staggerStep = 0.11 } = {}) {
      wordEls.forEach((el, i) => {
        const localT = t - (startAt + i * staggerStep);
        const s = spring(localT, { stiffness: 210, damping: 17 });
        const opacity = clamp(localT * 6, 0, 1);
        const y = (1 - s) * 64;
        const scale = 0.85 + 0.15 * s;
        el.style.opacity = String(opacity);
        el.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
      });
    },
  };
}
