// Editorial word-synced caption overlay adapter (flat ink, zero AI-slop gradients).

export function createCaptionBar(container, words, { theme = 'light' } = {}) {
  const bar = document.createElement('div');
  bar.className = `of-caption-bar of-caption-${theme}`;
  container.appendChild(bar);

  return {
    update(t) {
      // Find active word window (group of up to 4 words around current timestamp)
      const activeIdx = words.findIndex((w) => t >= w.start && t <= w.end);
      if (activeIdx === -1) {
        bar.style.opacity = '0';
        return;
      }
      const groupIndex = Math.floor(activeIdx / 4);
      const slice = words.slice(groupIndex * 4, groupIndex * 4 + 4);
      bar.style.opacity = '1';
      bar.innerHTML = slice
        .map((w, i) => {
          const isCurrent = groupIndex * 4 + i === activeIdx;
          return `<span class="of-cap-word ${isCurrent ? 'is-active' : ''}">${w.word}</span>`;
        })
        .join(' ');
    },
  };
}
