import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/engine/game-world.js';
import { createChampion, createMinion } from '../src/engine/entities.js';
import { updateBotChampionsAI } from '../src/engine/ai.js';
import { dealDamage, updateBasicAttackWindups, updateProjectiles } from '../src/engine/combat.js';
import { updateAbilityCasts, onAbilityProjectileHit } from '../src/engine/ability-system.js';
import { lanePoint, MAP_CONFIG } from '../src/data/map-config.js';
import { dist } from '../src/engine/math.js';
import { getChampionDef } from '../src/data/champions/index.js';
import { REEVA } from '../src/data/champions/reeva.js';
import { itemsByKey } from '../src/data/equipment.js';

const trainee = {
  ...REEVA, name:'Trainee', id:'trainee',
  ai:{damageType:'physical',skills:{Q:{purpose:'poke'}}}
};

function setup(def = trainee, team = false) {
  const world = new GameWorld({playerChampionId:'annalita',enemyChampionId:'reeva',
    allies:team ? ['lesley','arin'] : [], opponents:team ? ['ciara','verosa'] : []});
  world.enemyBot = createChampion(typeof def === 'string' ? getChampionDef(def) : def,'red');
  world.champions[1] = world.enemyBot;
  const bot = world.enemyBot;
  const target = world.player;
  const decisions = [];
  world.onBotDecision = (actor,d) => { if (actor===bot) decisions.push(d); };
  const decide = () => {
    updateBotChampionsAI(world,.04);
    return decisions.at(-1);
  };
  const lane = (distance=220) => {
    Object.assign(bot,lanePoint(.5));
    Object.assign(target,{x:bot.x+distance,y:bot.y});
  };
  return {world,bot,target,decide,lane};
}

test('unregistered marksman buys, last hits, releases a shared skill and withdraws',()=>{
  const {world,bot,target,decide,lane}=setup();
  decide();
  assert.deepEqual(bot.inventory,['bow']);
  lane();
  const m=createMinion('caster','blue');
  Object.assign(m,{x:bot.x+100,y:bot.y,hp:1});
  world.minions.push(m);
  assert.equal(decide().kind,'last-hit');
  world.elapsedTime=bot.pendingAction.releaseAt;
  updateBasicAttackWindups(world);
  world.elapsedTime+=.2;
  updateProjectiles(world,.2,onAbilityProjectileHit);
  assert.equal(bot.cs,1);
  assert.equal(decide().slot,'Q');
  assert.equal(bot.pendingAction.payload.targetId,target.id);
  world.elapsedTime=bot.pendingAction.releaseAt;
  updateAbilityCasts(world);
  assert.equal(world.projectiles.at(-1).targetId,target.id);
  const hp=target.hp;
  world.elapsedTime+=.3;
  updateProjectiles(world,.3,onAbilityProjectileHit);
  assert.ok(target.hp<hp);
  bot.hp=35;
  const before=dist(bot,MAP_CONFIG.fountains.red);
  assert.equal(decide().kind,'retreat');
  assert.ok(dist(bot,MAP_CONFIG.fountains.red)<before);
});

test('hidden champions do not guide aim, chase, or prevent recall',()=>{
  const {world,bot,target,decide,lane}=setup();
  lane();
  bot.cooldowns.Q=2;
  bot.attackCooldown=1;
  decide();
  world.elapsedTime+=.1;
  target.x=bot.x+401;
  bot.cooldowns.Q=0;
  bot.hp=40;
  assert.equal(decide().kind,'recall');
  assert.equal(bot.recallEnd,8.1);
});

test('Void Stone yields to turret danger and an incoming shot delays recall',()=>{
  const {world,bot,decide}=setup();
  const tower=world.structures.find(t=>t.id==='blue_outer_turret');
  Object.assign(bot,lanePoint(.41));
  const before=dist(bot,tower);
  world.voidStones.push({kind:'voidStone',id:'stone',team:'blue',alive:true,x:bot.x-60,y:bot.y,effects:[]});
  assert.equal(decide().kind,'retreat');
  assert.ok(dist(bot,tower)>before);
  Object.assign(bot,lanePoint(.5),{hp:45});
  world.projectiles.push({targetId:bot.id,team:'blue',damage:50});
  assert.equal(decide().kind,'retreat');
  assert.equal(bot.recallEnd,undefined);
  world.projectiles=[];
  assert.equal(decide().kind,'recall');
});

test('Reeva leads a moving W and reserves R until Toxin makes it worthwhile',()=>{
  const {world,bot,target,decide,lane}=setup('reeva');
  lane(270);
  bot.skillPoints=0;
  bot.attackCooldown=1;
  bot.ranks.R=1;
  decide();
  assert.equal(bot.cooldowns.R,0);
  world.elapsedTime+=.1;
  target.y+=12;
  bot.ranks.W=1;
  decide();
  assert.equal(bot.pendingAction.slot,'W');
  assert.ok(bot.pendingAction.payload.y>target.y);
  world.elapsedTime=bot.pendingAction.releaseAt;
  updateAbilityCasts(world);
  target.effects.push({type:'toxin',stacks:2,remaining:3});
  decide();
  assert.equal(bot.pendingAction.slot,'R');
});

