import test from 'node:test';
import assert from 'node:assert/strict';
import { antaresTile } from '../src/render/antares-motion.js';
import { CHAMPION_ACTION_ROWS as rows } from '../src/render/champion-animation.js';
import { GameWorld } from '../src/engine/game-world.js';
import { castAbility } from '../src/engine/ability-system.js';
import { lanePoint } from '../src/data/map-config.js';
import { tryBasicAttack } from '../src/engine/combat.js';

function scene() {
  const world = new GameWorld({playerChampionId:'antares', enemyChampionId:'slayther'});
  const c = world.player;
  Object.assign(c, lanePoint(.5), {ranks:{Q:1,W:1,E:1,R:1}});
  Object.assign(world.enemyBot, {x:c.x+140, y:c.y, isPlayer:true});
  world.structures = [];
  return world;
}

test('Antares uses distinct left/right strides, loops stun and holds death', () => {
  const state = {}, unit = {visualEvent:{time:0}};
  for (const [row, period, count] of [[rows.idle,2.4,8],[rows.run,1,20],[rows.stun,1.2,20]]) {
    state.row = row;
    state.actionStart = 0;
    const tile = t => antaresTile(state,unit,row,t,t);
    const poses = Array.from({length:count},(_,i)=>tile(i/count*period));
    assert.equal(new Set(poses).size,count);
    assert.equal(tile(period),poses[0]);
  }
  assert.equal(antaresTile(state,unit,rows.death,2,0),169);
});

test('Antares reaches contact on attack and spell release, never during windup', () => {
  for (const [action, contact] of [['attack',40],['Q',62],['R',122]]) {
    const w = scene(), c = w.player;
    if (action === 'attack') assert.ok(tryBasicAttack(w,c,w.enemyBot));
    else assert.ok(castAbility(w,c,action,{x:c.x+400,y:c.y}).ok);
    const state = {}, row = rows[action];
    const poses = new Set();
    for (let i=0;i<100;i++) {
      const event = c.visualEvent;
      if (w.elapsedTime >= event.time + event.duration) break;
      const tile = antaresTile(state,c,row,w.elapsedTime,0);
      if (event.phase === 'windup') assert.ok(tile < contact);
      else if (event.time === w.elapsedTime) assert.equal(tile,contact);
      poses.add(tile);
      w.step(.01);
    }
    assert.equal(poses.size,20,action);
  }
});

test('Tremor lands on the damage tick, then recovers instead of running midair', () => {
  const w = scene(), c = w.player, enemy = w.enemyBot;
  const hp = enemy.hp, state = {}, tiles = new Set();
  assert.ok(castAbility(w,c,'W',{x:c.x+250,y:c.y}).ok);
  let landed = false;
  for (let i=0;i<100;i++) {
    const row = w.elapsedTime < c.visualEvent.time + c.visualEvent.duration ? rows.W : rows.idle;
    const tile = antaresTile(state,c,row,w.elapsedTime,0);
    if (c.templeLeap) assert.ok(tile>=76 && tile<81);
    if (!landed && enemy.hp<hp) {
      assert.equal(tile,81);
      landed = true;
    }
    if (tile>=70 && tile<90) tiles.add(tile);
    w.step(.01);
  }
  assert.ok(landed);
  assert.equal(tiles.size,20);
});

test('Demonic Armor has a full recovery that yields to movement or a new cast', () => {
  const w = scene(), c = w.player, state = {};
  assert.ok(castAbility(w,c,'E').ok);
  w.step(.01);
  const start = c.visualEvent.time;
  const tiles = new Set();
  for (let i=0;i<50;i++) {
    tiles.add(antaresTile(state,c,i<30?rows.E:rows.idle,start+i*.01,0));
  }
  assert.equal(tiles.size,20);
  assert.equal(antaresTile(state,c,rows.run,start+.4,0),10);
  assert.equal(antaresTile(state,c,rows.stun,start+.4,0),130);
});
