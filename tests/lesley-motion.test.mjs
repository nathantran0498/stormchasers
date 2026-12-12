import test from 'node:test';
import assert from 'node:assert/strict';
import { LESLEY } from '../src/data/champions/lesley.js';
import { CHAMPION_ACTION_ROWS as rows } from '../src/render/champion-animation.js';
import { LESLEY_RELEASE, lesleyTile } from '../src/render/lesley-motion.js';
import { lesleyMuzzle, lockTip } from '../src/render/lesley-rifle.js';

test('Lesley loops breathing and footwork, then holds the final fall', () => {
  for (const [row, period, count] of [[rows.idle,2.4,8],[rows.run,1,20],[rows.stun,1.2,20]]) {
    const state = {row,actionStart:0};
    const poses = Array.from({length:count+1}, (_,i) =>
      lesleyTile(state,{},row,period*i/count,i/count));
    assert.equal(poses[0],poses.at(-1));
    assert.equal(new Set(poses).size,count);
  }
  assert.equal(lesleyTile({}, {visualEvent:{time:0}},rows.death,4,0),169);
});

test('Lesley uses twenty poses per action and releases from the same point as her sight', () => {
  for (const slot of ['attack','Q','W','E','R']) {
    const windup = slot === 'attack' ? LESLEY.stats.attackWindup : LESLEY.abilities[slot].castTime;
    const event = {time:0,phase:'windup',windup};
    const poses = new Set();
    const tileAt = time => lesleyTile({}, {visualEvent:event},rows[slot],time,0);
    if (windup) {
      for (let i=0;i<200;i++) poses.add(tileAt(windup*i/200));
      const key = slot === 'attack' ? 'basic' : 'lesley_'+slot;
      assert.equal(Math.max(...poses), LESLEY_RELEASE[key]-1);
      Object.assign(event,{time:windup,phase:'release',duration:.3});
      assert.equal(tileAt(windup),LESLEY_RELEASE[key]);
      for (const side of [-1,1]) {
        assert.deepEqual(lockTip(tileAt(windup),side),lesleyMuzzle(key,side===1?0:Math.PI));
      }
    } else Object.assign(event,{phase:'release',duration:.45});
    for (let i=0;i<200;i++) poses.add(tileAt(windup+event.duration*i/200));
    assert.equal(poses.size,20);
  }
});
