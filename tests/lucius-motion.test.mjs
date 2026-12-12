import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAMPION_ACTION_ROWS as rows } from '../src/render/champion-animation.js';
import { ascensionLift, luciusTile } from '../src/render/lucius-motion.js';

const form = {start:0, end:8};

test('Lucius runs by distance and floats by time, with closed idle and stun cycles', () => {
  for (const ascension of [null, form]) {
    for (const [row, period, count] of [[rows.run,.9,20],[rows.idle,2.4,8],[rows.stun,1.2,20]]) {
      if (ascension && row === rows.run) continue;
      const state = {row, actionStart:0};
      const poses = Array.from({length:count+1}, (_,i) =>
        luciusTile(state,{ascension},row,period*i/count,i/count));
      assert.equal(poses[0], poses.at(-1));
      assert.equal(new Set(poses).size, count);
    }
  }
  assert.equal(luciusTile({}, {visualEvent:{time:0}},rows.death,4,0),169);
});

test('Lucius switches pose on release, with a temporary demonic Q even on foot', () => {
  for (const [row, ground, air] of [[rows.attack,40,210],[rows.Q,291,291],[rows.W,80,230],[rows.E,98,248]]) {
    for (const ascension of [null,form]) {
      const unit = {ascension,visualEvent:{phase:'windup',time:0,windup:.4,duration:.3}};
      const impact = ascension ? air : ground;
      assert.equal(luciusTile({},unit,row,.399,0),impact-1);
      unit.visualEvent.phase = 'release';
      assert.equal(luciusTile({},unit,row,0,0),impact);
      if (row === rows.Q) assert.equal(luciusTile({},unit,row,.299,0),ascension ? 299 : 69);
    }
  }
});

test('Hellish Ascension rises and lands continuously at the actual buff boundaries', () => {
  assert.equal(ascensionLift(null,1),0);
  assert.equal(ascensionLift(form,0),0);
  assert.ok(ascensionLift(form,1)>10);
  assert.equal(ascensionLift(form,8),0);
  assert.ok(ascensionLift({...form,end:12},8)>10);
  const unit = {visualEvent:{phase:'windup',time:0,windup:.425,duration:.3}};
  assert.equal(luciusTile({},unit,rows.R,.424,0),129);
  unit.visualEvent.phase = 'release';
  assert.equal(luciusTile({},unit,rows.R,0,0),300);
  assert.equal(luciusTile({},unit,rows.R,.299,0),307);
});

test('Lucius stays in flight on long moves and brakes before hovering', () => {
  const state = {row:rows.run,actionStart:0};
  const sample = (time) => luciusTile(state,{ascension:form},state.row,time,0);
  assert.equal(sample(0),180);
  for (let i=30;i<200;i++) {
    const tile = sample(i/100);
    assert.ok(tile >= 187 && tile <= 191);
  }
  state.row = rows.idle;
  assert.equal(sample(2),192);
  assert.ok(sample(2.25)>195);
  assert.ok(sample(2.3)<178);
});

test('Drain reaches Lucius at full HP and adds a pulse only for effective healing', async () => {
  globalThis.Image = class {};
  const { drawLuciusEvent } = await import('../src/render/lucius-effects.js');
  delete globalThis.Image;
  const victim = {id:1,x:200,y:100,championId:'slayther'};
  const caster = {id:2,x:0,y:100,championId:'lucius',alive:true};
  const states = new Map([[caster,{luciusTile:188,poseLift:15,direction:1}]]);
  const event = {style:'drain',anchor:1,recipient:2,healed:0};
  const lines = [], pulses = [];
  const noop = () => {};
  const ctx = {save:noop,restore:noop,translate:noop,scale:noop,rotate:noop,
    drawImage:noop,fillRect:noop,beginPath:noop,stroke:noop,
    createLinearGradient:()=>({addColorStop:noop}),
    lineTo:(x,y)=>lines.push([x,y]),arc:(x,y)=>pulses.push([x,y])};
  const draw = () => drawLuciusEvent(ctx,{champions:[victim,caster]},event,.8,states);
  draw();
  assert.deepEqual(lines.at(-1).map(Math.round),[-170,-26]);
  assert.equal(pulses.length,0);
  event.healed = 5;
  caster.x = 20;
  states.get(caster).direction = -1;
  draw();
  assert.deepEqual(pulses,[[-210,-26]]);
});
