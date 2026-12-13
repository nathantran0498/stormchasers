import test from 'node:test';
import assert from 'node:assert/strict';
import { arinTile } from '../src/render/arin-motion.js';
import { CHAMPION_ACTION_ROWS as rows } from '../src/render/champion-animation.js';
import { GameWorld } from '../src/engine/game-world.js';
import { castAbility } from '../src/engine/ability-system.js';
import { lanePoint } from '../src/data/map-config.js';
import { tryBasicAttack } from '../src/engine/combat.js';

function scene() {
  const world = new GameWorld({playerChampionId:'arin', enemyChampionId:'slayther'});
  const c = world.player;
  Object.assign(c, lanePoint(.5), {ranks:{Q:1,W:1,E:1,R:1}});
  Object.assign(world.enemyBot, {x:c.x+110, y:c.y, isPlayer:true});
  world.structures = [];
  return world;
}

test('Arin uses distinct left/right strides, loops stun and holds death', () => {
  const state = {}, unit = {visualEvent:{time:0}};
  for (const [row, period, count] of [[rows.idle,2.4,8],[rows.run,1,20],[rows.stun,1.2,20]]) {
    state.row = row;
    state.actionStart = 0;
    const tile = t => arinTile(state,unit,row,t,t);
    const poses = Array.from({length:count},(_,i)=>tile(i/count*period));
    assert.equal(new Set(poses).size,count);
    assert.equal(tile(period),poses[0]);
  }
  assert.equal(arinTile(state,unit,rows.death,2,0),169);
});

test('Arin reaches contact on attack and spell release, never during windup', () => {
  for (const [action, contact] of [['attack',40],['Q',59],['W',82],['E',100],['R',120]]) {
    const w = scene(), c = w.player;
    if (action === 'attack') assert.ok(tryBasicAttack(w,c,w.enemyBot));
    else assert.ok(castAbility(w,c,action,action === 'Q' || action === 'R' ? {targetId:w.enemyBot.id} : {x:c.x+400,y:c.y}).ok);
    const state = {}, row = rows[action];
    const poses = new Set();
    for (let i=0;i<100;i++) {
      const event = c.visualEvent;
      if (w.elapsedTime >= event.time + event.duration) break;
      const tile = arinTile(state,c,row,w.elapsedTime,0);
      if (event.phase === 'windup') assert.ok(tile < contact);
      else if (event.time === w.elapsedTime) assert.equal(tile,contact);
      poses.add(tile);
      w.step(.01);
    }
    assert.equal(poses.size,20,action);
  }
});

test('Phantasmal Strike swaps into the slash without a second summon', () => {
  const w = scene(), c = w.player;
  assert.ok(castAbility(w,c,'E',{x:c.x+400,y:c.y}).ok);
  for (let i=0;i<38;i++) w.step(.01);
  const pose = () => arinTile({},c,rows.E,w.elapsedTime,0);
  assert.ok(pose() >= 100 && pose() < 110);
  const x = c.x;
  assert.ok(castAbility(w,c,'E').ok);
  assert.ok(c.x > x);
  assert.equal(pose(),120);
});

test('Arin keeps her throwing hand empty until the long-range hook finishes pulling', () => {
  const w = scene(), c = w.player, enemy = w.enemyBot;
  enemy.x = c.x+315;
  assert.ok(castAbility(w,c,'W',{x:enemy.x,y:enemy.y}).ok);
  const state = {};
  let held = false;
  for (let i=0;i<160;i++) {
    w.step(.01);
    const event = c.visualEvent;
    const row = w.elapsedTime - event.time < event.duration ? rows.W : rows.idle;
    const tile = arinTile(state,c,row,w.elapsedTime,0,w);
    state.row = row;
    if (enemy.chainPull) {
      held = true;
      assert.equal(tile,86);
    }
  }
  assert.ok(held);
  assert.ok(arinTile(state,c,rows.idle,w.elapsedTime,0,w) < 8);
});
