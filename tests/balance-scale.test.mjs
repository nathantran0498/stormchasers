import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAMPIONS } from '../src/data/champions/index.js';
import { GameWorld } from '../src/engine/game-world.js';
import { createMinion } from '../src/engine/entities.js';
import { castAbility, updateAbilityCasts } from '../src/engine/ability-system.js';
import { tryBasicAttack } from '../src/engine/combat.js';
import { createSave, parseSave, restoreWorld } from '../src/persistence/save-game.js';
import { describeAbility } from '../src/ui/ability-description.js';
import { MINION_DRAW_HEIGHT, MINION_DRAW_WIDTH } from '../assets/sprites/unit-sizes.js';

const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,`${actual} != ${expected}`);
const expectedGeometry={
  annalita:{Q:{range:280,width:65},W:{range:285,radius:145,coreRadius:32*225/325,auraRadius:145},E:{range:280,projectileRadius:38*225/325},R:{range:280}},
  slayther:{Q:{radius:180},W:{attackRange:125},E:{radius:205},R:{range:170}},
  reeva:{Q:{range:240},W:{range:265,radius:135},E:{pierceLength:140,pierceWidth:55},R:{radius:325}},
};
const setup=(id,distance=100)=>{
  const world=new GameWorld({playerChampionId:id,enemyChampionId:'slayther'});
  Object.assign(world.player,{x:1400,y:1400,level:6,ranks:{Q:1,W:1,E:1,R:1},mana:9999});
  Object.assign(world.enemyBot,{x:1400+distance,y:1400});
  return world;
};

test('champion ability distances, widths and radii match the latest approved tuning',()=>{
  for(const [id,spec]of Object.entries(expectedGeometry))for(const [slot,fields]of Object.entries(spec)){
    for(const [key,value]of Object.entries(fields))close(CHAMPIONS[id].abilities[slot][key],value);
  }
});

test('new basic attack ranges accept exact boundaries and reject targets just beyond them',()=>{
  for(const [id,range]of [['slayther',115],['annalita',225],['reeva',240]]){
    const world=setup(id,range);
    assert.equal(tryBasicAttack(world,world.player,world.enemyBot),true,id+' exact range');
    const far=setup(id,range+.001);
    assert.equal(tryBasicAttack(far,far.player,far.enemyBot),false,id+' outside range');
  }
});

test('targeted abilities enforce their configured maximum selection distance',()=>{
  for(const [id,slot,range]of [['annalita','E',280],['annalita','R',280],['slayther','R',170],['reeva','Q',240]]){
    const world=setup(id,range);
    assert.equal(castAbility(world,world.player,slot,{targetId:world.enemyBot.id}).ok,true,id+slot);
    const far=setup(id,range+.001);
    assert.equal(castAbility(far,far.player,slot,{targetId:far.enemyBot.id}).reason,'out_of_range');
  }
});

test('ground-placement casts clamp to the new ranges and create their configured areas',()=>{
  for(const [id,range,radius]of [['annalita',285,145],['reeva',265,135]]){
    const world=setup(id);
    assert.equal(castAbility(world,world.player,'W',{x:2400,y:1400}).ok,true);
    world.elapsedTime=world.player.pendingAction.releaseAt;updateAbilityCasts(world);
    close(world.zones[0].x-world.player.x,range);
    close(world.zones[0].radius,radius);
  }
});

test('minions use 70 percent visual scale, attack ranges and body radii',()=>{
  close(MINION_DRAW_HEIGHT,61*.7);close(MINION_DRAW_WIDTH,52*.7);
  for(const [type,range,radius]of [['melee',95*.7,17*.7],['caster',340*.7,15*.7]]){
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
  close(restored.minions[0].attackRange,66.5);close(restored.minions[1].attackRange,238);
  close(restored.minions[0].radius,11.9);close(restored.minions[1].radius,10.5);
  assert.equal(restored.minions[0].hp,123);assert.equal(restored.minions[1].hp,234);
});

test('computed descriptions round fractional distances without exposing long formulas',()=>{
  const slay=setup('slayther'),reeva=setup('reeva');
  assert.match(describeAbility(slay.player,'W'),/125 attack range/);
  assert.match(describeAbility(reeva.player,'E'),/140 units/);
  assert.match(describeAbility(reeva.player,'E'),/55-unit/);
  assert.doesNotMatch(describeAbility(slay.player,'W'),/125\.0/);
});
