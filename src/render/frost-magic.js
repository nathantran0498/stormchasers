import { FROST_ART } from '../../assets/sprites/visual-assets.js';
// Open palm on the shared basic/E contact drawing, relative to the planted foot.
export function frostSocket(height, side) {
  return { x: side * height * 52 / 192, y: -height * 154 / 192 };
}

export function drawIceFacet(ctx, x, y, length, width, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const blade = ctx.createLinearGradient(-length, 0, 0, 0);
  blade.addColorStop(0, 'rgba(89,113,220,.24)');
  blade.addColorStop(.67, '#74c7fa');
  blade.addColorStop(1, '#efffff');
  ctx.fillStyle = blade;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-length * .68, -width);
  ctx.lineTo(-length, 0);
  ctx.lineTo(-length * .73, width);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(236,251,255,.85)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-length * .68, -width);
  ctx.lineTo(-length * .82, -.2);
  ctx.fill();
  ctx.restore();
}

// Six primary veins branch as the pillar spreads frost across the ground.
export function drawRime(ctx, zone) {
  const growth = Math.min(1, zone.elapsed / .48);
  ctx.save();
  ctx.translate(zone.x, zone.y);
  ctx.globalAlpha *= growth * Math.min(1, Math.max(0, zone.duration - zone.elapsed) / .44);
  const reach = zone.radius * .91 * (1 - (1 - growth) ** 2);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = 'rgba(177,230,255,.7)';
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(reach, 0);
    for (const k of [.32, .55, .75]) {
      for (const side of [-1, 1]) {
        ctx.moveTo(k * reach, 0);
        ctx.lineTo((k + .14) * reach, side * (1 - k) * reach * .22);
      }
    }
    ctx.stroke();
  }
  ctx.restore();
}

const motifs = {
  crest: [3, 3, 250, 114], pillar: [259, 3, 234, 250], shard: [515, 3, 250, 49],
  prison: [3, 259, 188, 250], flake: [259, 259, 248, 250], shatter: [515, 259, 250, 240],
};

export function frostArt(ctx, key, x, y, w, h) {
  if (w <= 0 || h <= 0) return;
  ctx.drawImage(FROST_ART.image, ...motifs[key], x, y, w, h);
}

export function drawSolidPillar(ctx, zone) {
  const remaining = zone.duration - zone.elapsed;
  const rise = 1 - Math.pow(1 - Math.min(1, zone.elapsed / .36), 3);
  const thaw = Math.min(1, Math.max(0, remaining / .38));
  const width = zone.coreRadius * 2.2;
  const height = width * 1.55 * (.12 + .88 * rise) * (.58 + .42 * thaw);
  ctx.save();
  ctx.translate(zone.x, zone.y);
  ctx.fillStyle = 'rgba(19,43,68,.35)';
  ctx.beginPath();
  ctx.ellipse(0, 0, zone.coreRadius, zone.coreRadius * .55, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha *= .28 + .72 * thaw;
  frostArt(ctx, 'pillar', -width/2, -height + width*.12, width, height);
  ctx.restore();
}
