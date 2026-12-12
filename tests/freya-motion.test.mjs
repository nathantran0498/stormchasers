import test from 'node:test';
import assert from 'node:assert/strict';
import { FREYA } from '../src/data/champions/freya.js';
import { getChampionDrawHeight } from '../assets/sprites/unit-sizes.js';
import { CHAMPION_ACTION_ROWS as rows } from '../src/render/champion-animation.js';
import { FREYA_HEIGHT, freyaTile, freyaHand, fireballOrigin } from '../src/render/freya-motion.js';

test('Freya breathes in place, runs by stride and holds the last death pose', () => {
  for (const [row, period, count] of [[rows.idle,2.4,8], [rows.run,1,20], [rows.stun,1.2,20]]) {
    const state = {row,actionStart:0};
    const cycle = Array.from({length:count+1}, (_,i) =>
      freyaTile(state,{},row,period*i/count,i/count));
    assert.equal(new Set(cycle).size,count);
    assert.equal(cycle[0],cycle.at(-1));
    for (const tile of cycle) assert.equal(!!freyaHand(tile),row !== rows.stun);
  }
  assert.equal(freyaTile({}, {visualEvent:{time:0}},rows.death,4,0),169);
});

test('Freya follows cast timing, tracking the hand until attack and Q leave it', () => {
  for (const slot of ['attack','Q','W','E','R']) {
    const windup = slot === 'attack' ? FREYA.stats.attackWindup : FREYA.abilities[slot].castTime;
    const row = rows[slot];
    const event = {time:0, phase:'windup', windup};
    const unit = {visualEvent:event};
    const poses = new Set();
    for (let i=0; i<100; i++) {
      const tile = freyaTile({},unit,row,windup*i/100,0);
      poses.add(tile);
      assert.ok(freyaHand(tile)?.every(Number.isFinite));
    }
    Object.assign(event,{time:windup,phase:'release',duration:.3});
    const release = freyaTile({},unit,row,windup,0);
    assert.equal(release,Math.max(...poses)+1);
    for (let i=0; i<100; i++) poses.add(freyaTile({},unit,row,windup+.003*i,0));
    assert.equal(poses.size,20);
    if (slot === 'attack' || slot === 'Q') {
      const [x,y] = freyaHand(release);
      const scale = getChampionDrawHeight('freya') / FREYA_HEIGHT;
      for (const side of [-1,1]) {
        assert.deepEqual(fireballOrigin(slot === 'Q',side),{dx:side*x*scale,dy:y*scale});
      }
    }
  }
});
