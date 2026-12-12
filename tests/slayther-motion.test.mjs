import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAMPION_ACTION_ROWS as rows } from '../src/render/champion-animation.js';
import { slaytherTile, axeGrip } from '../src/render/slayther-clips.js';

test('Slayther closes idle, running and stagger loops and holds the fallen pose', () => {
  for (const [row, count, period] of [[rows.idle,8,2.4],[rows.run,20,1],[rows.stun,20,1.2]]) {
    const state = {row,actionStart:0};
    const sequence = Array.from({length:count+1},(_,i)=>slaytherTile(state,{},row,period*i/count,i/count));
    assert.equal(sequence[0], sequence.at(-1));
    assert.equal(new Set(sequence).size,count);
  }
  assert.equal(slaytherTile({}, {visualEvent:{time:0}},rows.death,4,0),169);
});

test('Slayther maps every active W grip to the corresponding full body pose', () => {
  for (let i=0;i<150;i++) {
    const [x,y] = axeGrip(i);
    assert.ok(x>0 && x<320 && y<0 && y>-224);
  }
});

test('Butchering Leap separates preparation, flight and the actual landing event', () => {
  const actor = {visualEvent:{phase:'windup',time:0,windup:.5}};
  const pose = t => slaytherTile({},actor,rows.R,t,0);
  assert.equal(pose(0),110);
  assert.equal(pose(.499),117);
  actor.activeLeap={elapsed:0,duration:.28};
  assert.equal(pose(.5),118);
  actor.activeLeap.elapsed=.279;
  assert.equal(pose(.779),123);
  actor.activeLeap=null;
  actor.visualEvent={phase:'landing',time:.78,duration:.22};
  assert.equal(pose(.78),124);
  assert.equal(pose(.999),129);
});
