import { botProfile } from './bot-profile.js';
import { observe, skillChoices } from './bot-actions.js';
import { visibleTo, visionSources } from './vision.js';
/**
 * AI controllers for lane minions, turrets, and the enemy bot champion.
 */

import { playArinTrade } from './arin-ai.js';
import { getMovementDestination, steerAroundStructures } from './collision.js';
import { turretDamageAtLevel, TURRET_LOCK_SECONDS, MINION_AGGRO_RANGE, LANE_COMBAT_RANGE } from '../data/constants.js';
import { MAP_CONFIG, lanePoint } from '../data/map-config.js';
import { angleBetween, constrainToPlayableLane, dist, distSq, normalize } from './math.js';
import { planPurchase, makePurchase } from './bot-shop.js';
import { itemsByKey } from '../data/equipment.js';
import { buyItem, canOpenShop } from './equipment.js';
import { legacyProfiles, legacyFinisher, tryBotAbilities } from './legacy-bot-skills.js';
import { computeUnitStats, calculateMitigatedDamage } from './stats.js';
import { actionBlocksMovement, isActionLocked, isImmobilized, isUntargetable } from './status-effects.js';
import { canTargetUnit, tryBasicAttack, usePotion } from './combat.js';
import { canCastAbility, canRankUpAbility, castAbility, rankUpAbility } from './ability-system.js';

export function fleeInTerror(world,unit,stats,dt) {
  const fear=unit.effects.find(e=>e.type==='fear');
  if(!fear) return false;
  const source=world.findUnitById(fear.sourceId);
  if(source && !isImmobilized(unit)){
    const angle=angleBetween(source,unit);
    moveUnitToward(unit,unit.x+100*Math.cos(angle),unit.y+100*Math.sin(angle),stats.moveSpeed,dt,null,world);
  }
  return true;
}

export function updateMinionsAI(world, dt) {
  // Movement and windups don't change team membership during this phase.
  // Keep live references so later units still see earlier movement.
  const teams = new Map();
  for (const m of world.minions) {
    if (!m.alive) continue;

    const stats = computeUnitStats(m);
    if(fleeInTerror(world,m,stats,dt)) continue;
    if (!teams.has(m.team)) teams.set(m.team,{
      sources: visionSources(world,m.team), enemies: world.getEnemiesOf(m.team)
    });
    const view = teams.get(m.team);
    const forced = world.findUnitById(m.championAggroId);
    const defending = visibleTo(world,m.team,forced,view.sources) && canTargetUnit(world, m, forced) && dist(m, forced) <= MINION_AGGRO_RANGE;
    if (!defending) m.championAggroId = null;
    // Retarget the next attack without cancelling a committed swing when the target leaves sight.
    const taunter=world.findUnitById(m.effects.find(e=>e.type==='taunt')?.sourceId);
    const target = taunter?.alive ? taunter : defending ? forced : findMinionTarget(world, m, LANE_COMBAT_RANGE,view);
    m.attackTargetId = target?.id ?? null;
    if (isActionLocked(m)) continue;

    if (target) {
      const d = dist(m, target);
      if (d <= stats.attackRange + target.radius * 0.45) {
        tryBasicAttack(world, m, target);
      } else if (!isImmobilized(m)) {
        moveUnitToward(m, target.x, target.y, stats.moveSpeed, dt, null, world);
      }
      continue;
    }

    // March along lane waypoints
    if (!isImmobilized(m)) {
      const waypoints = MAP_CONFIG.laneWaypoints[m.team];
      const wp = waypoints[Math.min(m.waypointIndex, waypoints.length - 1)];
      if (dist(m, wp) < 85 && m.waypointIndex < waypoints.length - 1) {
        m.waypointIndex += 1;
      }
      const nextWp = waypoints[Math.min(m.waypointIndex, waypoints.length - 1)];
      moveUnitToward(m, nextWp.x, nextWp.y, stats.moveSpeed, dt, null, world);
    }
  }
}

