// Rigid mesh pieces are parented to joints. Local +Z is forward, +Y is up.
import * as T from '../../vendor/three/three.module.min.js';

import { sculpt } from './sculpt.js';

export const geometry = {
  ...sculpt,
  stone: new T.DodecahedronGeometry(0.5),
  gem: new T.OctahedronGeometry(0.5),
  oval: new T.SphereGeometry(0.5, 12, 8),
  box: new T.BoxGeometry(),
  column: new T.CylinderGeometry(0.5, 0.5, 1, 12),
  skirt: new T.CylinderGeometry(0.34, 0.5, 1, 12),
  cone: new T.ConeGeometry(0.5, 1, 9),
  thinRing: new T.TorusGeometry(0.498, 0.002, 6, 96),
  ring: new T.TorusGeometry(0.48, 0.02, 6, 40),
};
export const teamColor = (team) => (team === 'blue' ? '#48befb' : '#ef5264');
export function joint(parent, x = 0, y = 0, z = 0) {
  const node = new T.Group();
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}
export function part(parent, shape, color, x, y, z, w, h, d) {
  const node = joint(parent, x, y, z);
  node.scale.set(w, h, d);
  node.userData.surface = { shape, color };
  return node;
}
const clamp = (n) => Math.min(1, Math.max(0, n));
export function pose(rig, u, time, height) {
  const { root, hips, chest, head, limbs } = rig;
  const dt = Math.max(0, time - (rig.time ?? time)),
    distance = Math.hypot(u.x - (rig.x ?? u.x), u.y - (rig.y ?? u.y));
  const moving = dt > 0 && distance > dt * 3 && !u.activeLeap && u.alive;
  rig.stride = (rig.stride ?? 0) + (moving ? (Math.min(distance, 35) / height) * 5 : 0);
  const blend = 1 - Math.exp(-dt * 15);
  rig.walk = (rig.walk ?? 0) + ((moving ? 1 : 0) - (rig.walk ?? 0)) * blend;
  const step = Math.sin(rig.stride) * rig.walk;
  Object.assign(rig, { x: u.x, y: u.y, time });
  const desired = Math.PI / 2 - (u.facing ?? 0);
  rig.yaw =
    rig.yaw === undefined
      ? desired
      : rig.yaw + Math.atan2(Math.sin(desired - rig.yaw), Math.cos(desired - rig.yaw)) * blend;
  const e = u.visualEvent,
    age = e ? Math.max(0, time - e.time) : 0;
  const active = u.alive && e && age < e.duration;
  let wind = 0,
    release = 0,
    follow = 0;
  if (active && (e.type === 'attack' || e.type === 'cast')) {
    if (e.phase === 'windup') wind = clamp(age / e.windup);
    else {
      const t = clamp(age / e.duration);
      wind = Math.max(0, 1 - t * 5);
      release = Math.sin(Math.PI * Math.sqrt(t));
      follow = t;
    }
  }
  const slot = active && e.type === 'cast' ? e.slot : '',
    war = u.championId === 'slayther',
    gun = u.championId === 'reeva';
  const fall = u.alive ? 0 : clamp(age / 0.72),
    stunned = u.effects?.some((s) => s.type === 'stun' || s.type === 'stasis');
  const leap = u.activeLeap
    ? Math.sin(Math.PI * clamp(u.activeLeap.elapsed / u.activeLeap.duration))
    : 0;
  root.position.set(u.x, leap * 70, u.y);
  root.scale.setScalar(height / rig.modelHeight);
  root.rotation.y = rig.yaw;
  hips.position.y = (rig.restHip ?? 44) + Math.abs(step) * 2 - 38 * fall;
  hips.rotation.x = -fall * 1.53 + leap * 0.22;
  chest.position.y = (rig.restChest ?? 0) + 0.3 * Math.sin(time * 1.4);
  chest.rotation.set(
    stunned
      ? 0.17
      : active && e.type === 'hit'
        ? -0.2 * Math.sin((Math.PI * age) / e.duration)
        : 0.08 * wind,
    war && slot === 'Q' ? 2 * Math.PI * follow : wind * -0.38 + release * 0.48,
    stunned ? 0.12 : 0,
  );
  head.rotation.x = stunned ? 0.25 : -0.08 * wind;

  for (const { side, leg, knee, arm, elbow } of limbs) {
    const both = slot === 'R' || (slot === 'E' && !gun) || (slot === 'W' && !gun);
    const power = side === 1 || both ? 1 : 0.32;
    const raised = slot === 'R' ? 2.6 : slot === 'E' ? 1.15 : slot === 'W' ? 1.7 : war ? 2.45 : 1.65;
    leg.rotation.x = side * step * 0.48 - leap * 0.5;
    knee.rotation.x = Math.max(0, -side * step) * 0.68 + leap * 0.8;
    arm.rotation.set(
      -0.16 - side * step * 0.35 - power * (wind * raised + release * (war ? 0.8 : 1.5)),
      side * release * (slot === 'Q' ? 0.7 : 0.15),
      side * (-0.26 + power * (slot === 'E' ? 0.85 : 0.22) * wind),
    );
    elbow.rotation.x = -0.32 - wind * (gun ? 0.85 : 0.55) + release * 0.23;
    // Raise the casting hand, throw the vial, brace the rifle or draw the axe across the chest.
    if (slot === 'W' && gun && side === -1) {
      arm.rotation.x -= 2.1 * wind + 1.25 * release;
      elbow.rotation.x -= 0.8 * wind;
    }
    if (slot === 'E' && gun && side === -1) {
      arm.rotation.x -= wind;
      arm.rotation.y -= wind;
      elbow.rotation.x -= 1.2 * wind;
    }
    if (slot === 'W' && war) {
      arm.rotation.z -= side * 0.7 * wind;
      elbow.rotation.x -= 0.9 * wind;
    }
    if (slot === 'Q' && !war && !gun) arm.rotation.y += side * 0.65 * release;
    if (slot === 'R' && gun) arm.rotation.z += side * (wind + release) * 0.82;
    if (side === 1 && gun) rig.hand.rotation.x = -(arm.rotation.x + elbow.rotation.x) * 0.88;
  }
}

