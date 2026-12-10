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

export function drawAxeContact(ctx, effect, t) {
  const r = effect.radius ?? 36;
  ctx.rotate(effect.angle ?? 0);
  const size = r * (1.1 + .8 * Math.sin(t * Math.PI / 2));
  stamp(ctx, 'sparks', 0, 0, size);
  if (effect.empowered) stamp(ctx, 'gold', r * .15, 0, size * .57, size * .8);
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
    case 'slayther_W':
      stamp(ctx, 'sparks', Math.cos(effect.angle ?? 0) * r * .38, -r * .46,
        r * (.32 + .56 * Math.sin(t * Math.PI)));
      break;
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