function findMinionTarget(world, minion, range, {sources,enemies}) {
  let target = null, bestRank = Infinity, bestDistance = Infinity;
  for (const enemy of enemies) {
    const rank = enemy.kind==='champion' ? 2 : enemy.kind==='structure' ? 1 : 0;
    if (rank>bestRank) continue;
    const distance = distSq(minion,enemy);
    if (distance>range*range || !canTargetUnit(world,minion,enemy) ||
        !visibleTo(world,minion.team,enemy,sources)) continue;
    // Retain the current target within its priority class.
    const score = enemy.id===minion.attackTargetId ? -1 : distance;
    if (rank<bestRank || score<bestDistance) {
      target=enemy;
      bestRank=rank;
      bestDistance=score;
    }
  }
  return target;
}

export function updateTurretsAI(world, dt) {
  for (const s of world.structures) {
    if (!s.alive || s.structureKind !== 'turret') continue;

    const allies = world.champions.filter(c => c.team === s.team);
    const averageLevel = allies.reduce((sum, c) => sum + c.level, 0) / (allies.length || 1);
    s.attackDamage = turretDamageAtLevel(averageLevel);

    const sources = visionSources(world,s.team);
    const enemies = world.getEnemiesOf(s.team).filter(e =>
      (e.kind === 'minion' || e.kind === 'champion' || e.kind==='voidStone') && distSq(s,e) <= s.attackRange**2 && visibleTo(world,s.team,e,sources) && canTargetUnit(world, s, e));
    const forced = enemies.find(e => e.id === s.forcedTargetId);
    if (!forced) s.forcedTargetId = null;
    const current = enemies.find(e => e.id === s.attackTargetId);
    const target = forced ?? current ?? closestTo(s, enemies.filter(e => e.kind === 'minion')) ?? closestTo(s, enemies);
    const championId = target?.kind === 'champion' ? target.id : null;
    if (s.lockChampionId !== championId) {
      s.lockChampionId = championId;
      s.lockReadyAt = championId ? world.elapsedTime + TURRET_LOCK_SECONDS : 0;
      s.consecutiveShots = 0;
    }
    s.attackTargetId = target?.id ?? null;
    if (target && (!championId || world.elapsedTime + 1e-9 >= s.lockReadyAt)) {
      tryBasicAttack(world, s, target);
    }
  }
}

// Estimate a short finish and the time required to get back outside the turret.
function viableDive(world, bot, enemy, turret, stats, legacy, lethal) {
  if (!enemy || !turret || dist(bot, enemy) > stats.attackRange + 120) return false;
  const fountain = MAP_CONFIG.fountains[enemy.team];
  if (dist(enemy, fountain) <= fountain.radius) return false;
  const defender = computeUnitStats(enemy);
  const distance = dist(bot, enemy);
  const basic = calculateMitigatedDamage(stats.attackDamage, 'physical', defender, stats);
  let finisher = bot.attackCooldown <= .5 && basic >= enemy.hp ? 'attack' : null;
  if (lethal) finisher = lethal.slot;
  if (legacy) finisher = legacyFinisher(world,bot,enemy,stats,defender,distance) ?? finisher;
  if (!finisher) return false;
  const retreatDistance = Math.max(0, turret.attackRange - dist(turret, bot)) + Math.max(0, distance - stats.attackRange);
  const shots = Math.ceil((.8 + retreatDistance / stats.moveSpeed) * turret.attackSpeed);
  let incoming = calculateMitigatedDamage(defender.attackDamage, 'physical', stats, defender);
  for (let i = 0; i < shots; i++) {
    const streak = turret.lockChampionId === bot.id ? turret.consecutiveShots : 0;
    incoming += calculateMitigatedDamage(turret.attackDamage * (1 + .35 * Math.min(6, streak + i)), 'physical', stats);
  }
  return bot.hp - incoming > stats.maxHp * .22 && finisher;
}

const commitments = new WeakMap();
const lanePlans = new WeakMap();
const lastPotionBuy = new WeakMap();

// Requote at the fountain, but only twice per second while considering a recall.
function shoppingPlan(world,bot,atBase) {
  const now = world.elapsedTime;
  if (atBase) {
    lanePlans.delete(bot);
    return planPurchase(bot,now);
  }
  if (bot.gold<300) return null;
  const cached = lanePlans.get(bot);
  if (cached?.until>now) return cached.plan;
  const plan = planPurchase(bot,now);
  lanePlans.set(bot,{plan,until:now+.5});
  return plan;
}

