import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/engine/game-world.js';
import { createMinion, createProjectile, getEntitySequence } from '../src/engine/entities.js';
import { castAbility, updateAbilityCasts, updateChampionLeaps } from '../src/engine/ability-system.js';
import { tryBasicAttack, updateBasicAttackWindups, updateProjectiles } from '../src/engine/combat.js';
import { createSave, parseSave, restoreWorld, normalizeProfile, readLocalSave, writeLocalSave, SAVE_STORAGE_KEY } from '../src/persistence/save-game.js';
import { getAbilityOverview } from '../src/ui/ability-overview.js';
import { CHAMPION_LIST } from '../src/data/champions/index.js';

const profile = { name: 'Bão Đông', avatar: 'annalita' };
const roundTrip = world => parseSave(JSON.stringify(createSave(profile, world)));
function setup(id = 'annalita') {
  const world = new GameWorld({ playerChampionId: id, enemyChampionId: 'slayther' });
  world.player.x = 1400; world.player.y = 1400;
  world.enemyBot.x = 1500; world.enemyBot.y = 1400;
  world.player.level = 6;
  world.player.ranks = { Q:1, W:1, E:1, R:1 };
  world.player.mana = 9999;
  world.nextWaveTime = 9999;
  return world;
}

test('summoner names support Vietnamese and normalize input; unsupported names/avatars are rejected', () => {
  assert.deepEqual(normalizeProfile({ name: '  Bão Đông  ', avatar: 'reeva' }), { name: 'Bão Đông', avatar: 'reeva' });
  for (const name of ['', 'a', 'x'.repeat(25), '<img src=x>', 'N\nA']) assert.throws(() => normalizeProfile({ name, avatar:'emblem' }));
  assert.throws(() => normalizeProfile({ name:'Nathan', avatar:'https://example.com/avatar.png' }));
});

test('profile-only saves and browser persistence round-trip without requiring an active match', () => {
  const memory = new Map();
  const storage = { getItem:key => memory.get(key) ?? null, setItem:(key,value) => memory.set(key,value) };
  const save = createSave(profile);
  writeLocalSave(storage, save);
  assert.deepEqual(readLocalSave(storage), save);
  assert.equal(save.match, null);
  memory.set(SAVE_STORAGE_KEY, '{broken');
  assert.equal(readLocalSave(storage), null);
  assert.equal(readLocalSave({ getItem:() => { throw Error('blocked'); } }), null);
});

test('older match saves use the current turret range when resumed', () => {
  const world = setup();
  for (const structure of world.structures) if (structure.structureKind === 'turret') structure.attackRange = 380;
  const restored = restoreWorld(roundTrip(world).match);
  assert.ok(restored.structures.filter(s => s.structureKind === 'turret').every(s => s.attackRange === 385));
});

test('match restoration keeps class behavior, references, statistics, HP, cooldowns, status and waves', () => {
  const world = setup('reeva');
  world.elapsedTime = 88.4; world.waveCount = 3;
  world.player.hp = 321; world.player.kills = 4; world.player.cs = 15;
  world.player.cooldowns.Q = 2.3;
  world.player.effects = [{ type:'slow', slowPct:0.2, remaining:1 }];
  world.pendingSpawns = [{ type:'melee', delay:0.2, elapsedMin:1.4 }];
  const restored = restoreWorld(roundTrip(world).match);
  assert.ok(restored instanceof GameWorld);
  assert.equal(restored.player, restored.champions.find(c => c.isPlayer));
  assert.equal(restored.enemyBot, restored.champions.find(c => !c.isPlayer));
  assert.equal(restored.player.def, CHAMPION_LIST.find(c => c.id === 'reeva'));
  assert.equal(restored.player.hp, 321);
  assert.equal(restored.player.kills, 4);
  assert.equal(restored.player.cs, 15);
  assert.deepEqual(restored.player.cooldowns, world.player.cooldowns);
  assert.deepEqual(restored.player.effects, world.player.effects);
  assert.deepEqual(restored.pendingSpawns, world.pendingSpawns);
  assert.equal(restored.elapsedTime, 88.4);
  assert.equal(restored.waveCount, 3);
  restored.step(0.05);
  assert.ok(Number.isFinite(restored.player.hp));
});

test('all champion abilities can be saved during windup and resume at the same release time', () => {
  for (const id of ['annalita','reeva','slayther']) for (const slot of ['Q','W','E','R']) {
    const world = setup(id);
    assert.equal(castAbility(world,world.player,slot,{x:1500,y:1400,targetId:world.enemyBot.id}).ok,true);
    const restored = restoreWorld(roundTrip(world).match);
    assert.deepEqual(restored.player.pendingAction,world.player.pendingAction);
    const release = restored.player.pendingAction.releaseAt;
    restored.elapsedTime = release - 0.001;
    updateAbilityCasts(restored);
    assert.ok(restored.player.pendingAction,id+slot+' released early');
    restored.elapsedTime = release;
    updateAbilityCasts(restored);
    assert.equal(restored.player.pendingAction,null,id+slot+' failed to release');
  }
});

