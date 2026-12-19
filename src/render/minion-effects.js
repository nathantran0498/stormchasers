import { MINION_DRAW_HEIGHT } from '../../assets/sprites/unit-sizes.js';

const TAU = Math.PI * 2;

// Frame 6 of the caster attack. Crystal centre (277,153), feet (160,250)
// in the 320px atlas cell, with a 160px standing silhouette.
export function staffTip(angle) {
  const scale = MINION_DRAW_HEIGHT / 160;
  return { x: 117 * scale * (Math.cos(angle) < 0 ? -1 : 1), y: -97 * scale };
}

// Front rim on frame 5 of the siege attack, including its recoil pose.
export function siegeMuzzle(angle) {
  return { x: 30 * (Math.cos(angle) < 0 ? -1 : 1), y: -55 };
}

function tint(team) {
  return team === 'red' ? '253,108,129' : '100,203,255';
}

function glow(ctx, radius, rgb) {
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  gradient.addColorStop(0, '#fff9ee');
  gradient.addColorStop(.18, 'rgba(' + rgb + ',.95)');
  gradient.addColorStop(.52, 'rgba(' + rgb + ',.43)');
  gradient.addColorStop(1, 'rgba(' + rgb + ',0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
}

export function staffFlash(ctx, team, progress) {
  ctx.globalAlpha *= 1 - progress;
  glow(ctx, 12 * (1 - progress) + 2, tint(team));
}

export function arcaneBolt(ctx, team, traveled, time) {
  const rgb = tint(team);
  const length = Math.min(traveled, 36);
  const tail = ctx.createLinearGradient(-Math.max(1, length), 0, 1, 0);
  tail.addColorStop(0, 'rgba(' + rgb + ',0)');
  tail.addColorStop(.76, 'rgba(' + rgb + ',.85)');
  tail.addColorStop(1, '#f9fcff');
  ctx.strokeStyle = tail;
  ctx.lineCap = 'round';
  for (const sign of [-1, 1]) {
    const bend = sign * (3 + Math.sin(time * 28) * 1.8);
    ctx.lineWidth = sign === 1 ? 2.5 : 1.4;
    ctx.beginPath(); ctx.moveTo(-length, 0);
    ctx.bezierCurveTo(-length * .65, bend * 2, -length * .25, -bend, 0, 0);
    ctx.stroke();
  }
  ctx.scale(1.25, .78);
  glow(ctx, 8, rgb);
}

export function arcaneBurst(ctx, team, progress, radius, reduced = false) {
  const rgb = tint(team);
  const spread = 1 - (1 - progress) ** 3;
  ctx.globalAlpha *= 1 - progress;
  glow(ctx, radius * (.75 - .45 * progress), rgb);
  ctx.strokeStyle = 'rgba(' + rgb + ',.65)';
  ctx.lineWidth = 1.6 * (1 - progress) + .3;
  ctx.beginPath(); ctx.ellipse(0, 0, radius * (.1 + .65 * spread), radius * (.07 + .42 * spread), -.24, 0, TAU); ctx.stroke();
  for (let i = 0; i < 9; i += reduced ? 2 : 1) {
    const angle = i * TAU / 9 + .24 * Math.sin(i * 3);
    const distance = radius * (.12 + spread * (.53 + .18 * Math.cos(i * 2)));
    ctx.save(); ctx.rotate(angle); ctx.translate(distance, 0);
    ctx.fillStyle = i % 3 ? 'rgb(' + rgb + ')' : '#fff7da';
    const size = (1 - progress) * (3 + i % 3);
    ctx.beginPath(); ctx.moveTo(size, 0); ctx.lineTo(0, size * .35);
    ctx.lineTo(-size * 1.5, 0); ctx.lineTo(0, -size * .35); ctx.fill(); ctx.restore();
  }
}

export function swordTrail(ctx, angle, progress, range) {
  ctx.scale(Math.cos(angle) < 0 ? -1 : 1, 1);
  ctx.translate(MINION_DRAW_HEIGHT * .1, -MINION_DRAW_HEIGHT * .52);
  const length = Math.min(range, MINION_DRAW_HEIGHT * .82);
  const end = -.06 + progress * .62, start = end - .99 * (1 - progress);
  ctx.globalAlpha *= (1 - progress) ** 1.3;
  const sheen = ctx.createLinearGradient(length * .45, -length, length, 0);
  sheen.addColorStop(0, 'rgba(142,192,224,0)');
  sheen.addColorStop(.65, 'rgba(196,226,238,.4)');
  sheen.addColorStop(1, '#fff8de');
  ctx.fillStyle = sheen;
  ctx.beginPath(); ctx.arc(0, 0, length, start, end);
  ctx.quadraticCurveTo(length * .86, length * Math.sin(end) - 3,
    length * Math.cos(start), length * Math.sin(start)); ctx.fill();
}
