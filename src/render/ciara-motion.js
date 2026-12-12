import { CHAMPION_ACTION_ROWS as rows } from './champion-animation.js';
import { CIARA_BLADE } from '../../assets/sprites/ciara-blade.js';

export const CIARA_HEIGHT = 126;
const attacks = [30, 170, 190, 210];
const contacts = [11, 11, 12, 11];
const casts = { [rows.E]: [90, 6], [rows.R]: [110, 11] };

function frame(t, count = 20) {
  return Math.min(count - 1, Math.floor(Math.max(0, t) * count + 1e-7));
}

export function ciaraTile(state, unit, row, time, stride) {
  if (state.row !== row) state.actionStart = time;
  const elapsed = time - (state.actionStart ?? time);
  const event = unit.visualEvent;
  const age = time - (event?.time ?? time);
  if (row === rows.death) return 150 + frame(age);
  if (row === rows.stun) return 130 + frame(elapsed % 1.2 / 1.2);
  if (row === rows.hit) return 130 + frame(Math.sin(Math.PI * age / event.duration), 5);
  if (row === rows.idle) return frame(elapsed % 2.4 / 2.4, 8);
  if (row === rows.run) return 10 + frame(stride % 1);
  if (row === rows.W) {
    // Hold the guard through a normal block. Only a confirmed riposte gets a thrust.
    if (event?.retort && age < event.duration) {
      return 39 + frame(Math.sqrt(age / event.duration), 11);
    }
    const guard = unit.effects.find(e => e.type === 'retorquere');
    if (!guard) return 89;
    const block = time - (unit.parryBeatAt ?? -Infinity);
    if (block < .18) return 77 + frame(Math.sin(Math.PI * block / .18), 6);
    if (guard.remaining < .19) return 83 + frame(1 - guard.remaining / .19, 7);
    return 70 + frame((unit.def.abilities.W.duration - guard.remaining) / .15, 8);
  }
  if (row === rows.Q) {
    if (event.phase === 'windup') return 50 + frame(age / event.windup, 6);
    if (unit.fencingDash) return 56 + frame((time - unit.fencingDash.start) / .18, 6);
    return 62 + frame((age - .18) / (event.duration - .18), 8);
  }
  const variant = event.variant ?? 0;
  const [start, contact] = row === rows.attack
    ? [attacks[variant], contacts[variant]] : casts[row];
  return start + (event.phase === 'windup'
    ? frame(age / event.windup, contact)
    : contact + frame(age / event.duration, 20 - contact));
}

export function contactTip(variant = 0) {
  return CIARA_BLADE[attacks[variant]][contacts[variant]];
}

export function trackRapier(state, tile, height) {
  const start = 10 + 20 * Math.floor((tile - 10) / 20);
  const i = tile - start;
  const tip = CIARA_BLADE[start]?.[i];
  const scale = height / CIARA_HEIGHT;
  state.blade = tip ? {x:state.direction * tip[0] * scale, y:tip[1] * scale} : null;
  if (!tip || state.bladeClip !== start) state.lastTip = null;
  state.bladeClip = start;
  const contact = contacts[attacks.indexOf(start)];
  state.thrustTrail = start === 90 || (contact != null && i >= contact - 5 && i <= contact + 2);
}