test('in-flight projectiles restore hit sets and entity counters without registering a second hit', () => {
  const world = setup();
  const minion = createMinion('melee','red');
  minion.x = 1475; minion.y = 1400;
  world.minions = [minion];
  const projectile = createProjectile({ kind:'frostWave', team:'blue', ownerId:world.player.id, x:1400,y:1400,startX:1400,startY:1400,vx:1,vy:0,speed:450,radius:45,maxRange:450,damage:40,abilityKey:'annalita_Q' });
  projectile.hitIds.add(minion.id);
  world.projectiles.push(projectile);
  // The next sequence can exceed every still-living entity (old entities died).
  for (let i=0;i<20;i++) createMinion('caster','red');
  const sequence = getEntitySequence();
  const restored = restoreWorld(roundTrip(world).match);
  assert.ok(restored.projectiles[0].hitIds instanceof Set);
  assert.ok(restored.projectiles[0].hitIds.has(minion.id));
  assert.equal(getEntitySequence(),sequence);
  const hp=restored.minions[0].hp;
  updateProjectiles(restored,0.2,(_w,_p,target) => { assert.notEqual(target.id,minion.id,'duplicate hit'); });
  assert.equal(restored.minions[0].hp,hp);
  const spawned=createMinion('caster','blue');
  assert.equal(Number(spawned.id.match(/_(\d+)$/)[1]),sequence);
});

test('basic attack windup, leap and max-level Infinity survive JSON saves', () => {
  const world = setup('slayther');
  assert.equal(tryBasicAttack(world,world.player,world.enemyBot),true);
  let restored=restoreWorld(roundTrip(world).match);
  restored.elapsedTime=restored.player.pendingAction.releaseAt;
  const hp=restored.enemyBot.hp;
  updateBasicAttackWindups(restored);
  assert.ok(restored.enemyBot.hp<hp);
  const leapWorld=setup('slayther');
  castAbility(leapWorld,leapWorld.player,'R',{targetId:leapWorld.enemyBot.id});
  leapWorld.elapsedTime=leapWorld.player.pendingAction.releaseAt;
  updateAbilityCasts(leapWorld);
  restored=restoreWorld(roundTrip(leapWorld).match);
  assert.ok(restored.player.activeLeap);
  restored.elapsedTime += 0.05;
  updateChampionLeaps(restored,0.05);
  assert.ok(restored.player.activeLeap.elapsed>0);
  leapWorld.player.level=18;leapWorld.player.xpToNext=Infinity;
  restored=restoreWorld(roundTrip(leapWorld).match);
  assert.equal(restored.player.xpToNext,Infinity);
});

test('malformed, incompatible, duplicate-ID and structurally incomplete saves are rejected', () => {
  assert.throws(() => parseSave('{broken'));
  assert.throws(() => parseSave('x'.repeat(4*1024*1024+1)),/4 MB/);
  for (const mutate of [
    s=>s.version=99,
    s=>s.profile.avatar='javascript:alert(1)',
    s=>s.match.champions[1].id=s.match.champions[0].id,
    s=>s.match.champions[0].championId='constructor',
    s=>delete s.match.champions[0].cooldowns,
    s=>s.match.champions[0].hp='NaN',
    s=>s.match.champions[0].effects=[null],
    s=>s.match.vfx=[null],
    s=>s.match.minions='invalid',
    s=>s.match.structures.pop(),
    s=>s.match.projectiles=[{id:'proj_123',alive:true,team:'blue',x:0,y:0,kind:'basic',speed:500,radius:7,hitIds:'invalid'}],
  ]) {
    const save=createSave(profile,setup());mutate(save);
    assert.throws(()=>parseSave(JSON.stringify(save)));
  }
  assert.throws(()=>parseSave('{"format":"stormchasers","version":1,"__proto__":{},"match":null}'));
});

test('blind-pick summaries cover every ability with no numeric damage, cooldown, cost or formula', () => {
  for (const champion of CHAMPION_LIST) for (const slot of ['P','Q','W','E','R']) {
    const overview=getAbilityOverview(champion.id,slot);
    assert.ok(overview.targeting.length>10);
    assert.ok(overview.description.length>50);
    assert.doesNotMatch(overview.targeting+' '+overview.description,/\d|%|cooldown|mana|năng lượng|hồi chiêu|\bAD\b|\bAP\b/i);
  }
  assert.match(getAbilityOverview('annalita','E').targeting,/Single target/);
  assert.match(getAbilityOverview('reeva','P').targeting,/True damage/);
});
