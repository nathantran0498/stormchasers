import { createChampion } from '../src/engine/entities.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { barnardTile, barnardHand, AMULET_RELEASE } from '../src/render/barnard-motion.js';
import { CHAMPION_ACTION_ROWS as rows } from '../src/render/champion-animation.js';
import { GameWorld } from '../src/engine/game-world.js';
import { castAbility } from '../src/engine/ability-system.js';
import { lanePoint } from '../src/data/map-config.js';
import { tryBasicAttack } from '../src/engine/combat.js';

function scene() {
  const world = new GameWorld({playerChampionId:'barnard', enemyChampionId:'slayther'});
  const c = world.player;
  Object.assign(c, lanePoint(.5), {ranks:{Q:1,W:1,E:1,R:1}});
  Object.assign(world.enemyBot, {x:c.x+110, y:c.y, isPlayer:true});
  world.structures = [];
  return world;
}

test('Barnard uses distinct left/right strides, loops stun and holds death', () => {
  const state = {}, unit = {visualEvent:{time:0}};
  for (const [row, period, count] of [[rows.idle,2.4,8],[rows.run,1,20],[rows.stun,1.2,20]]) {
    state.row = row;
    state.actionStart = 0;
    const tile = t => barnardTile(state,unit,row,t,t);
    const poses = Array.from({length:count},(_,i)=>tile(i/count*period));
    assert.equal(new Set(poses).size,count);
    assert.equal(tile(period),poses[0]);
  }
  assert.equal(barnardTile(state,unit,rows.death,2,0),169);
});

test('Barnard reaches contact on attack and spell release, never during windup', () => {
  for (const [action, contact] of [['attack',40],['Q',AMULET_RELEASE]]) {
    const w = scene(), c = w.player;
    if (action === 'attack') assert.ok(tryBasicAttack(w,c,w.enemyBot));
    else assert.ok(castAbility(w,c,action,{x:c.x+400,y:c.y}).ok);
    const state = {}, row = rows[action];
    const poses = new Set();
    for (let i=0;i<100;i++) {
      const event = c.visualEvent;
      if (w.elapsedTime >= event.time + event.duration) break;
      const tile = barnardTile(state,c,row,w.elapsedTime,0);
      if (event.phase === 'windup') assert.ok(tile < contact);
      else if (event.time === w.elapsedTime) assert.equal(tile,contact);
      poses.add(tile);
      w.step(.01);
    }
    assert.equal(poses.size,20,action);
  }
});

test('Leap and dash land on the end of ritual motion and do not override attack input', () => {
  for (const slot of ['W','E']) {
    const w = scene(), c = w.player, state = {};
    const ally = createChampion(w.enemyBot.def,c.team);
    Object.assign(ally,{isPlayer:true,x:c.x+200,y:c.y+80});
    w.champions.push(ally);
    const target = slot === 'W' ? {targetId:ally.id} : {x:c.x+175,y:c.y};
    assert.ok(castAbility(w,c,slot,target).ok);
    const poses = new Set();
    const base = slot === 'W' ? 70 : 90;
    for (let i=0;i<65;i++) {
      const e = c.visualEvent;
      const row = w.elapsedTime < e.time + e.duration ? rows[slot] : rows.idle;
      const tile = barnardTile(state,c,row,w.elapsedTime,0);
      state.row = row;
      if (tile >= base && tile < base+20) poses.add(tile);
      if (c.ritualMotion) assert.ok(tile >= (slot === 'W' ? 76 : 94) && tile < (slot === 'W' ? 84 : 102));
      w.step(.01);
    }
    assert.equal(poses.size,20,slot);
    Object.assign(w.enemyBot,{x:c.x+110,y:c.y});
    assert.ok(tryBasicAttack(w,c,w.enemyBot));
    assert.equal(barnardTile(state,c,rows.attack,w.elapsedTime,0),30);
  }
});

test('Every live pose has a fist anchor and the amulet leaves the extended hand', () => {
  for (let tile=0;tile<150;tile++) {
    if (tile===8 || tile===9) continue;
    const [x,y] = barnardHand(tile);
    assert.ok(Math.abs(x)<150 && y<0 && y>-190);
  }
  assert.ok(barnardHand(AMULET_RELEASE)[0]>0);
});

test('Cleanse has twenty poses without delaying its effect', () => {
  const w=scene(), c=w.player;
  assert.ok(castAbility(w,c,'R').ok);
  assert.ok(c.effects.some(e=>e.type==='ccImmune'));
  for (let i=0;i<20;i++) {
    assert.equal(barnardTile({},c,rows.R,c.visualEvent.duration*i/20,0),110+i);
  }
});

test('Amulet release keeps the same facing as the projectile in both directions', () => {
  for (const side of [-1,1]) {
    const w = scene(), c = w.player;
    assert.ok(castAbility(w,c,'Q',{x:c.x+400*side,y:c.y}).ok);
    for(let i=0;i<26;i++) w.step(.01);
    const shot = w.projectiles.find(p => p.abilityKey === 'barnard_Q');
    assert.equal(Math.sign(shot.vx),side);
    assert.equal(Math.sign(Math.cos(c.visualEvent.shotFacing)),side);
  }
});
