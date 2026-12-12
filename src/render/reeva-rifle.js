import { getChampionDrawHeight } from '../../assets/sprites/unit-sizes.js';
import { CHAMPION_ACTION_ROWS as rows } from './champion-animation.js';
import { REEVA_HEIGHT, REEVA_RELEASE } from './reeva-motion.js';

// Painted muzzle coordinates within a 160x180 guide, feet at (80,170).
// Third component is the barrel direction in radians.
const low = (x=52,y=148,a=1.72) => [x,y,a];
const idle = Array(8).fill(low());
const toss = [46,47,47,51,50,51,52,52,48,48,43,44,44,47,48,47,47,47,47,47]
  .map((x,i)=>low(x,150,i>=7 && i<=12 ? 1.58 : 1.68));
const charge = [
  low(),low(),low(49,144),[108,127,.78],[119,65,-.52],
  [123,58,-.46],[126,57,-.46],[126,56,-.46],[123,57,-.46],[124,57,-.46],
  [125,58,-.46],[124,58,-.46],[123,61,-.44],[124,60,-.44],[123,70,-.29],
  [121,81,-.15],[126,95,.14],[103,117,.62],low(53,143),low(),
];
const stun = [54,52,52,53,53,53,53,54,55,56,56,56,55,54,54,54,54,53,53,52]
  .map((x,i)=>low(x,i>=5 && i<=11 ? 157 : 150,i>=7 && i<=11 ? 1.54 : 1.66));
const run = [87,90,91,91,90,87,87,86,85,85,85,88,88,89,88,87,87,87,86,87]
  .map((y,i)=>[i===10 || i===11 ? 124 : 129,y,0]);
const attack = [
  low(46),low(48,136),low(48,137,1.24),[129,110,.54],[131,91,.36],
  [131,60,-.13],[132,56,-.04],[135,59,0],[137,59,0],[139,57,-.03],
  [137,47,-.2],[137,40,-.25],[134,55,-.1],[132,63,.04],[131,69,.09],
  [128,74,.09],[124,86,.26],[117,104,.47],low(51),low(47),
];
const cloud = Array(20).fill(low(48,147,1.72));
const poison = [
  low(46),low(65,135,1.4),[122,113,.65],[134,67,-.05],[132,60,-.08],
  [135,56,-.07],[139,54,-.1],[141,57,-.09],[141,62,-.05],[141,62,-.05],
  [140,61,-.08],[141,54,-.08],[138,48,-.13],[134,55,-.14],[132,66,-.07],
  [130,85,.17],[125,100,.35],[99,137,.85],low(55),low(51),
];
const tips = [...idle,null,null,...run,...attack,...poison,...toss,...charge,...cloud,...stun];

export function rifleMuzzle(facing, key) {
  const tile = REEVA_RELEASE[key === 'reeva_Q' ? rows.Q : rows.attack];
  const [x,y] = tips[tile];
  const scale = getChampionDrawHeight('reeva') / REEVA_HEIGHT;
  return { x: (x-80) * scale * (Math.cos(facing)<0 ? -1 : 1), y: (y-170) * scale };
}

export function drawReevaCharge(ctx, tile, foot) {
  if (!tips[tile]) return;
  const [x,y,angle] = tips[tile];
  ctx.save();
  ctx.translate(80+x,foot-170+y);
  ctx.rotate(angle);
  ctx.globalCompositeOperation = 'source-atop';
  const glow = ctx.createLinearGradient(-24,0,0,0);
  glow.addColorStop(0,'#85db3900');
  glow.addColorStop(.48,'#89d443');
  glow.addColorStop(.9,'#e6ffa4');
  glow.addColorStop(1,'#96e851');
  ctx.strokeStyle = glow;
  ctx.lineWidth = 3.5;
  ctx.shadowColor = '#a1ec4f';
  ctx.shadowBlur = 4;
  ctx.beginPath();
  ctx.moveTo(-24,0);
  ctx.lineTo(0,0);
  ctx.stroke();
  ctx.restore();
}
