import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/engine/game-world.js';
import { visibleTo } from '../src/engine/vision.js';
import { dealDamage } from '../src/engine/combat.js';
import { TeamDraft } from '../src/ui/team-draft.js';
import { onAbilityProjectileHit } from '../src/engine/ability-system.js';
import { hasSeekingMark } from '../src/engine/lesley.js';

const match = () => new GameWorld({playerChampionId:'arin',allies:['reeva','ciara'],
  enemyChampionId:'lesley',opponents:['annalita','antares']});

test('ally locks invalidate hovers on their team only',()=>{
  const draft = new TeamDraft(['arin','reeva','ciara']);
  draft.blue[0].pick = draft.blue[1].pick = draft.red[0].pick = 'arin';
  assert.ok(draft.lock(draft.blue,draft.blue[1]));
  assert.equal(draft.blue[0].pick,null);
  assert.ok(draft.lock(draft.red,draft.red[0]));
  draft.blue[0].pick='arin';
  assert.ok(!draft.lock(draft.blue,draft.blue[0]));
});

test('living allies share circular vision with distinct minion sight',()=>{
  const world=match();
  const foe=world.enemyBot;
  const ally=world.champions.find(c=>c.championId==='reeva');
  Object.assign(foe,{x:1600,y:1600});
  Object.assign(ally,{x:1200,y:1600});
  assert.ok(visibleTo(world,'blue',foe));
  ally.alive=false;
  assert.ok(!visibleTo(world,'blue',foe));
  const m={team:'blue',kind:'minion',alive:true,x:1300,y:1600};
  world.minions.push(m);
  assert.ok(visibleTo(world,'blue',foe));
  m.y++;
  assert.ok(!visibleTo(world,'blue',foe));
  foe.effects.push({type:'revealed',tag:'blue'});
  assert.ok(visibleTo(world,'blue',foe));
  foe.effects.push({type:'invisible'});
  assert.ok(!visibleTo(world,'blue',foe));
});

test('death recap keeps actual damage by skill and orders assists by last hit',()=>{
  const world=match(), p=world.player;
  const [killer,first,last]=world.champions.filter(c=>c.team==='red');
  dealDamage(world,first,p,13,'true',{slot:'Q'});
  world.elapsedTime++;
  dealDamage(world,last,p,19,'true',{slot:'W'});
  world.elapsedTime++;
  dealDamage(world,first,p,7,'true',{slot:'E'});
  const remaining=p.hp;
  dealDamage(world,killer,p,99999,'true',{slot:'R'});
  assert.deepEqual(p.deathRecap.map(r=>r.id),[killer.id,first.id,last.id]);
  assert.deepEqual(p.deathRecap.map(r=>r.amounts),[{R:remaining},{Q:13,E:7},{W:19}]);
});

test('Seeking Projectile mark expires exactly six seconds from impact',()=>{
  const world=match(),lesley=world.enemyBot;
  world.elapsedTime=10;
  onAbilityProjectileHit(world,{abilityKey:'lesley_Q',damage:10},world.player,lesley);
  world.elapsedTime=15.999;
  assert.ok(hasSeekingMark(world,lesley,world.player));
  world.elapsedTime=16;
  assert.ok(!hasSeekingMark(world,lesley,world.player));
});
