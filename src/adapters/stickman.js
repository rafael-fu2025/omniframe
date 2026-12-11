// Procedural 2D articulated stickman rig for Canvas 2D scenes.
// Completely deterministic as a function of time `t`.

import { lerp } from '../runtime/easing.js';

export function computePose(action, t) {
  const cyc = t * Math.PI * 2;
  switch (action) {
    case 'walk': {
      const s = Math.sin(cyc * 2.2);
      const c = Math.cos(cyc * 2.2);
      return {
        bodyY: Math.abs(c) * -10,
        torsoLean: 0.12,
        headTilt: s * 0.06,
        lShoulder: s * 0.65,
        lElbow: 0.4 + Math.max(0, -s) * 0.5,
        rShoulder: -s * 0.65,
        rElbow: 0.4 + Math.max(0, s) * 0.5,
        lHip: -s * 0.55,
        lKnee: Math.max(0, c) * 0.65,
        rHip: s * 0.55,
        rKnee: Math.max(0, -c) * 0.65,
      };
    }
    case 'wave': {
      const w = Math.sin(cyc * 3.5);
      return {
        bodyY: Math.sin(cyc) * 4,
        torsoLean: -0.05,
        headTilt: 0.08 + w * 0.05,
        lShoulder: 0.35,
        lElbow: 0.45,
        rShoulder: -2.45 + w * 0.12,
        rElbow: -0.7 + w * 0.45,
        lHip: -0.14,
        lKnee: 0.06,
        rHip: 0.16,
        rKnee: 0.08,
      };
    }
    case 'point': {
      const p = Math.sin(cyc * 1.5);
      return {
        bodyY: p * 3,
        torsoLean: 0.08,
        headTilt: -0.04,
        lShoulder: 0.4,
        lElbow: 0.5,
        rShoulder: -1.45 + p * 0.05,
        rElbow: -0.15,
        lHip: -0.18,
        lKnee: 0.05,
        rHip: 0.22,
        rKnee: 0.08,
      };
    }
    case 'celebrate': {
      const jump = Math.max(0, Math.sin(cyc * 2));
      const sway = Math.sin(cyc * 4);
      return {
        bodyY: -jump * 55,
        torsoLean: sway * 0.08,
        headTilt: sway * 0.1,
        lShoulder: 2.55 + sway * 0.2,
        lElbow: 0.35,
        rShoulder: -2.55 + sway * 0.2,
        rElbow: -0.35,
        lHip: -0.25 - jump * 0.3,
        lKnee: jump * 0.5,
        rHip: 0.25 + jump * 0.3,
        rKnee: jump * 0.5,
      };
    }
    case 'idle':
    default: {
      const b = Math.sin(cyc * 1.2);
      return {
        bodyY: b * 4,
        torsoLean: 0,
        headTilt: b * 0.04,
        lShoulder: 0.32 + b * 0.04,
        lElbow: 0.3,
        rShoulder: -0.32 - b * 0.04,
        rElbow: -0.3,
        lHip: -0.14,
        lKnee: 0.05,
        rHip: 0.14,
        rKnee: 0.05,
      };
    }
  }
}

export function blendPoses(a, b, alpha) {
  const out = {};
  for (const k of Object.keys(a)) {
    out[k] = lerp(a[k], b[k], alpha);
  }
  return out;
}

export function drawStickman(ctx, {
  x,
  y,
  scale = 1,
  pose,
  color = '#111827',
  accent = '#38bdf8',
  lineWidth = 10,
  expression = 'happy',
  facing = 1,
  speech = '',
}) {
  ctx.save();
  ctx.translate(x, y);

  // Soft ground shadow
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.beginPath();
  ctx.ellipse(0, 12 * scale, 58 * scale, 12 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.scale(scale * facing, scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;

  const hipX = 0;
  const hipY = -125 + (pose.bodyY || 0);
  const torsoLen = 92;
  const neckX = hipX + Math.sin(pose.torsoLean || 0) * torsoLen;
  const neckY = hipY - Math.cos(pose.torsoLean || 0) * torsoLen;

  const upperLeg = 64;
  const lowerLeg = 62;
  const upperArm = 54;
  const lowerArm = 50;
  const headR = 36;

  const limb = (sx, sy, a1, l1, a2, l2) => {
    const mx = sx + Math.sin(a1) * l1;
    const my = sy + Math.cos(a1) * l1;
    const ex = mx + Math.sin(a1 + a2) * l2;
    const ey = my + Math.cos(a1 + a2) * l2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(mx, my);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    return { mx, my, ex, ey };
  };

  // Legs
  limb(hipX, hipY, pose.lHip, upperLeg, pose.lKnee, lowerLeg);
  limb(hipX, hipY, pose.rHip, upperLeg, pose.rKnee, lowerLeg);

  // Torso
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(neckX, neckY);
  ctx.stroke();

  // Arms
  limb(neckX, neckY + 12, pose.lShoulder, upperArm, pose.lElbow, lowerArm);
  limb(neckX, neckY + 12, pose.rShoulder, upperArm, pose.rElbow, lowerArm);

  // Head
  const headX = neckX + Math.sin(pose.headTilt || 0) * (headR + 6);
  const headY = neckY - Math.cos(pose.headTilt || 0) * (headR + 6);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(headX, headY, headR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Subtle headband / accent for personality
  ctx.strokeStyle = accent;
  ctx.lineWidth = lineWidth * 0.7;
  ctx.beginPath();
  ctx.arc(headX, headY, headR - 2, -Math.PI * 0.82, -Math.PI * 0.18);
  ctx.stroke();

  // Face
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(headX + 8, headY - 4, 4, 0, Math.PI * 2);
  ctx.arc(headX + 21, headY - 4, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  if (expression === 'surprised') {
    ctx.arc(headX + 14, headY + 11, 6, 0, Math.PI * 2);
  } else if (expression === 'focused') {
    ctx.moveTo(headX + 7, headY + 11);
    ctx.lineTo(headX + 21, headY + 9);
  } else {
    ctx.arc(headX + 14, headY + 7, 10, 0.15 * Math.PI, 0.85 * Math.PI);
  }
  ctx.stroke();

  ctx.restore();

  // Optional speech bubble (drawn unflipped so text stays readable)
  if (speech) {
    ctx.save();
    ctx.font = `700 ${Math.round(28 * scale)}px "Inter", system-ui, sans-serif`;
    const padX = 24 * scale;
    const padY = 16 * scale;
    const textW = ctx.measureText(speech).width;
    const boxW = textW + padX * 2;
    const boxH = 38 * scale + padY * 2;
    const bx = x - boxW / 2;
    const by = y - 375 * scale + (pose.bodyY || 0) * scale;

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = color;
    ctx.lineWidth = 5 * scale;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 18 * scale);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(speech, x, by + boxH / 2 + 2 * scale);
    ctx.restore();
  }
}
