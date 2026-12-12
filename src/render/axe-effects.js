import { AXE_ART } from '../../assets/sprites/visual-assets.js';

const TAU = 2 * Math.PI;
const motifs = { steel: 0, gold: 1, dust: 2, sparks: 3, cracks: 4, rubble: 5 };

function stamp(ctx, name, x, y, width, height = width) {
  const cell = motifs[name];
  ctx.drawImage(AXE_ART.image, cell % 3 * 256, Math.floor(cell / 3) * 256, 256, 256,
    x - width / 2, y - height / 2, width, height);
}

export function drawAxeSweep(ctx, radius, angle, empowered) {
  ctx.save();
  ctx.rotate(angle);
  stamp(ctx, empowered ? 'gold' : 'steel', radius * .46, 0, radius * .96, radius * 1.64);
  ctx.restore();
}

function radiance(ctx, radius, color) {
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  glow.addColorStop(0, '#fffbdc');
  glow.addColorStop(.23, color);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(-radius, -radius, radius*2, radius*2);
}

export function drawIronGrip(ctx, x, y, age) {
  const ignite = Math.max(0, 1-age/.38);
  const pulse = Math.sin(age*7);
  ctx.save();
  ctx.translate(x,y);
  ctx.globalCompositeOperation = 'lighter';
  radiance(ctx, 29 + 9*ignite + 3*pulse, '#ff6a0bba');
  if (ignite > 0) stamp(ctx,'sparks',0,0,74*ignite);
  ctx.lineCap='round';
  for (let i=0;i<3;i++) {
    const angle = age*4 + TAU*i/3;
    ctx.strokeStyle = i===0 ? '#fff4a6' : '#ffae39';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0,0,15+ignite*5,10+ignite*4,-.65,angle,angle+1.24);
    ctx.stroke();
  }
  for(let i=0;i<8;i++){
    const f=(age*1.6+i*.37)%1;
    const x=Math.sin(i*7+f*2)*15;
    ctx.fillStyle=i%2?'#ffb139':'#fff5bc';
    ctx.beginPath();
    ctx.ellipse(x,5-f*37,1.6*(1-f),3*(1-f),.35,0,TAU);
    ctx.fill();
  }
  ctx.restore();
}

export function drawAxeContact(ctx, effect, t) {
  const gold = effect.empowered;
  const r = effect.radius;
  const sweep = 1 - (1-t)**4;
  ctx.save();
  ctx.scale(Math.cos(effect.angle ?? 0)<0 ? -1 : 1,1);
  ctx.rotate(.84 + .25*sweep);
  // The cutting edge crosses the victim before the thinner scar fades.
  const reach = r*(.62+.35*sweep);
  const width = (gold?17:12)*(1-t);
  for (const [ink, thickness] of [['#391609b0',1.27],[gold?'#ff8d16':'#b8cdde',1],['#fffbee',.38]]) {
    ctx.beginPath();
    ctx.moveTo(-reach, -r*.24);
    ctx.quadraticCurveTo(-r*.17,r*.24+width*thickness,reach,-r*.24);
    ctx.quadraticCurveTo(r*.14,r*.24-width*thickness,-reach,-r*.24);
    ctx.fillStyle=ink;
    ctx.fill();
  }
  ctx.globalCompositeOperation='lighter';
  ctx.globalAlpha *= .55;
  stamp(ctx,'sparks',0,0,r*(.8+sweep));
  radiance(ctx,r*(.42-.33*t),gold?'#ffac25':'#b1d8ff');
  for(let i=0;i<(gold?17:10);i++){
    const angle=i*2.4;
    const d=r*(.14+sweep*(.35+.44*Math.sin(i*13)**2));
    ctx.save();
    ctx.rotate(angle);
    ctx.fillStyle=i%3===0?'#fff7d2':gold?'#ff8c17':'#ffa54a';
    ctx.beginPath();ctx.moveTo(d,0);ctx.lineTo(d*.64,1.5*(1-t));
    ctx.lineTo(d*.38,0);ctx.fill();ctx.restore();
  }
  ctx.restore();
}

export function drawAxeAbility(ctx, effect, t) {
  const r = effect.radius;
  const spread = 1 - (1 - t) ** 2;
  switch (effect.abilityKey) {
    case 'slayther_Q': {
      const turn = (effect.angle ?? 0) - 1.3 + TAU * spread;
      ctx.save();
      ctx.globalAlpha *= .53;
      stamp(ctx, 'dust', 0, 0, r * (1.45 + .46 * spread));
      drawAxeSweep(ctx, r * .88, turn - .63, false);
      ctx.restore();
      drawAxeSweep(ctx, r, turn, false);
      break;
    }
    case 'slayther_E':
      // Two pressure fronts lift grit in succession and dissipate at the shout's edge.
      for (const delay of [0, .23]) {
        const age = (t - delay) / (1 - delay);
        if (age < 0) continue;
        ctx.save();
        ctx.rotate(delay * 8);
        ctx.globalAlpha *= (delay ? .55 : .95) * (1 - age * .4);
        stamp(ctx, 'dust', 0, 0, r * (.16 + 1.82 * (1 - (1 - age) ** 2)));
        ctx.restore();
      }
      break;
    case 'slayther_R':
      if (!effect.landing) break;
      ctx.rotate(effect.angle ?? 0);
      stamp(ctx, 'cracks', 0, 0, r * (.68 + 1.29 * Math.min(1, t * 4)));
      ctx.save();
      ctx.globalAlpha *= effect.executed ? 1 : .76;
      stamp(ctx, 'rubble', 0, -r * .18 * Math.sin(t * Math.PI),
        r * (.55 + spread * 1.1), r * (.48 + spread * 1.24));
      ctx.restore();
      if (effect.executed && t < .5) {
        ctx.globalAlpha *= 1 - 2 * t;
        stamp(ctx, 'sparks', 0, 0, r * (1 + t));
      }
      break;
  }
}
