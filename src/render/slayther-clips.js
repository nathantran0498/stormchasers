import { CHAMPION_ACTION_ROWS as rows } from './champion-animation.js';

// The neutral body spans 144 pixels. The axe, cape and leap occupy the
// surrounding padding and never affect the scale or ground anchor.
export const SLAYTHER_HEIGHT = 144;
const clips = {
  [rows.attack]: [30, 39],
  [rows.Q]: [50, 61],
  [rows.W]: [70, 76],
  [rows.E]: [90, 100],
};

function frame(age, duration, count) {
  return Math.min(count - 1, Math.floor(Math.max(0, age) * count / duration + 1e-7));
}

export function slaytherTile(state, unit, row, time, stride) {
  if (state.row !== row) state.actionStart = time;
  const elapsed = time - (state.actionStart ?? time);
  if (row === rows.idle) return frame(elapsed % 2.4, 2.4, 8);
  if (row === rows.run) return 10 + frame(stride % 1, 1, 20);
  if (row === rows.stun) return 130 + frame(elapsed % 1.2, 1.2, 20);
  const event = unit.visualEvent;
  const age = time - (event?.time ?? time);
  if (row === rows.death) return 150 + frame(age, 1, 20);
  if (row === rows.hit) return 130 + frame(Math.sin(Math.PI * age / event.duration), 1, 6);
  if (row === rows.R) {
    const leap = unit.activeLeap;
    if (leap) return 118 + frame(leap.elapsed, leap.duration, 6);
    if (event.phase === 'landing') return 124 + frame(age, event.duration, 6);
    return 110 + frame(age, event.windup ?? event.duration, 8);
  }
  const [start, contact] = clips[row];
  return event.phase === 'windup'
    ? start + frame(age, event.windup, contact - start)
    : contact + frame(age, event.duration, start + 20 - contact);
}

// Hand positions in the 160 x 180 registration window. W remains active
// while moving, casting other abilities and winding up the empowered swing.
const grips = [
  ...Array(10).fill([44,103]),
  [63,112],[60,111],[59,113],[59,112],[57,110],[58,108],[61,106],[63,104],[63,103],[64,103],
  [64,105],[66,107],[66,109],[64,109],[65,110],[68,110],[69,109],[68,108],[68,109],[68,110],
  [45,103],[45,103],[35,94],[27,86],[27,80],[25,67],[28,57],[28,49],[34,45],[95,96],
  [116,107],[106,126],[102,126],[88,111],[67,108],[55,106],[53,103],[47,102],[46,103],[45,103],
  [48,105],[57,116],[42,117],[40,118],[41,109],[58,83],[60,63],[65,46],[65,46],[62,51],
  [47,67],[37,72],[38,85],[49,90],[68,100],[72,115],[84,127],[78,116],[67,103],[49,104],
  [44,107],[40,108],[47,105],[51,100],[55,101],[54,93],[55,87],[60,84],[62,77],[62,77],
  [63,79],[56,84],[55,89],[57,92],[54,95],[51,104],[48,105],[43,106],[43,107],[42,106],
  ...Array(20).fill([44,105]),
  [46,105],[44,107],[45,107],[40,100],[37,97],[34,94],[59,64],[63,54],[66,47],[64,41],
  [56,36],[60,36],[60,32],[71,39],[86,125],[77,133],[78,130],[68,115],[55,106],[49,105],
  ...Array.from({length:20}, (_,i)=>[45,106+Math.round(12*Math.sin(Math.PI*i/19))]),
];

export function axeGrip(tile) {
  const [x,y] = grips[tile];
  return [80+x,y-170];
}