function selectAction(world, bot, choices) {
  const previous = commitments.get(bot);
  // A small score lead is not enough to switch an action still valid this tick.
  const best = choices.reduce((a,b) => a.score >= b.score ? a : b);
  const prior = previous?.until > world.elapsedTime && choices.find(option =>
    option.kind === previous.kind && option.target?.id === previous.id && option.slot === previous.slot);
  if (prior && prior.score + 6 >= best.score) return prior;
  commitments.set(bot,{kind:best.kind,id:best.target?.id,slot:best.slot,until:world.elapsedTime+.35});
  return best;
}

function perception(world,bot) {
  const sources = visionSources(world,bot.team);
  const enemies = world.getEnemiesOf(bot.team).filter(e =>
    visibleTo(world,bot.team,e,sources) && canTargetUnit(world,bot,e));
  const rivals = enemies.filter(e => e.kind === 'champion');
  const allies = world.champions.filter(c => c.team === bot.team && c.alive && !c.possession);
  const hostiles = enemies.filter(e => e.kind === 'minion');
  const friends = world.minions.filter(m => m.alive && m.team === bot.team);
  // Protected turrets still threaten the lane.
  const towers = world.structures.filter(t => t.alive && t.team !== bot.team && t.structureKind === 'turret');
  const unsafe = point => towers.some(t => dist(t,point) <= t.attackRange);
  const incoming = ally => world.projectiles.filter(p => p.alive !== false && p.targetId === ally.id && p.team !== bot.team);
  return {world,bot,enemies,rivals,allies,hostiles,friends,towers,unsafe,incoming,
    home:MAP_CONFIG.fountains[bot.team],predict:observe(bot,enemies,world.elapsedTime)};
}

// Use only team composition and visible threats for the opening formation.
function openingPosition(world,bot,home,hp) {
  if (world.waveCount || world.champions.length<6) return;
  const team = world.champions.filter(c=>c.team===bot.team && !c.isPlayer);
  const scout = team.reduce((a,b)=>botProfile(a.def).scoutScore>=botProfile(b.def).scoutScore?a:b);
  const center = lanePoint(.5);
  const outer = closestTo(center,world.structures.filter(s=>s.alive && s.team===bot.team && s.structureKind==='turret'));
  if (!outer) return;
  const dir = normalize(home.x-center.x,home.y-center.y);
  if (bot===scout) {
    const cycle = world.elapsedTime%6;
    const back = cycle>=3.6 || hp<.62;
    const offset = back ? 420 : 65;
    return {kind:back?'reset-spacing':'scout',score:back?79:20,
      point:{x:center.x+dir.x*offset,y:center.y+dir.y*offset}};
  }
  const side = team.filter(c=>c!==scout).indexOf(bot)===0 ? 100 : -100;
  return {kind:'guard-turret',score:22,
    point:{x:outer.x-dir.x*90+dir.y*side,y:outer.y-dir.y*90-dir.x*side}};
}

