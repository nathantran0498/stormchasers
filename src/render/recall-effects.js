import { keepArtworkUpright } from './projection.js';

const TAU = Math.PI * 2;

// Called in upright sprite space, behind the champion and below overhead bars.
export function drawRecallAura(ctx, champ, now, height) {
  const elapsed = Math.max(0, 8 - (champ.recallEnd - now));
  const charge = Math.min(1, elapsed / 8);
  ctx.save();
  ctx.translate(champ.x, champ.y);
  ctx.scale(height * .45, height * .56);
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha *= (.7 + charge * .28) * (.94 + .06 * Math.sin(elapsed * 3));
  const glow = ctx.createRadialGradient(0, -1, .07, 0, -1, 1);
  glow.addColorStop(0, '#b4f6ff');
  glow.addColorStop(.4, '#399df1df');
  glow.addColorStop(.72, '#176ee295');
  glow.addColorStop(1, '#1248a000');
  ctx.fillStyle = glow;
  ctx.fillRect(-1, -2, 2, 2);
  for (let i = 0; i < 12; i++) {
    const rise = (elapsed * .32 + i / 12) % 1;
    const angle = i * 2.4 + elapsed * .7;
    const x = Math.cos(angle) * (.78 - .22 * rise);
    const y = -.08 - 1.82 * rise;
    ctx.fillStyle = 'rgba(179,243,255,' + Math.sin(Math.PI * rise) + ')';
    ctx.beginPath();
    ctx.ellipse(x, y, .023, .048, 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

export function drawRecallCircle(ctx, champ, now) {
  const progress = Math.max(0, Math.min(1, 1 - (champ.recallEnd - now) / 8));
  const radius = champ.radius + 24;
  const start = -Math.PI / 2;
  ctx.save();
  ctx.translate(champ.x, champ.y);
  const color = champ.team === 'blue' ? '#83ddff' : '#ff98a9';
  const halo = ctx.createRadialGradient(0, 0, radius * .48, 0, 0, radius + 7);
  halo.addColorStop(0, 'transparent'); halo.addColorStop(.73, color + '58'); halo.addColorStop(1, 'transparent');
  ctx.fillStyle = halo;
  ctx.fillRect(-radius-7, -radius-7, 2*radius+14, 2*radius+14);
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#152939';
  ctx.beginPath(); ctx.arc(0, 0, radius, 0, TAU); ctx.stroke();
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.beginPath(); ctx.arc(0, 0, radius, start, start + TAU * progress); ctx.stroke();
  // Eight waymarks illuminate successively, one per completed second.
  for (let i = 1; i <= 8; i++) {
    const a = start + TAU * i / 8;
    ctx.save(); ctx.rotate(a); ctx.translate(radius, 0); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = i <= progress * 8 ? '#fff2c9' : '#66818f';
    ctx.fillRect(-2.5, -2.5, 5, 5); ctx.restore();
  }
  ctx.rotate(TAU * progress);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = color;
  for (let i = 0; i < 3; i++) {
    const a = i * TAU / 3;
    ctx.beginPath(); ctx.arc(0, 0, radius - 6, a, a + 1.42); ctx.stroke();
  }
  ctx.restore();
}

export function drawRecallTransit(ctx, effect, t) {
  const arrived = effect.type === 'recallArrival';
  const color = effect.team === 'blue' ? '#8ae3ff' : '#ff9aab';
  const r = arrived ? 14 + 40 * t : 47 * (1 - t) + 4;
  ctx.save();
  ctx.translate(effect.x, effect.y);
  ctx.strokeStyle = color; ctx.lineWidth = 4 - 2*t;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
  ctx.restore();
  ctx.save();
  keepArtworkUpright(ctx, effect.x, effect.y);
  ctx.translate(effect.x, effect.y);
  const width = 5 + 24 * (1-t);
  const light = ctx.createLinearGradient(-width, 0, width, 0);
  light.addColorStop(0,'transparent'); light.addColorStop(.5,color+'a6'); light.addColorStop(1,'transparent');
  ctx.fillStyle = light;
  ctx.beginPath(); ctx.moveTo(-width,0); ctx.lineTo(-2,-135); ctx.lineTo(2,-135); ctx.lineTo(width,0); ctx.fill();
  ctx.fillStyle = '#fff5d3';
  for (let i = 0; i < 12; i++) {
    const h = (i / 12 + (arrived ? 1-t : t)) % 1;
    const x = Math.cos(i * 2.4 + t * 3) * (6 + (1-h) * 18);
    ctx.fillRect(x,-h*112,2,4);
  }
  ctx.restore();
}
