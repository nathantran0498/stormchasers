import { CHAMPION_ACTION_ROWS as rows } from './champion-animation.js';

// Each full-body sequence occupies two rows of ten, except breathing.
// Attack/E share a palm throw, Q/W/R share the overhead staff sweep.
const run = 10, palm = 30, staff = 50, stagger = 70, fall = 90;
const frame = (progress, count = 20) =>
  Math.min(count - 1, Math.floor(Math.max(0, progress) * count + 1e-7));

export function annalitaTile(row, elapsed, age, event, stride) {
  switch (row) {
    case rows.idle: return frame((elapsed % 2.4) / 2.4, 6);
    case rows.run: return run + frame(stride % 1);
    case rows.stun: return stagger + frame((elapsed % 1.2) / 1.2);
    case rows.hit: return stagger + frame(age / event.duration, 6);
    case rows.death: return fall + frame(age / .8);
  }

  // The simulation decides when the spell leaves the hand. A delayed or
  // interrupted windup must never advance into the contact drawing.
  const hand = row === rows.attack || row === rows.E;
  const start = hand ? palm : staff;
  const contact = (hand ? palmPath : crystalPath).length - 1;
  if (event.phase === 'windup') return start + frame(age / event.windup, contact);
  return start + contact + frame(age / event.duration, 20 - contact);
}

// Measured palm and crystal positions above the foot anchor in the 320px cells.
// Share the same phase selection with the sprite, including during held windups.
const palmPath = [[0,94],[0,97],[4,106],[8,119],[12,135],[21,144],
  [37,148],[52,154],[65,157],[75,157]];
const crystalPath = [[37,185],[50,160],[50,174],[55,189],[61,198],[40,205],
  [53,201],[69,185],[77,171],[86,149],[89,129],[92,116]];

export function annalitaSocket(height, side, event, age) {
  const row = rows[event?.slot] ?? rows.attack;
  const tile = event ? annalitaTile(row, 0, age, event) : palm + palmPath.length - 1;
  const path = tile >= staff ? crystalPath : palmPath;
  const offset = tile >= staff ? staff : palm;
  const [x, y] = path[Math.min(tile - offset, path.length - 1)];
  return {x: side * x * height / 192, y: -y * height / 192};
}
