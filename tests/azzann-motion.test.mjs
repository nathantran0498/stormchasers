import test from 'node:test';
import assert from 'node:assert/strict';
import { azzannTile } from '../src/render/azzann-motion.js';
import { CHAMPION_ACTION_ROWS as rows } from '../src/render/champion-animation.js';
import { GameWorld } from '../src/engine/game-world.js';
import { castAbility } from '../src/engine/ability-system.js';
import { lanePoint } from '../src/data/map-config.js';
import { tryBasicAttack, dealDamage } from '../src/engine/combat.js';

function scene() {
  const world = new GameWorld({playerChampionId:'azzann', enemyChampionId:'slayther'});
  const c = world.player;
  Object.assign(c, lanePoint(.5), {ranks:{Q:1,W:1,E:1,R:1}});
  Object.assign(world.enemyBot, {x:c.x+110, y:c.y, isPlayer:true});
  world.structures = [];
  return world;
}

test('Azzann uses a continuous glide, loops stun and holds death', () => {
  const state = {}, unit = {visualEvent:{time:0}};
  for (const [row, period, count] of [[rows.idle,2.4,8],[rows.run,.8,20],[rows.stun,1.2,20]]) {
    state.row = row;
    state.actionStart = 0;
    const tile = t => azzannTile(state,unit,row,t,t);
    const poses = Array.from({length:count},(_,i)=>tile(i/count*period));
    assert.equal(new Set(poses).size,count);
    assert.equal(tile(period),poses[0]);
  }
  assert.equal(azzannTile(state,unit,rows.death,2,0),169);
});

test('Azzann reaches contact on attack and spell release, never during windup', () => {
  for (const [action, contact] of [['attack',40],['Q',60],['E',100],['R',124]]) {
    const w = scene(), c = w.player;
    if (action === 'attack') assert.ok(tryBasicAttack(w,c,w.enemyBot));
    else assert.ok(castAbility(w,c,action,action === 'R' ? {targetId:w.enemyBot.id} : {x:c.x+275,y:c.y}).ok);
    const state = {}, row = rows[action];
    const poses = new Set();
    for (let i=0;i<110;i++) {
      const event = c.visualEvent;
      if (w.elapsedTime >= event.time + event.duration) break;
      const tile = azzannTile(state,c,row,w.elapsedTime,0);
      if (event.phase === 'windup') assert.ok(tile < contact);
      else if (event.time === w.elapsedTime) assert.equal(tile,contact);
      poses.add(tile);
      w.step(.01);
    }
    assert.equal(poses.size,20,action);
  }
});

test('The aura folds back when toggled off', () => {
  const w = scene(), c = w.player;
  for (const active of [true,false]) {
    assert.ok(castAbility(w,c,'W').ok);
    assert.equal(Boolean(c.auraNext),active);
    const pose = dt => azzannTile({},c,rows.W,w.elapsedTime+dt);
    assert.equal(pose(0),active ? 70 : 89);
    assert.equal(pose(c.visualEvent.duration-.001),active ? 89 : 70);
    for (let i=0;i<260;i++) w.step(.01);
  }
});

test('Dark Possession completes the dive before hiding the body and unwinds on exit', () => {
  const w = scene(), c = w.player;
  assert.ok(castAbility(w,c,'R',{targetId:w.enemyBot.id}).ok);
  while (w.elapsedTime < .84) w.step(.01);
  assert.ok(c.possession);
  assert.equal(azzannTile({},c,rows.R,w.elapsedTime),129);
  while (w.elapsedTime < 3.8 && c.possession) w.step(.01);
  assert.ok(c.visualEvent.emerging);
  assert.equal(azzannTile({},c,rows.R,w.elapsedTime),129);
  assert.equal(azzannTile({},c,rows.R,w.elapsedTime+.279),110);
});

test('Voidwalker reforms after hatching and yields immediately to other actions', () => {
  const w = scene(), c = w.player;
  dealDamage(w,w.enemyBot,c,99999,'physical');
  assert.equal(c.alive,false);
  assert.equal(c.visualEvent.voidwalker,true);
  const until = w.voidStones[0].hatch;
  while (w.elapsedTime < until - 1e-8) w.step(.01);
  assert.ok(c.alive);
  assert.equal(azzannTile({},c,rows.idle,w.elapsedTime),169);
  assert.equal(azzannTile({},c,rows.run,w.elapsedTime),10);
  assert.equal(azzannTile({},c,rows.idle,w.elapsedTime+.64),150);
  assert.equal(azzannTile({},c,rows.idle,w.elapsedTime+.66),0);
});

test('Voidwalker death stays distinct from a normal fall even if the stone is destroyed', () => {
  for (const ready of [true,false]) {
    const w = scene(), c = w.player;
    c.voidReadyAt = ready ? 0 : 150;
    dealDamage(w,w.enemyBot,c,99999,'physical');
    assert.equal(w.voidStones.length,ready ? 1 : 0);
    if (ready) dealDamage(w,w.enemyBot,w.voidStones[0],99999,'physical');
    w.step(.01);
    assert.equal(Boolean(c.visualEvent.voidwalker),ready);
    assert.equal(azzannTile({},c,rows.death,.49),ready ? 154 : 159);
  }
});
