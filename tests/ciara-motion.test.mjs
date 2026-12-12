import test from 'node:test';
import assert from 'node:assert/strict';
import { ciaraTile, contactTip, trackRapier, CIARA_HEIGHT } from '../src/render/ciara-motion.js';
import { CHAMPION_ACTION_ROWS as rows } from '../src/render/champion-animation.js';

test('Ciara loops a distance-driven stride and holds the final fall', () => {
  const tiles = Array.from({length:21}, (_,i)=>ciaraTile({}, {}, rows.run, 0, i/20));
  assert.equal(new Set(tiles).size, 20);
  assert.equal(tiles[0], tiles[20]);
  assert.equal(ciaraTile({}, {visualEvent:{time:0}}, rows.death, 4, 0),169);
});

test('each thrust reaches its own contact pose on release, including fast attacks', () => {
  for (const variant of [0,1,2,3]) {
    const event = {time:0, variant, windup:.24, phase:'windup'};
    const unit = {visualEvent:event};
    const before = ciaraTile({},unit,rows.attack,.239,0);
    Object.assign(event,{time:.24,phase:'release',duration:.1});
    const tile = ciaraTile({},unit,rows.attack,.24,0);
    assert.equal(tile,before+1);
    const pose = {direction:-1};
    trackRapier(pose,tile,CIARA_HEIGHT);
    const [x,y] = contactTip(variant);
    assert.deepEqual(pose.blade,{x:-x,y});
    assert.ok(pose.thrustTrail);
    trackRapier(pose,0,CIARA_HEIGHT);
    assert.equal(pose.blade,null);
  }
});

test('guard deflects, ripostes once, and resumes while the guard remains', () => {
  const unit = {effects:[{type:'retorquere',remaining:.4}],def:{abilities:{W:{duration:.75}}},parryBeatAt:0};
  assert.equal(ciaraTile({},unit,rows.W,.09,0),82);
  unit.visualEvent = {retort:true,time:.1,duration:.25};
  assert.equal(ciaraTile({},unit,rows.W,.1,0),39);
  assert.equal(ciaraTile({},unit,rows.W,.4,0),77);
});