export function updateBotChampionsAI(world, dt) {
  for (const bot of world.champions) {
    if (world.phase !== 'playing' || bot.controllerId || bot.possession || bot.effects.some(e=>e.type==='taunt'||e.type==='fear') ||
        bot.isPlayer || !bot.alive || bot.recallEnd != null) continue;
    const ctx = perception(world,bot);
    const {home,enemies,rivals,hostiles,friends,towers,incoming,unsafe} = ctx;
    const atBase = canOpenShop(world,bot);
    autoSpendSkillPoints(bot);
    const purchase = shoppingPlan(world,bot,atBase);
    if (atBase && makePurchase(world,bot,purchase)) {
      world.onBotDecision?.(bot,{kind:'purchase',...purchase});
      // Stay in the shop for another tick when more pieces are affordable.
      continue;
    }
    const potionCost=itemsByKey.get('potion').price;
    if (atBase && bot.gold>=potionCost && bot.inventory.filter(Boolean).length<5 &&
        world.elapsedTime-(lastPotionBuy.get(bot) ?? -Infinity)>=120 &&
        bot.inventory.some(Boolean) && !bot.inventory.includes('potion') &&
        purchase && purchase.cost-bot.gold>100 && buyItem(world,'potion',bot)) {
      lastPotionBuy.set(bot,world.elapsedTime);
      world.onBotDecision?.(bot,{kind:'purchase',key:'potion',cost:potionCost});
    }
    const stats = computeUnitStats(bot);
    ctx.stats = stats;
    let hp = bot.hp/stats.maxHp;
    const mana = stats.maxMana ? bot.mana/stats.maxMana : 1;
    const closest = closestTo(bot,rivals);
    const prior = commitments.get(bot);
    const focus = prior?.until > world.elapsedTime && rivals.find(c => c.id === prior.id);
    const rival = focus && dist(bot,focus) <= dist(bot,closest)+30 ? focus : closest;
    const enemyDistance = rival ? dist(bot,rival) : Infinity;
    const towerHere = towers.find(t => dist(t,bot) <= t.attackRange+35);
    const threatened = towerHere && (towerHere.attackTargetId === bot.id ||
      !hasAlliedMinionInside(world,bot.team,towerHere));
    const shots = incoming(bot);
    const incomingDamage = shots.reduce((sum,p) => sum + calculateMitigatedDamage(
      p.damage ?? p.normalDamage ?? 0,p.damageType ?? 'physical',stats),0);
    const potion = bot.inventory.indexOf('potion');
    if (!atBase && potion>=0 && hp<.72 && stats.maxHp-bot.hp>=150 &&
        (hp<.5 || shots.length || hostiles.length || rival) &&
        usePotion(world,potion,bot)) {
      hp=bot.hp/stats.maxHp;
      world.onBotDecision?.(bot,{kind:'potion',hp});
    }
    const wounded = (bot.hp-incomingDamage)/stats.maxHp < .25 || (bot.retreating && hp < .55);
    bot.retreating = wounded || Boolean(threatened);
    const spells = skillChoices(ctx);
    const cleanse = spells.find(s => s.kind === 'cleanse');
    if (cleanse && castAbility(world,bot,cleanse.slot,cleanse.payload).ok) {
      world.onBotDecision?.(bot,{kind:'cleanse',slot:cleanse.slot,targetId:cleanse.target.id});
      continue;
    }
    if (actionBlocksMovement(bot)) continue;
    const move = (point, face = null) => {
      if (!isImmobilized(bot)) moveUnitToward(bot,point.x,point.y,stats.moveSpeed,dt,face,world);
    };
    const towardHome = (unit,offset) => {
      const dir = normalize(home.x-unit.x,home.y-unit.y);
      return {x:unit.x+dir.x*offset,y:unit.y+dir.y*offset};
    };
    if (atBase && (hp < .9 || mana < .75)) continue;
    const arin = bot.def.ai?.strategy === 'shadow';
    if (arin && !atBase && playArinTrade(world,bot,rival,stats,towers,move,wounded,enemies)) continue;

    const localFriends = friends.filter(m => dist(m,bot)<470);
    const pressure = hostiles.filter(m => dist(m,bot)<400).length;
    const overextended = dist(bot,home)>dist(lanePoint(.5),home)+180 && !localFriends.length;
    const safeRecall = (!closest || dist(bot,closest)>680) && !towerHere && !shots.length && !hostiles.some(m=>dist(m,bot)<420);
    const affordable = purchase && bot.gold>=purchase.cost;
    const completion = affordable && itemsByKey.get(purchase.key).tier===3;
    const shouldShop = safeRecall && affordable && (completion || bot.gold>=950 || hp<.55 || mana<.35);
    const opening = openingPosition(world,bot,home,hp);
    const choices = [];
    const tower = towers.find(t => rival && dist(t,rival)<=t.attackRange) ?? towerHere;
    const legacy = !bot.def.ai?.skills && legacyProfiles.get(bot.championId);
    const lethal = spells.find(s => s.lethal && s.target === rival);
    const dive = !arin && !wounded && rivals.length === 1 && !shots.length &&
      viableDive(world,bot,rival,tower,stats,legacy,lethal);
    if (dive) {
      bot.retreating = false;
      choices.push({kind:'dive',score:110,target:rival,slot:dive==='attack'?null:dive,
        payload:lethal?.payload ?? {targetId:rival.id,x:rival.x,y:rival.y}});
    }

    const withdraw = !atBase && (bot.retreating || mana < .14);
    if (withdraw || (!atBase && shouldShop)) {
      const recall = safeRecall && dist(bot,home)>550;
      choices.push({kind:recall?'recall':'retreat',score:withdraw?120:completion?71:60,point:home});
    }
    if (!atBase && !withdraw && !safeRecall && affordable && (completion || bot.gold>=1400)) {
      choices.push({kind:'reset-to-shop',score:70,point:home});
    }
    const safeWave = !overextended && pressure <= localFriends.length+2;
    const nearbyThreats = rivals.filter(e => dist(bot,e) <= computeUnitStats(e).attackRange+60).length;
    const backup = ctx.allies.filter(ally => dist(bot,ally) <= 400).length;
    const outnumbered = nearbyThreats > backup;
    const prepareLastHit = botProfile(bot.def).farmFirst && hostiles.some(m=>
      dist(bot,m)<=stats.attackRange+75 && m.hp<=stats.attackDamage*2);
    const farming = pressure>0 && (prepareLastHit || hp<.66 || mana<.38 || outnumbered ||
      (purchase && !affordable && purchase.cost-bot.gold<=100));
    if (opening && !withdraw && !shouldShop) choices.push(opening);
    for (const spell of spells) {
      if (spell.kind === 'escape') {
        if (withdraw && !safeRecall) choices.push(spell);
      } else if (spell.kind === 'protect') {
        if (!withdraw || spell.target === bot) choices.push(spell);
      } else if (!withdraw && !towerHere && safeWave && !unsafe(spell.target) &&
          (spell.lethal || hp > .45) && !(outnumbered && spell.kind === 'engage')) {
        if (!farming || spell.lethal || spell.kind==='finish') choices.push(spell);
      }
    }

    if (safeWave && !withdraw) {
      for (const minion of hostiles) {
        const range = dist(bot,minion);
        if (range>650 || towers.some(t=>dist(t,minion)<=t.attackRange && !hasAlliedMinionInside(world,bot.team,t))) continue;
        const damage = calculateMitigatedDamage(stats.attackDamage,'physical',computeUnitStats(minion),stats);
        const lastHit = minion.hp <= damage && range <= stats.attackRange;
        choices.push({kind:lastHit?'last-hit':'farm',target:minion,score:(lastHit?86:farming?63:40)-range/100});
      }
      for (const stone of enemies.filter(e=>e.kind==='voidStone')) {
        if (!outnumbered && !shots.length && dist(bot,stone)<450 && !unsafe(stone) && !towerHere && hp>.45 &&
            !rivals.some(e=>dist(e,stone)<=computeUnitStats(e).attackRange)) {
          choices.push({kind:'stone',target:stone,score:71});
        }
      }
      for (const structure of enemies.filter(e=>e.kind==='structure')) {
        if (dist(bot,structure)<700 && friends.some(m=>dist(m,structure)<380)) {
          choices.push({kind:'push',target:structure,score:30});
        }
      }
      const pokeRange = legacy && bot.def.attackType==='ranged' && bot.cooldowns.Q<=0
        ? bot.def.abilities.Q.range ?? 0 : 0;
      const tradeRange = Math.max(pokeRange,legacy?.reach ? bot.def.abilities[legacy.reach].range : stats.attackRange+120);
      if (!arin && rival && !tower && enemyDistance<=tradeRange &&
          (enemyDistance<=stats.attackRange || enemyDistance<=pokeRange || localFriends.length) &&
          (hp >= rival.hp/computeUnitStats(rival).maxHp-.16 || hp>.8)) {
        choices.push({kind:'trade',target:rival,score:56-pressure*2});
      }
    }
    if (bot.def.attackType==='ranged' && rival && enemyDistance<stats.attackRange*.58 && bot.attackCooldown>.25) {
      const away = normalize(bot.x-rival.x,bot.y-rival.y);
      const point = {x:bot.x+away.x*100,y:bot.y+away.y*100};
      choices.push({kind:'kite',score:74,point:unsafe(point)?home:point,target:rival});
    }
    if (outnumbered && !atBase) {
      choices.push({kind:'disengage',score:77,point:home});
    }
    const front = friends.reduce((best,m)=>!best || dist(home,m)>dist(home,best)?m:best,null);
    let goal = towardHome(front ?? lanePoint(.5),bot.def.attackType==='ranged'?165:100);
    if (front && world.champions.length>=6) {
      const outer = closestTo(lanePoint(.5),world.structures.filter(s=>s.alive && s.team===bot.team && s.structureKind==='turret'));
      if (outer && dist(home,goal)<dist(home,outer)) goal=towardHome(outer,-90);
    }
    const danger = towers.find(t=>dist(t,goal)<=t.attackRange+50 && !hasAlliedMinionInside(world,bot.team,t));
    const anchor = danger ? towardHome(danger,danger.attackRange+110) : goal;
    choices.push({kind:'position',point:anchor,score:pressure>localFriends.length+2?45:15});

    const action = selectAction(world,bot,choices);
    const {kind,target,slot,payload,point} = action;
    world.onBotDecision?.(bot,{kind,slot,targetId:target?.id,score:action.score,hp,pressure,nearbyThreats,backup,incomingDamage,threatened:Boolean(threatened)});
    if (slot) {
      if (canCastAbility(world,bot,slot,payload).ok) castAbility(world,bot,slot,payload);
    } else if (point) {
      if (kind==='recall' && world.startRecall(bot)) continue;
      if (opening && kind===opening.kind && dist(bot,point)<18) continue;
      if (kind!=='position' || dist(bot,point)>35) move(point,kind==='kite'?target:null);
    } else {
      if (kind==='trade' && legacy) tryBotAbilities(world,bot,target,stats,dist(bot,target));
      if (actionBlocksMovement(bot)) continue;
      if (dist(bot,target)>stats.attackRange) move(target);
      else tryBasicAttack(world,bot,target);
    }
  }
}

