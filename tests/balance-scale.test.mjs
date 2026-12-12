import { WORLD_SIZE } from '../src/data/map-config.js';
// Translate legacy combat fixtures onto the centerline of the extended map.
const MAP_SHIFT = (WORLD_SIZE - 2800) / 2;
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAMPIONS } from '../src/data/champions/index.js';
import { GameWorld } from '../src/engine/game-world.js';
import { computeUnitStats } from '../src/engine/stats.js';
import { createMinion } from '../src/engine/entities.js';
import { castAbility, updateAbilityCasts } from '../src/engine/ability-system.js';
import { tryBasicAttack } from '../src/engine/combat.js';
import { createSave, parseSave, restoreWorld } from '../src/persistence/save-game.js';
import { describeAbility } from '../src/ui/ability-description.js';
import { MINION_DRAW_HEIGHT, MINION_DRAW_WIDTH } from '../assets/sprites/unit-sizes.js';

const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,`${actual} != ${expected}`);
const expectedGeometry={
  annalita:{Q:{range:400,width:95},W:{range:300,radius:150,coreRadius:32*300/325,auraRadius:150},E:{range:310,projectileRadius:38*300/325},R:{range:300}},
  slayther:{Q:{radius:275},W:{attackRange:170},E:{radius:300},R:{range:225}},
  reeva:{Q:{range:325},W:{range:325,radius:135},E:{pierceLength:175,pierceWidth:55},R:{radius:375}},
};
const setup=(id,distance=100)=>{
  const world=new GameWorld({playerChampionId:id,enemyChampionId:'slayther'});
  Object.assign(world.player,{x:1400 + MAP_SHIFT,y:1400 + MAP_SHIFT,level:6,ranks:{Q:1,W:1,E:1,R:1},mana:9999});
  Object.assign(world.enemyBot,{x:1400 + MAP_SHIFT+distance,y:1400 + MAP_SHIFT});
  return world;
};

test('champion ability distances, widths and radii match the latest approved tuning',()=>{
  for(const [id,spec]of Object.entries(expectedGeometry))for(const [slot,fields]of Object.entries(spec)){
    for(const [key,value]of Object.entries(fields))close(CHAMPIONS[id].abilities[slot][key],value);
  }
});

test('new basic attack ranges accept exact boundaries and reject targets just beyond them',()=>{
  for(const [id,range]of [['slayther',155],['annalita',300],['reeva',325]]){
    const world=setup(id,range);
    assert.equal(tryBasicAttack(world,world.player,world.enemyBot),true,id+' exact range');
    const far=setup(id,range+.001);
    assert.equal(tryBasicAttack(far,far.player,far.enemyBot),false,id+' outside range');
  }
});

test('targeted abilities enforce their configured maximum selection distance',()=>{
  for(const [id,slot,range]of [['annalita','E',310],['annalita','R',300],['slayther','R',225],['reeva','Q',325]]){
    const world=setup(id,range);
    assert.equal(castAbility(world,world.player,slot,{targetId:world.enemyBot.id}).ok,true,id+slot);
    const far=setup(id,range+.001);
    assert.equal(castAbility(far,far.player,slot,{targetId:far.enemyBot.id}).reason,'out_of_range');
  }
});

test('ground-placement casts clamp to the new ranges and create their configured areas',()=>{
  for(const [id,range,radius]of [['annalita',300,150],['reeva',325,135]]){
    const world=setup(id);
    // Cast along the lane so its edge does not shorten the range clamp.
    assert.equal(castAbility(world,world.player,'W',{x:2400 + MAP_SHIFT,y:400 + MAP_SHIFT}).ok,true);
    world.elapsedTime=world.player.pendingAction.releaseAt;updateAbilityCasts(world);
    close(Math.hypot(world.zones[0].x-world.player.x,world.zones[0].y-world.player.y),range);
    close(world.zones[0].radius,radius);
  }
});

test('minions use doubled visual scale, requested attack ranges and matching body radii',()=>{
  close(MINION_DRAW_HEIGHT,61*1.4);close(MINION_DRAW_WIDTH,52*1.4);
  for(const [type,range,radius]of [['melee',130,17*1.4],['caster',300,15*1.4]]){
    const unit=createMinion(type,'blue');close(unit.attackRange,range);close(unit.radius,radius);
  }
});

test('resuming older saves upgrades minion geometry to the current balance',()=>{
  const world=setup('annalita');
  const melee=createMinion('melee','blue'),caster=createMinion('caster','red');
  Object.assign(melee,{attackRange:95,radius:17,hp:123});Object.assign(caster,{attackRange:340,radius:15,hp:234});
  world.minions=[melee,caster];
  const save=parseSave(JSON.stringify(createSave({name:'Scale Test',avatar:'emblem'},world)));
  const restored=restoreWorld(save.match);
  close(restored.minions[0].attackRange,130);close(restored.minions[1].attackRange,300);
  close(restored.minions[0].radius,23.8);close(restored.minions[1].radius,21);
  assert.equal(restored.minions[0].hp,123);assert.equal(restored.minions[1].hp,234);
});

test('computed descriptions round fractional distances without exposing long formulas',()=>{
  const slay=setup('slayther'),reeva=setup('reeva');
  assert.match(describeAbility(slay.player,'W'),/170 attack range/);
  assert.match(describeAbility(reeva.player,'E'),/175 units/);
  assert.match(describeAbility(reeva.player,'E'),/55-unit/);
  assert.doesNotMatch(describeAbility(slay.player,'W'),/170\.0/);
});

test('champion growth uses a level curve, percentage attack speed and zero innate AP', () => {
  for (const id of Object.keys(CHAMPIONS)) {
    const {player} = new GameWorld({playerChampionId: id, enemyChampionId: 'slayther'});
    const base = player.def.stats;
    for (const [level, growth] of [[1, 0], [2, .736], [10, 7.812], [18, 17]]) {
      player.level = level;
      const stats = computeUnitStats(player);
      assert.equal(stats.maxHp, Math.round(base.maxHp + growth * base.hpPerLevel));
      assert.equal(stats.maxMana, Math.round(base.maxMana + growth * base.manaPerLevel));
      close(stats.hpRegen, base.hpRegen + growth * base.hpRegenPerLevel);
      close(stats.manaRegen, base.manaRegen + growth * base.manaRegenPerLevel);
      close(stats.attackDamage, base.attackDamage + growth * base.adPerLevel);
      close(stats.armor, base.armor + growth * base.armorPerLevel);
      close(stats.magicResist, base.magicResist + growth * base.mrPerLevel);
      close(stats.attackSpeed, base.attackSpeed * (1 + growth * base.asGrowthPctPerLevel / 100));
      assert.equal(stats.abilityPower, 0);
    }
  }
});
