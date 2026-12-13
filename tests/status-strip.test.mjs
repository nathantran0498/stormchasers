import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/engine/game-world.js';
import { applyTimedEffect, applyFrostbite, updateUnitEffects } from '../src/engine/status-effects.js';
import { dealDamage } from '../src/engine/combat.js';
import { addConviction } from '../src/engine/meiko.js';
import { playerStatuses } from '../src/ui/status-strip.js';

test('Secondary effects retain the original caster and expire with the simulation',()=>{
  const world=new GameWorld({playerChampionId:'ciara',enemyChampionId:'antares',opponents:['annalita']});
  const p=world.player, enemy=world.enemyBot, ice=world.champions.find(c=>c.championId==='annalita');
  applyFrostbite(p,ice,ice.def.abilities.P.params);
  applyTimedEffect(p,{type:'airborne',remaining:1.25,slowDuration:1.5,pct:.3},enemy);
  updateUnitEffects(world,p,1.25,dealDamage);
  const slow=playerStatuses(world).find(e=>e.type==='slow');
  assert.equal(slow.source,'Antares · Enemy');
  assert.equal(slow.origin,enemy.def.abilities.R.name);
  assert.ok(slow.negative);
  updateUnitEffects(world,p,3,dealDamage);
  const [immunity]=playerStatuses(world);
  assert.equal(immunity.source,'Annalita · Enemy');
  assert.equal(immunity.type,'frostbiteImmunity');
  assert.ok(!immunity.negative);
  updateUnitEffects(world,p,13,dealDamage);
  assert.deepEqual(playerStatuses(world),[]);
});

test('Stand Guard displays the real source for each damage type and drops out of range',()=>{
  const world=new GameWorld({playerChampionId:'meiko',enemyChampionId:'lucius',allies:['verosa','barnard']});
  const p=world.player, allies=world.champions.filter(c=>c.team===p.team && c!==p);
  for (const c of allies) Object.assign(c,{x:p.x+10,y:p.y,inventory:[c.championId==='verosa'?'sentinel':'oathwall']});
  const list=playerStatuses(world);
  assert.equal(list.length,2);
  assert.match(list.find(e=>e.source.includes('Verosa')).detail,/physical.*12%/);
  assert.match(list.find(e=>e.source.includes('Barnard')).detail,/magic.*9%/);
  allies.find(c=>c.championId==='verosa').x+=500;
  const [guard]=playerStatuses(world);
  assert.match(guard.detail,/physical and magic.*9%/);
});

test('Conviction, Verdict, Seeking Projectile and potion track separate deadlines',()=>{
  const world=new GameWorld({playerChampionId:'ciara',enemyChampionId:'meiko',opponents:['lesley']});
  const p=world.player, meiko=world.enemyBot, lesley=world.champions.find(c=>c.championId==='lesley');
  p.potionUntil=10;
  p.verdict={id:meiko.id,end:8};
  addConviction(world,meiko,p,100);
  Object.assign(lesley,{markedTarget:p.id,markedUntil:6});
  const statuses=playerStatuses(world);
  assert.equal(statuses.filter(s=>s.negative).length,3);
  assert.match(statuses.find(s=>s.type==='conviction').detail,/10 Health/);
  assert.equal(statuses.find(s=>s.type==='seeking').source,'Lesley · Enemy');
  world.elapsedTime=8;
  assert.deepEqual(playerStatuses(world).map(e=>e.type),['potion']);
  world.elapsedTime=10;
  assert.deepEqual(playerStatuses(world),[]);
});
