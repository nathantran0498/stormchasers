import test from 'node:test';
import assert from 'node:assert/strict';
import { annalitaSocket, annalitaTile } from '../src/render/annalita-motion.js';
import { CHAMPION_ACTION_ROWS as rows } from '../src/render/champion-animation.js';

test('Annalita takes two alternating steps per stride, independent of render time', () => {
  const step = distance => annalitaTile(rows.run, 0, 0, null, distance);
  const poses = Array.from({length:20}, (_, i) => step(i / 20));
  assert.equal(new Set(poses).size, 20);
  assert.notEqual(step(0), step(.5));
  assert.equal(step(0), step(1));
});

test('Annalita casts only reach contact on release and use all 20 drawings', () => {
  for (const row of [rows.attack, rows.E, rows.Q, rows.W, rows.R]) {
    const windup = row === rows.attack ? .25 : .3;
    const pose = (phase, age) => annalitaTile(row, 0, age, {phase, windup, duration:.25});
    const contact = pose('release', 0);
    assert.equal(pose('windup', windup + .05), contact - 1);
    const poses = new Set();
    for (let i = 0; i < 100; i++) {
      poses.add(pose('windup', windup * i / 100));
      poses.add(pose('release', .25 * i / 100));
    }
    assert.equal(poses.size, 20);
  }
});

test('Annalita breathes and staggers in loops, but holds her final fallen pose', () => {
  for (const [row, period, count] of [[rows.idle,2.4,6], [rows.stun,1.2,20]]) {
    const pose = t => annalitaTile(row,t,0);
    assert.equal(new Set(Array.from({length:count},(_,i)=>pose(period*i/count))).size,count);
    assert.equal(pose(period),pose(0));
  }
  const fall = age => annalitaTile(rows.death,0,age);
  assert.equal(fall(.8) - fall(0), 19);
  assert.equal(fall(2.3),fall(.8));
});

test('charge follows the casting hand or crystal, then releases at the same mirrored socket', () => {
  for (const slot of [undefined,'Q','W','E','R']) {
    const event = {slot, phase:'windup', windup:.3};
    const left = annalitaSocket(116.5,-1,event,.2);
    const right = annalitaSocket(116.5,1,event,.2);
    assert.equal(left.x, -right.x);
    assert.equal(left.y, right.y);
    assert.notDeepEqual(right, annalitaSocket(116.5,1,event,0));
    if (!slot || slot === 'E') {
      const release = {...event, phase:'release', duration:.25};
      assert.deepEqual(annalitaSocket(116.5,1,release,0), annalitaSocket(116.5,1));
    }
  }
});
