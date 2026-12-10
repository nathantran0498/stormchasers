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
const baseline={
  annalita:{scale:225/325,Q:{range:450,width:90},W:{range:400,radius:170,coreRadius:32,auraRadius:170},E:{range:400,projectileRadius:38},R:{range:400}},
  slayther:{scale:110/155,Q:{radius:190},W:{attackRange:165},E:{radius:250},R:{range:180}},
  reeva:{scale:240/350,Q:{range:350},W:{range:375,radius:190},E:{pierceLength:150,pierceWidth:70},R:{radius:400}},
};
const setup=(id,distance=100)=>{
  const world=new GameWorld({playerChampionId:id,enemyChampionId:'slayther'});
  Object.assign(world.player,{x:1400,y:1400,level:6,ranks:{Q:1,W:1,E:1,R:1},mana:9999});
  Object.assign(world.enemyBot,{x:1400+distance,y:1400});
  return world;
};

test('every champion ability distance, width and radius follows its approved attack-range ratio',()=>{
  for(const [id,spec]of Object.entries(baseline))for(const [slot,fields]of Object.entries(spec)){
    if(slot==='scale')continue;
    for(const [key,value]of Object.entries(fields))close(CHAMPIONS[id].abilities[slot][key],value*spec.scale);
  }
});

test('new basic attack ranges accept exact boundaries and reject targets just beyond them',()=>{
  for(const [id,range]of [['slayther',110],['annalita',225],['reeva',240]]){
    const world=setup(id,range);
    assert.equal(tryBasicAttack(world,world.player,world.enemyBot),true,id+' exact range');
    const far=setup(id,range+.001);
    assert.equal(tryBasicAttack(far,far.player,far.enemyBot),false,id+' outside range');
  }
});

test('targeted abilities enforce their scaled maximum selection distance',()=>{
  for(const [id,slot,range]of [['annalita','E',400*225/325],['annalita','R',400*225/325],['slayther','R',180*110/155],['reeva','Q',240]]){
    const world=setup(id,range);
    assert.equal(castAbility(world,world.player,slot,{targetId:world.enemyBot.id}).ok,true,id+slot);
    const far=setup(id,range+.001);
    assert.equal(castAbility(far,far.player,slot,{targetId:far.enemyBot.id}).reason,'out_of_range');
  }
});

test('ground-placement casts clamp to the new ranges and create their scaled areas',()=>{
  for(const [id,range,radius]of [['annalita',400*225/325,170*225/325],['reeva',375*240/350,190*240/350]]){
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
  assert.match(describeAbility(slay.player,'W'),/117\.1 attack range/);
  assert.match(describeAbility(reeva.player,'E'),/102\.9 units/);
  assert.match(describeAbility(reeva.player,'E'),/48-unit/);
  assert.doesNotMatch(describeAbility(slay.player,'W'),/117\.096/);
});
