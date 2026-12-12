import test from 'node:test';
import assert from 'node:assert/strict';
import { VEROSA } from '../src/data/champions/verosa.js';
import { CHAMPION_ACTION_ROWS as rows } from '../src/render/champion-animation.js';
import { verosaTile } from '../src/render/verosa-motion.js';

test('Verosa closes her breathing, stride and stun loops and holds the final fall', () => {
  for (const [row,count,period] of [[rows.idle,8,2.4],[rows.run,20,1],[rows.stun,20,1.2]]) {
    const state = {row,actionStart:0};
    const cycle = Array.from({length:count+1},(_,i)=>verosaTile(state,{},row,period*i/count,i/count));
    assert.equal(new Set(cycle).size,count);
    assert.equal(cycle[0],cycle.at(-1));
  }
  assert.equal(verosaTile({}, {visualEvent:{time:0}},rows.death,4,0),169);
});

test('Verosa strikes, bashes, guards, sweeps and channels through separate release poses', () => {
  for (const [index,slot] of ['attack','Q','W','E','R'].entries()) {
    const windup = slot === 'attack' ? VEROSA.stats.attackWindup : VEROSA.abilities[slot].castTime;
    const event = {time:0,windup,phase:'windup',duration:.3};
    const pose = t => verosaTile({}, {visualEvent:event}, rows[slot], t, 0);
    const sequence = Array.from({length:100},(_,i)=>pose(i*windup/100));
    event.phase = 'release';
    assert.equal(pose(0),sequence.at(-1)+1);
    for(let i=0;i<100;i++) sequence.push(pose(i*event.duration/100));
    const start = 30+index*20;
    assert.deepEqual([...new Set(sequence)],Array.from({length:20},(_,i)=>start+i));
  }
});