function autoSpendSkillPoints(bot) {
  const skills = bot.def.ai?.skills;
  while (bot.skillPoints > 0) {
    const basics = ['Q','E','W'];
    // Unlock the configured tools before investing more ranks in damage.
    const unlearned = basics.filter(slot => skills?.[slot] && !bot.ranks[slot]);
    const priority = ['R', ...unlearned, ...basics];
    const next = priority.find(slot => canRankUpAbility(bot,slot));
    if (!next || !rankUpAbility(bot,next)) break;
  }
}

function hasAlliedMinionInside(world, team, turret) {
  return world.minions.some(
    (m) => m.alive && m.team === team && !isUntargetable(m) && dist(m, turret) <= turret.attackRange
  );
}

function closestTo(source, list) {
  if (!list.length) return null;
  let best = list[0];
  let bestDist = dist(source, best);
  for (let i = 1; i < list.length; i += 1) {
    const d = dist(source, list[i]);
    if (d < bestDist) {
      best = list[i];
      bestDist = d;
    }
  }
  return best;
}

export function moveUnitToward(unit, tx, ty, speed, dt, faceTarget = null, world = null) {
  const goal = world ? getMovementDestination(world, unit, tx, ty) : { x: tx, y: ty };
  if (dist(unit, goal) < 2) return true;
  const heading = world ? steerAroundStructures(world, unit, goal) : goal;
  const dx = heading.x - unit.x;
  const dy = heading.y - unit.y;
  const d = Math.hypot(dx, dy);
  if (d < 2) return true;

  if (world && unit.runes?.active.rescue && world.champions.some(ally =>
    ally!==unit && ally.alive && ally.team===unit.team && ally.hp<.4*computeUnitStats(ally).maxHp &&
    (ally.x-unit.x)*dx+(ally.y-unit.y)*dy > .5*d*dist(unit,ally))) speed+=15;
  const step = Math.min(d, speed * dt);
  const nextPos = constrainToPlayableLane(
    unit.x + (dx / d) * step,
    unit.y + (dy / d) * step,
    unit.radius
  );
  const movedX = nextPos.x - unit.x;
  const movedY = nextPos.y - unit.y;
  if (faceTarget) {
    unit.facing = angleBetween(nextPos, faceTarget);
  } else if (Math.hypot(movedX, movedY) > 0.01) {
    unit.facing = Math.atan2(movedY, movedX);
  }
  unit.x = nextPos.x;
  unit.y = nextPos.y;
  return dist(unit, goal) <= 2;
}