test('Barnard protects and cleanses teammates without nearby enemies in 3v3',()=>{
  const {world,bot,decide,lane}=setup('barnard',true);
  lane(950);
  const ally=world.champions[4];
  Object.assign(ally,{x:bot.x+230,y:bot.y,hp:120});
  Object.assign(bot.ranks,{W:1,R:1});
  decide();
  assert.equal(bot.pendingAction.slot,'W');
  assert.equal(bot.pendingAction.payload.targetId,ally.id);
  world.elapsedTime=bot.pendingAction.releaseAt;
  updateAbilityCasts(world);
  assert.ok(ally.effects.some(e=>e.type==='wardArmor'));
  ally.effects.push({type:'root',remaining:1});
  decide();
  assert.ok(ally.effects.some(e=>e.type==='ccImmune'));
  assert.ok(!ally.effects.some(e=>e.type==='root'));
});

test('a first-contact skill waits for a clear line, while Barnard Q passes through minions',()=>{
  for(const champion of ['barnard',{...getChampionDef('freya'),
      ai:{skills:{Q:{purpose:'poke',collision:'first'}}}}]){
    const {world,bot,decide,lane}=setup(champion);
    lane();
    const m=createMinion('melee','blue');
    Object.assign(m,{x:bot.x+100,y:bot.y});
    world.minions.push(m);
    bot.attackCooldown=1;
    decide();
    if (champion!=='barnard') {
      assert.equal(bot.cooldowns.Q,0);
      m.alive=false;
      decide();
    }
    assert.equal(bot.pendingAction?.slot,'Q');
  }
});

test('3v3 defense follows recent damage, with fallback when evidence expires',()=>{
  for(const [type,age,item] of [['magic',5,'cloak'],['physical',5,'linen'],['magic',60,'linen']]){
    const {world,bot,decide}=setup(trainee,true);
    bot.inventory=['bow','crossbow'];
    dealDamage(world,world.champions[2],bot,200,type);
    world.elapsedTime+=age;
    decide();
    assert.equal(bot.inventory[2],item);
  }
});

test('only sell a starter at the fountain when the replacement can be bought',()=>{
  const {world,bot,decide}=setup();
  bot.inventory=['bow','crossbow','linen','cutlass','dagger','greatsword'];
  bot.gold=1;
  decide();
  assert.ok(bot.inventory.includes('bow'));
  bot.gold=4000;
  decide();
  assert.ok(!bot.inventory.includes('bow'));
  assert.ok(bot.inventory.some(key=>itemsByKey.get(key)?.tier===3));
  assert.equal(world.player.gold,500);
  assert.deepEqual(world.player.inventory,[]);
});

test('small changes in farm distance do not flip an approach or cancel its windup',()=>{
  const {world,bot,decide,lane}=setup();
  lane(900);
  const pair=[-1,1].map(sign=>Object.assign(createMinion('melee','blue'),
    {x:bot.x+sign*365,y:bot.y}));
  world.minions.push(...pair);
  const first=decide().targetId;
  world.elapsedTime+=.05;
  const other=pair.find(m=>m.id!==first);
  other.x=bot.x+340;
  assert.equal(decide().targetId,first);
  const chosen=world.findUnitById(first);
  chosen.x=bot.x-100;
  decide();
  const pending=bot.pendingAction;
  assert.equal(pending.targetId,first);
  Object.assign(other,{hp:1,x:bot.x+30});
  decide();
  assert.equal(bot.pendingAction,pending);
});

test('missing AI hints allow normal attacks but never speculative casts',()=>{
  const {bot,lane,decide}=setup({...trainee,ai:undefined});
  lane();
  assert.equal(decide().kind,'trade');
  assert.equal(bot.pendingAction.kind,'attack');
  assert.equal(bot.cooldowns.Q,0);
});

test('Barnard holds Cleanse for meaningful control and ignores an unsafe ally leap',()=>{
  const {world,bot,lane,decide}=setup('barnard',true);
  lane(900);
  const ally=world.champions[4];
  Object.assign(ally,{x:bot.x+280,y:bot.y,hp:60});
  ally.effects.push({type:'slow',pct:.1,remaining:.1});
  Object.assign(world.structures.find(t=>t.id==='blue_outer_turret'),{x:bot.x+580,y:bot.y});
  Object.assign(bot.ranks,{W:1,R:1});
  decide();
  assert.equal(bot.cooldowns.W,0);
  assert.equal(bot.cooldowns.R,0);
});

test('configured bots unlock all three basics by level three before maxing Q',()=>{
  for (const champion of ['reeva','barnard']) {
    const {bot,decide}=setup(champion);
    for (const level of [1,2,3]) {
      bot.level=level;
      bot.skillPoints=1;
      decide();
    }
    assert.deepEqual(bot.ranks,{Q:1,W:1,E:1,R:0});
  }
});
