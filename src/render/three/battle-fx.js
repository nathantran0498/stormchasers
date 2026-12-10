import { getChampionDrawHeight, MINION_DRAW_HEIGHT } from '../../../assets/sprites/unit-sizes.js';
import { teamColor } from './models.js';

const TAU = Math.PI * 2;
const ice = '#9aebff',
  poison = '#bed45b',
  ember = '#ffc080';
function shoulder(u) {
  if (u?.kind === 'structure') return 140;
  return 0.64 * (u?.kind === 'minion' ? MINION_DRAW_HEIGHT : getChampionDrawHeight(u?.championId));
}

// emit(shape, color, worldX, elevation, worldY, width, height, depth, pitch, yaw, roll)
export function battleEffects(world, emit, launchPoint) {
  const clock = world.elapsedTime;
  function ring(x, y, r, color, h = 2) {
    emit(r > 80 ? 'thinRing' : 'ring', color, x, h, y, 2 * r, 2 * r, 18, -Math.PI / 2);
  }
  for (const z of world.zones) {
    const fade = Math.max(0, Math.min(1, z.elapsed / 0.2, (z.duration - z.elapsed) / 0.25));
    const frost = z.kind === 'pillar_of_ice';
    ring(z.x, z.y, z.radius * fade, frost ? ice : poison);
    if (frost) {
      for (let i = 0; i < 7; i++) {
        const a = i * 2.4,
          d = i ? 18 : 0,
          h = (i ? 43 + i * 3 : 113) * fade;
        emit(
          'glass',
          i % 2 ? '#60abd5' : ice,
          z.x + Math.cos(a) * d,
          h * 0.48,
          z.y + Math.sin(a) * d,
          19,
          h,
          19,
          Math.sin(a) * 0.24,
          0,
          Math.cos(a) * 0.24,
        );
      }
    } else {
      emit('fluid', '#66783c', z.x, 1, z.y, 2 * z.radius * fade, 3, 2 * z.radius * fade);
      for (let i = 0; i < 22; i++) {
        const a = i * 2.4,
          d = z.radius * 0.86 * Math.sqrt((i + 0.5) / 22),
          t = (clock * 0.8 + i * 0.317) % 1;
        const size = (2 + 7 * Math.sin(Math.PI * t)) * fade;
        if (i % 2 === 0) {
          const billow = 24 * Math.sin(Math.PI * t) * fade;
          emit(
            'mist',
            '#a8b765',
            z.x + d * Math.cos(a),
            5 + t * 23,
            z.y + d * Math.sin(a),
            billow,
            billow * 0.62,
            billow,
          );
        }
        emit(
          'oval',
          i % 3 ? poison : '#edbc66',
          z.x + d * Math.cos(a),
          2 + t * 12,
          z.y + d * Math.sin(a),
          size,
          size,
          size,
        );
      }
    }
  }
  for (const p of world.projectiles) {
    if (p.kind === 'frostWave') {
      const len = Math.hypot(p.x - p.startX, p.y - p.startY);
      for (let i = 0; i < 11; i++) {
        const d = Math.min(len, (i + 0.5) * 4),
          s = Math.sin(i * 2.4) * p.radius * 0.65;
        const h = Math.min(len, 15 + (i % 4) * 8);
        emit(
          'glass',
          i % 2 ? ice : '#469ad2',
          p.x - p.vx * d - p.vy * s,
          h / 2,
          p.y - p.vy * d + p.vx * s,
          8,
          h,
          8,
        );
      }
      continue;
    }
    const owner = world.findUnitById(p.ownerId),
      target = world.findUnitById(p.targetId);
    const traveled = Math.hypot(
      p.x - (p.startX ?? owner?.x ?? p.x),
      p.y - (p.startY ?? owner?.y ?? p.y),
    );
    const remaining = target ? Math.hypot(target.x - p.x, target.y - p.y) : 0;
    const t = traveled / Math.max(1, traveled + remaining);
    const launch = launchPoint(p, owner);
    const h = (launch?.y ?? shoulder(owner)) * (1 - t) + shoulder(target) * t;
    const x = p.x + (launch ? launch.x - (p.startX ?? p.x) : 0) * (1 - t);
    const z = p.y + (launch ? launch.z - (p.startY ?? p.y) : 0) * (1 - t);
    const yaw = Math.atan2((target?.x ?? p.x) - p.x, (target?.y ?? p.y) - p.y);
    const color =
      owner?.championId === 'annalita'
        ? ice
        : owner?.championId === 'reeva'
          ? poison
          : (p.color ?? teamColor(p.team));
    const radius = Math.min(p.radius ?? 7, 15);
    emit('gem', color, x, h, z, radius, radius, radius * 2.5, 0, yaw);
    const trail = Math.min(traveled, radius * 3.2);
    emit(
      'cone',
      color,
      x - (Math.sin(yaw) * trail) / 2,
      h,
      z - (Math.cos(yaw) * trail) / 2,
      radius * 0.64,
      trail,
      radius * 0.64,
      Math.PI / 2,
      0,
      -yaw,
    );
  }
  for (const u of world.champions) {
    if (!u.alive) continue;
    for (const s of u.effects) {
      if (s.type === 'stasis') {
        for (let i = 0; i < 6; i++) {
          const a = (i * TAU) / 6;
          emit('glass', ice, u.x + 23 * Math.cos(a), 40, u.y + 23 * Math.sin(a), 10, 80, 10);
        }
      } else if (['slaytherW', 'reevaE', 'stun', 'toxin', 'frostbite'].includes(s.type)) {
        const color =
          s.type === 'frostbite' ? ice : s.type === 'toxin' || s.type === 'reevaE' ? poison : ember;
        for (let i = 0; i < 4; i++) {
          const a = clock * 3 + (i * Math.PI) / 2;
          emit(
            'gem',
            color,
            u.x + 18 * Math.cos(a),
            shoulder(u) + (s.type === 'stun' ? 40 : 0),
            u.y + 18 * Math.sin(a),
            5,
            8,
            5,
          );
        }
      }
    }
  }
  for (const v of world.vfx) {
    const t = Math.min(1, v.elapsed / v.duration),
      r = v.radius ?? 30;
    const color = v.color ?? (v.style === 'annalita' ? ice : v.style === 'reeva' ? poison : ember);
    if (v.type === 'lineBeam') {
      const dx = v.x2 - v.x1,
        dy = v.y2 - v.y1;
      emit(
        'box',
        color,
        (v.x1 + v.x2) / 2,
        38,
        (v.y1 + v.y2) / 2,
        v.width * (1 - t),
        3,
        Math.hypot(dx, dy),
        0,
        Math.atan2(dx, dy),
      );
    } else if (v.type === 'muzzle') {
      const d = 22,
        h = v.championId === 'reeva' ? 70 : 78;
      emit(
        'gem',
        color,
        v.x + Math.cos(v.angle) * d,
        h,
        v.y + Math.sin(v.angle) * d,
        14 * (1 - t),
        20 * (1 - t),
        14 * (1 - t),
      );
    } else if (v.type === 'impact' || v.type === 'burst') {
      for (let i = 0; i < 10; i++) {
        const a = i * 2.4,
          d = r * 0.88 * t,
          size = 5 * (1 - t);
        emit(
          'gem',
          color,
          v.x + d * Math.cos(a),
          16 + Math.sin(t * Math.PI) * (12 + (i % 4) * 4),
          v.y + d * Math.sin(a),
          size,
          size * 2,
          size,
          0,
          a,
          a,
        );
      }
    } else if (v.type === 'slash' || v.abilityKey === 'slayther_Q') {
      for (let i = 0; i < 16; i++) {
        const a = (v.angle ?? 0) + (t - 0.5) * (v.type === 'slash' ? 1.8 : TAU) + i * 0.07 - 0.55;
        const d = r * (0.71 + i * 0.012);
        emit(
          'flare',
          i > 10 ? '#fff1cc' : ember,
          v.x + d * Math.cos(a),
          22 + i * 0.7,
          v.y + d * Math.sin(a),
          3,
          4,
          r * 0.13,
          0,
          -a,
        );
      }
    } else if (v.abilityKey === 'reeva_W') {
      emit(
        'oval',
        '#d6af42',
        v.x + (v.targetX - v.x) * t,
        18 + Math.sin(t * Math.PI) * 78,
        v.y + (v.targetY - v.y) * t,
        11,
        16,
        11,
        0,
        0,
        t * 5,
      );
    } else if (v.abilityKey === 'reeva_R') {
      for (let i = 0; i < 32; i++) {
        const a = i * 2.4,
          d = r * (0.2 + 0.65 * t) * Math.sqrt((i + 1) / 32),
          size = (12 + 14 * Math.sin(t * Math.PI)) * (1 - t);
        emit(
          'mist',
          i % 3 ? poison : '#daa952',
          v.x + d * Math.cos(a),
          8 + (i % 5) * 5 + t * 12,
          v.y + d * Math.sin(a),
          size * 1.6,
          size,
          size * 1.4,
        );
      }
    } else if (v.type === 'ring' || v.abilityKey === 'slayther_E' || v.landing) {
      ring(v.x, v.y, r * (0.12 + 0.86 * t), color, 2 + 9 * Math.sin(t * Math.PI));
    }
  }
}