export function fort(unit) {
  const root = new T.Group(),
    pieces = [],
    accent = teamColor(unit.team);
  const stone = '#707b85',
    dark = '#424e61',
    brass = '#b99b69';
  function block(shape, color, x, y, z, w, h, d, parent = root) {
    const p = part(parent, shape, color, x, y, z, w, h, d);
    pieces.push({ p, x, y, z, height: h });
    return p;
  }
  const nexus = unit.structureKind === 'nexus';
  block('column', dark, 0, 8, 0, nexus ? 125 : 89, 16, nexus ? 125 : 89);
  block('skirt', stone, 0, 22, 0, nexus ? 107 : 78, 16, nexus ? 107 : 78);
  if (nexus) {
    block('gem', accent, 0, 81, 0, 72, 114, 72);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      block('gem', brass, 40 * Math.cos(a), 46, 40 * Math.sin(a), 18, 56, 18);
    }
  } else {
    for (let i = 0; i < 4; i++) {
      const radius = 25 - i * 1.65;
      for (let b = 0; b < 9; b++) {
        const a = ((b + (i % 2) * 0.5) * Math.PI * 2) / 9;
        const brick = block(
          'box',
          b % 3 === 0 ? dark : stone,
          Math.sin(a) * radius,
          43 + i * 21,
          Math.cos(a) * radius,
          radius * 0.7,
          20,
          13,
        );
        brick.rotation.y = a;
      }
      block('column', brass, 0, 54 + i * 21, 0, 58 - i * 4, 3, 58 - i * 4);
    }
    const turret = joint(root, 0, 135, 0);
    block('oval', dark, 0, 3, 0, 57, 42, 50, turret);
    block('gem', accent, 0, 32, 0, 35, 66, 35, turret);
    const barrel = block('column', stone, 0, 5, 30, 24, 58, 24, turret);
    barrel.rotation.x = Math.PI / 2;
    block('column', brass, 0, 5, 56, 27, 8, 27, turret).rotation.x = Math.PI / 2;
    block('column', accent, 0, 5, 61, 17, 3, 17, turret).rotation.x = Math.PI / 2;
    for (const z of [14, 26, 41]) {
      block('column', brass, 0, 5, z, 26, 3.2, 26, turret).rotation.x = Math.PI / 2;
    }
    for (const side of [-1, 1]) {
      block('plate', stone, side * 23, 7, 5, 12, 27, 38, turret).rotation.z = side * 0.23;
      block('gem', accent, side * 27, 10, 5, 5, 14, 14, turret);
    }
    root.userData.mount = turret;
    root.userData.muzzle = joint(turret, 0, 5, 61);
  }
  root.position.set(unit.x, 0, unit.y);
  return { root, pieces, muzzle: root.userData.muzzle };
}
export function poseFort(rig, u, world) {
  const t = u.alive ? 0 : clamp((world.elapsedTime - (u.visualEvent?.time ?? -10)) / 1.5);
  const mount = rig.root.userData.mount;
  if (mount) {
    const target = world.findUnitById(u.attackTargetId);
    if (!rig.initialized) {
      mount.rotation.y = u.team === 'blue' ? 2.35 : -0.78;
      rig.initialized = true;
    }
    const desired = target ? Math.atan2(target.x - u.x, target.y - u.y) : mount.rotation.y;
    const dt = Math.max(0, world.elapsedTime - (rig.time ?? world.elapsedTime));
    const turn = desired - mount.rotation.y;
    mount.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 18));
    rig.time = world.elapsedTime;
    mount.position.y = 135 * (1 - t * t);
  }
  rig.pieces.forEach(({ p, x, y, z, height }, i) => {
    const angle = i * 2.399,
      spread = t * (i ? 9 + ((i * 13) % 41) : 0);
    p.position.set(
      x + Math.cos(angle) * spread,
      y * (1 - t * t) + t * (i % 3) * 3 + (i ? Math.sin(t * Math.PI) * (7 + (i % 9)) : 0),
      z + Math.sin(angle) * spread,
    );
    p.rotation.z = t * Math.sin(angle) * 1.3;
    p.scale.y = height * (1 - t * 0.72);
  });
}
