// Shared whiteboard trivia UI helpers (paper grid, header badge, highlighter captions, stamps)
export function drawPaperBg(ctx, width, height, s) {
  ctx.fillStyle = '#FAF8F2';
  ctx.fillRect(0, 0, width, height);

  // Subtle architectural notebook dot grid
  ctx.fillStyle = 'rgba(20, 24, 31, 0.08)';
  const step = Math.round(34 * s);
  for (let y = step; y < height; y += step) {
    for (let x = step; x < width; x += step) {
      ctx.fillRect(x, y, 2.2 * s, 2.2 * s);
    }
  }
}

export function drawTriviaHeader(ctx, width, s, globalProgress) {
  const padX = 40 * s;
  const topY = 58 * s;

  // Hard shadow pill badge
  const bw = 276 * s;
  const bh = 48 * s;
  const bx = (width - bw) / 2;

  ctx.save();
  ctx.fillStyle = '#14181F';
  roundRect(ctx, bx + 5 * s, topY + 5 * s, bw, bh, 12 * s);
  ctx.fill();

  ctx.fillStyle = '#FFE047';
  ctx.strokeStyle = '#14181F';
  ctx.lineWidth = 3.5 * s;
  roundRect(ctx, bx, topY, bw, bh, 12 * s);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#14181F';
  ctx.font = `900 ${Math.round(22 * s)}px "Inter", "Helvetica Neue", "DejaVu Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PSYCHOLOGY FACT', width / 2, topY + bh / 2 + 1 * s);

  // Clean progress bar below header
  const barY = topY + bh + 18 * s;
  const barW = width - padX * 2;
  const barH = 7 * s;
  ctx.fillStyle = 'rgba(20, 24, 31, 0.12)';
  roundRect(ctx, padX, barY, barW, barH, 4 * s);
  ctx.fill();

  ctx.fillStyle = '#E53935';
  roundRect(ctx, padX, barY, Math.max(8 * s, barW * Math.min(1, Math.max(0, globalProgress))), barH, 4 * s);
  ctx.fill();
  ctx.restore();
}

export function drawCard(ctx, x, y, w, h, s, { fill = '#FFFFFF', border = '#14181F', radius = 16, shadow = 7 } = {}) {
  ctx.save();
  ctx.fillStyle = '#14181F';
  roundRect(ctx, x + shadow * s, y + shadow * s, w, h, radius * s);
  ctx.fill();

  ctx.fillStyle = fill;
  ctx.strokeStyle = border;
  ctx.lineWidth = 4 * s;
  roundRect(ctx, x, y, w, h, radius * s);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawRedX(ctx, cx, cy, size, s, progress = 1) {
  if (progress <= 0) return;
  ctx.save();
  ctx.strokeStyle = '#E53935';
  ctx.lineWidth = 10 * s;
  ctx.lineCap = 'round';
  const r = size / 2;

  const p1 = Math.min(1, progress * 2);
  ctx.beginPath();
  ctx.moveTo(cx - r, cy - r);
  ctx.lineTo(cx - r + size * p1, cy - r + size * p1);
  ctx.stroke();

  if (progress > 0.5) {
    const p2 = Math.min(1, (progress - 0.5) * 2);
    ctx.beginPath();
    ctx.moveTo(cx + r, cy - r);
    ctx.lineTo(cx + r - size * p2, cy - r + size * p2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawGreenCheck(ctx, cx, cy, size, s, progress = 1) {
  if (progress <= 0) return;
  ctx.save();
  ctx.strokeStyle = '#1B9E5A';
  ctx.lineWidth = 10 * s;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const x0 = cx - size * 0.45, y0 = cy + size * 0.02;
  const x1 = cx - size * 0.12, y1 = cy + size * 0.38;
  const x2 = cx + size * 0.48, y2 = cy - size * 0.36;

  ctx.beginPath();
  ctx.moveTo(x0, y0);
  if (progress < 0.4) {
    const k = progress / 0.4;
    ctx.lineTo(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k);
  } else {
    const k = Math.min(1, (progress - 0.4) / 0.6);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x1 + (x2 - x1) * k, y1 + (y2 - y1) * k);
  }
  ctx.stroke();
  ctx.restore();
}

export function drawBrainIcon(ctx, cx, cy, r, s, color = '#1D6CE0') {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = color;
  ctx.lineWidth = 4.5 * s;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Left hemisphere
  ctx.beginPath();
  ctx.arc(-r * 0.32, -r * 0.15, r * 0.48, Math.PI * 0.5, Math.PI * 1.65);
  ctx.arc(-r * 0.25, r * 0.25, r * 0.38, Math.PI * 0.2, Math.PI * 1.1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Right hemisphere
  ctx.beginPath();
  ctx.arc(r * 0.32, -r * 0.15, r * 0.48, -Math.PI * 0.65, Math.PI * 0.5);
  ctx.arc(r * 0.25, r * 0.25, r * 0.38, -Math.PI * 0.1, Math.PI * 0.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Squiggles
  ctx.beginPath();
  ctx.arc(-r * 0.34, -r * 0.12, r * 0.18, 0.4, 2.7);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(r * 0.34, -r * 0.12, r * 0.18, 0.4, 2.7);
  ctx.stroke();
  ctx.restore();
}

export function drawHeart(ctx, x, y, size, color = '#E53935', stroke = '#14181F', s = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 3.5 * s;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.38);
  ctx.bezierCurveTo(-size, -size * 0.32, -size * 0.58, -size * 1.15, 0, -size * 0.42);
  ctx.bezierCurveTo(size * 0.58, -size * 1.15, size, -size * 0.32, 0, size * 0.38);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// Verbatim Shorts caption box with highlighter emphasis
export function drawVerbatimCaption(ctx, width, height, s, lines, highlightWord = '', pop = 1) {
  if (!lines || !lines.length) return;
  ctx.save();
  const baseY = height * 0.82;
  const scale = 0.92 + 0.08 * pop;
  ctx.translate(width / 2, baseY);
  ctx.scale(scale, scale);

  ctx.font = `900 ${Math.round(38 * s)}px "Inter", "Helvetica Neue", "DejaVu Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const lineH = 52 * s;
  const startY = -((lines.length - 1) * lineH) / 2;

  lines.forEach((line, i) => {
    const ly = startY + i * lineH;
    const isHL = highlightWord && line.toLowerCase().includes(highlightWord.toLowerCase());
    const tw = ctx.measureText(line).width;

    // Highlighter bar behind emphasized line, crisp white pill behind regular lines
    if (isHL) {
      ctx.fillStyle = '#FFE047';
      roundRect(ctx, -tw / 2 - 14 * s, ly - 24 * s, tw + 28 * s, 46 * s, 8 * s);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(250, 248, 242, 0.92)';
      roundRect(ctx, -tw / 2 - 10 * s, ly - 22 * s, tw + 20 * s, 42 * s, 6 * s);
      ctx.fill();
    }

    ctx.fillStyle = '#14181F';
    ctx.fillText(line, 0, ly);
  });

  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
