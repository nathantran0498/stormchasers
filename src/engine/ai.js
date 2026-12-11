import { visibleTo, visionSources } from './vision.js';
/**
 * AI controllers for lane minions, turrets, and the enemy bot champion.
 */

import { playArinTrade } from './arin-ai.js';
import { getMovementDestination, steerAroundStructures } from './collision.js';
import { turretDamageAtLevel, TURRET_LOCK_SECONDS, MINION_AGGRO_RANGE, LANE_COMBAT_RANGE } from '../data/constants.js';
import { MAP_CONFIG, lanePoint } from '../data/map-config.js';
import { angleBetween, constrainToPlayableLane, dist, normalize } from './math.js';
import { itemsByKey } from '../data/equipment.js';
import { buyItem, canOpenShop, inventoryFull } from './equipment.js';
import { getAbilityValues } from './ability-values.js';
import { computeUnitStats, calculateMitigatedDamage } from './stats.js';
import { CONTROL_TYPES, actionBlocksMovement, cancelPendingAction, isActionLocked, isImmobilized, isUntargetable } from './status-effects.js';
import { canTargetUnit, tryBasicAttack } from './combat.js';
import { canCastAbility, canRankUpAbility, castAbility, rankUpAbility } from './ability-system.js';

export function updateMinionsAI(world, dt) {
  for (const m of world.minions) {
    if (!m.alive) continue;

    const stats = computeUnitStats(m);
    const forced = world.findUnitById(m.championAggroId);
    const defending = visibleTo(world,m.team,forced) && canTargetUnit(world, m, forced) && dist(m, forced) <= MINION_AGGRO_RANGE;
    if (!defending) m.championAggroId = null;
    // Re-evaluate priorities so an arriving minion immediately outranks a champion.
    const taunter=world.findUnitById(m.effects.find(e=>e.type==='taunt')?.sourceId);
    const target = taunter?.alive ? taunter : defending ? forced : findMinionTarget(world, m, LANE_COMBAT_RANGE);
    if (m.pendingAction?.kind === 'attack' && m.pendingAction.targetId !== target?.id) cancelPendingAction(m);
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

function findMinionTarget(world, minion, range) {
  const sources = visionSources(world,minion.team);
  const enemies = world.getEnemiesOf(minion.team).filter(
    (e) => dist(minion,e) <= range && canTargetUnit(world,minion,e) && visibleTo(world,minion.team,e,sources)
  );
  if (enemies.length === 0) return null;

  const minions = enemies.filter((e) => e.kind === 'minion' || e.kind==='voidStone');
  const structures = enemies.filter((e) => e.kind === 'structure');
  const champs = enemies.filter((e) => e.kind === 'champion');
  const candidates = minions.length ? minions : structures.length ? structures : champs;
  // Retain an equally ranked target so slight motion cannot restart every swing.
  return candidates.find(e => e.id === minion.attackTargetId) ?? closestTo(minion, candidates);
}

export function updateTurretsAI(world, dt) {
  for (const s of world.structures) {
    if (!s.alive || s.structureKind !== 'turret') continue;

    const allies = world.champions.filter(c => c.team === s.team);
    const averageLevel = allies.reduce((sum, c) => sum + c.level, 0) / (allies.length || 1);
    s.attackDamage = turretDamageAtLevel(averageLevel);

    const enemies = world.getEnemiesOf(s.team).filter(e =>
      (e.kind === 'minion' || e.kind === 'champion' || e.kind==='voidStone') && visibleTo(world,s.team,e) && canTargetUnit(world, s, e) && dist(s,e) <= s.attackRange);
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

const builds = {
  azzann:['amore','tome','orb','staff','brace'],
  lesley:['bow','crossbow','cutlass','dagger','greatsword'],
  ciara:['oak','cutlass','greatsword','crossbow'],
  verosa:['shield','watchplate','oathwall','cloak'],
  barnard:['shield','watchplate','oathwall','dewdrop','dawncenser'],
  antares:['shield','brace','cloak','charm','cutlass','tome'],
  arin: ['amore','tome','orb','staff','brace'],
  annalita: ['amore', 'tome', 'orb', 'staff', 'charm'],
  slayther: ['oak', 'brace', 'cutlass', 'greatsword', 'crossbow'],
  reeva: ['bow', 'crossbow', 'cutlass', 'dagger', 'greatsword'],
};

function nextPurchase(bot, rival) {
  if (inventoryFull(bot.inventory)) return null;
  const plan = [...builds[bot.championId]];
  const defense = ['annalita','arin'].includes(rival?.championId) ? 'cloak' : 'linen';
  if (bot.championId === 'arin') {
    const pressured = (bot.approachDamage ?? 0) >= computeUnitStats(bot).maxHp * .35;
    plan.splice(pressured ? 1 : 4, 0, defense);
  } else plan.splice(2, 0, defense);
  return itemsByKey.get(plan.find(key => !bot.inventory.includes(key)));
}

// Estimate a short finish and the time required to get back outside the turret.
function viableDive(world, bot, enemy, turret, stats) {
  if (!enemy || !turret || dist(bot, enemy) > stats.attackRange + 120) return false;
  const fountain = MAP_CONFIG.fountains[enemy.team];
  if (dist(enemy, fountain) <= fountain.radius) return false;
  const defender = computeUnitStats(enemy);
  const distance = dist(bot, enemy);
  const basic = calculateMitigatedDamage(stats.attackDamage, 'physical', defender, stats);
  let finisher = bot.attackCooldown <= .5 && basic >= enemy.hp ? 'attack' : null;
  for (const slot of ['Q', 'R']) {
    const ability = bot.def.abilities[slot];
    if (distance > (ability.range ?? ability.radius) ||
        !canCastAbility(world, bot, slot, {targetId: enemy.id}).ok) continue;
    const values = getAbilityValues(bot, slot);
    const execute = bot.championId === 'slayther' && slot === 'R' && enemy.hp < values.threshold;
    const raw = values.damage + values.perStackDamage * (enemy.effects.find(e => e.type === 'toxin')?.stacks ?? 0);
    const damage = calculateMitigatedDamage(raw, ability.damageType === 'magic' ? 'magic' : 'physical', defender, stats);
    if (execute || damage >= enemy.hp) {
      finisher = slot;
      break;
    }
  }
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

export function updateBotChampionsAI(world, dt) {
  for (const bot of world.champions) {
    if (bot.controllerId || bot.possession || bot.effects.some(e=>e.type==='taunt') || bot.isPlayer || !bot.alive || bot.recallEnd != null) continue;
    if (bot.championId==='barnard' && world.champions.some(ally=>ally.alive && ally.team===bot.team &&
        dist(bot,ally)<=bot.def.abilities.R.radius && ally.effects.some(e=>CONTROL_TYPES.has(e.type))) &&
        castAbility(world,bot,'R').ok) continue;
    if (actionBlocksMovement(bot)) continue;
    autoSpendSkillPoints(bot);
    const sources = visionSources(world,bot.team);
    const enemies = world.getEnemiesOf(bot.team).filter(e => visibleTo(world,bot.team,e,sources));
    const stone=enemies.find(e=>e.kind==='voidStone' && dist(bot,e)<450);
    if(stone){
      if(dist(bot,stone)<=computeUnitStats(bot).attackRange)tryBasicAttack(world,bot,stone);
      else moveUnitToward(bot,stone.x,stone.y,computeUnitStats(bot).moveSpeed,dt,null,world);
      continue;
    }
    const rival = closestTo(bot, enemies.filter(e => e.kind === 'champion' && canTargetUnit(world, bot, e)));
    const purchase = nextPurchase(bot, world.champions.find(c => c.team !== bot.team));
    const atBase = canOpenShop(world, bot);
    if (atBase && purchase && purchase.price <= bot.gold) buyItem(world, purchase.key, bot);

    const stats = computeUnitStats(bot);
    const hp = bot.hp / stats.maxHp, mana = stats.maxMana ? bot.mana / stats.maxMana : 1;
    const home = MAP_CONFIG.fountains[bot.team];
    const towardHome = (unit, offset) => {
      const dir = normalize(home.x - unit.x, home.y - unit.y);
      return {x: unit.x + dir.x * offset, y: unit.y + dir.y * offset};
    };
    const move = (point, face = null) => {
      if (!isImmobilized(bot)) moveUnitToward(bot, point.x, point.y, stats.moveSpeed, dt, face, world);
    };

    const towers = enemies.filter(e => e.structureKind === 'turret');
    const towerHere = towers.find(t => dist(t, bot) <= t.attackRange + 35);
    const enemyDistance = rival ? dist(bot, rival) : Infinity;
    const enemyTower = rival && towers.find(t => dist(t, rival) <= t.attackRange);
    const arin = bot.championId === 'arin';
    const dive = !arin && viableDive(world, bot, rival, enemyTower ?? towerHere, stats);
    const threatened = towerHere && (towerHere.attackTargetId === bot.id || !hasAlliedMinionInside(world, bot.team, towerHere));
    bot.retreating = hp < .25 || (bot.retreating && hp < .55) || Boolean(threatened && !dive);
    const hostiles = enemies.filter(e => e.kind === 'minion' && canTargetUnit(world,bot,e));
    const safeRecall = enemyDistance > 680 && !towerHere &&
      !hostiles.some(m => dist(m, bot) < 420) && !world.projectiles.some(p => p.targetId === bot.id);

    if (atBase && (hp < .9 || mana < .75)) continue;
    if (arin && !atBase && playArinTrade(world, bot, rival, stats, towers, move, hp < .25 || (bot.retreating && hp < .55))) continue;
    if (!atBase && (bot.retreating || mana < .14 ||
        (purchase && bot.gold >= purchase.price && safeRecall))) {
      if (safeRecall && dist(bot, home) > 550 && world.startRecall(bot)) continue;
      move(home);
      continue;
    }

    const friends = world.minions.filter(m => m.team === bot.team && m.alive);
    const localFriends = friends.filter(m => dist(m,bot) < 470);
    const pressure = hostiles.filter(m => dist(m,bot) < 400).length;
    const overextended = dist(bot,home) > dist(lanePoint(.5),home) + 180 && !localFriends.length;
    const favorable = !arin && rival && (dive || ((!overextended && !enemyTower && !towerHere) &&
      (enemyDistance <= stats.attackRange || localFriends.length > 0) &&
      pressure <= localFriends.length + 2 && (hp >= rival.hp / computeUnitStats(rival).maxHp - .16 || hp > .8)));
    const safeMinions = hostiles.filter(m => dist(m,bot) <= 650 &&
      !towers.some(t => dist(t,m) <= t.attackRange && !hasAlliedMinionInside(world,bot.team,t)));
    const killable = safeMinions.filter(m => dist(m,bot) <= stats.attackRange &&
      m.hp <= calculateMitigatedDamage(stats.attackDamage,'physical',computeUnitStats(m),stats));
    let target = overextended ? null : closestTo(bot, killable);
    const tradeRange = ['barnard','antares'].includes(bot.championId) ? bot.def.abilities.Q.range : stats.attackRange + 120;
    if (favorable && enemyDistance <= tradeRange && (dive || !target)) {
      if (dive && dive !== 'attack') {
        castAbility(world, bot, dive, { targetId: rival.id, x: rival.x, y: rival.y });
        continue;
      }
      if (!dive) tryBotAbilities(world, bot, rival, stats, enemyDistance);
      if (actionBlocksMovement(bot)) continue;
      target = rival;
    }
    if (!target && !overextended && pressure <= localFriends.length + 2) {
      target = closestTo(bot, safeMinions) ?? closestTo(bot, enemies.filter(e => e.kind === 'structure' &&
        dist(e,bot) < 700 && canTargetUnit(world,bot,e) && friends.some(m => dist(m,e) < 380)));
    }
    if (target) {
      const d = dist(bot,target);
      if (d > stats.attackRange) move(target);
      else {
        tryBasicAttack(world, bot, target);
        if (!actionBlocksMovement(bot) && bot.def.attackType === 'ranged' && rival &&
            enemyDistance < stats.attackRange * .58 && bot.attackCooldown > .25) {
          const away = normalize(bot.x-rival.x,bot.y-rival.y);
          move({x:bot.x+away.x*100,y:bot.y+away.y*100},rival);
        }
      }
      continue;
    }

    // Rally behind the leading allied wave, or defend on our side of mid.
    const front = friends.reduce((best,m) => !best || dist(home,m)>dist(home,best) ? m : best,null);
    const goal = towardHome(front ?? lanePoint(.5), bot.def.attackType === 'ranged' ? 165 : 100);
    const danger = towers.find(t => dist(t,goal) <= t.attackRange+50 && !hasAlliedMinionInside(world,bot.team,t));
    const anchor = danger ? towardHome(danger,danger.attackRange+110) : goal;
    if (dist(bot,anchor)>35) move(anchor);
  }
}

function autoSpendSkillPoints(bot) {
  const priority = ['R', 'Q', 'E', 'W'];
  while (bot.skillPoints > 0) {
    let spent = false;
    for (const slot of priority) {
      if (canRankUpAbility(bot, slot)) {
        rankUpAbility(bot, slot);
        spent = true;
        break;
      }
    }
    if (!spent) break;
  }
}

function tryBotAbilities(world, bot, enemyChamp, stats, distToEnemy) {
  if (bot.championId==='azzann'){
    if(distToEnemy<=325 && enemyChamp.hp<computeUnitStats(enemyChamp).maxHp*.45 && castAbility(world,bot,'R',{targetId:enemyChamp.id}).ok)return;
    if(distToEnemy<=215 && !bot.auraNext && bot.hp>stats.maxHp*.25 && castAbility(world,bot,'W').ok)return;
    if(distToEnemy<=300 && castAbility(world,bot,'E',enemyChamp).ok)return;
    if(distToEnemy>stats.attackRange && distToEnemy<=400)castAbility(world,bot,'Q',enemyChamp);
    return;
  }
  if (bot.championId==='lesley') {
    if (bot.barrage) return;
    if (distToEnemy < 180 && castAbility(world,bot,'R',{x:2*bot.x-enemyChamp.x,y:2*bot.y-enemyChamp.y}).ok) return;
    if (distToEnemy <= bot.def.abilities.Q.range && castAbility(world,bot,'Q',enemyChamp).ok) return;
    if (distToEnemy <= bot.def.abilities.E.range && castAbility(world,bot,'E',enemyChamp).ok) return;
    if (distToEnemy <= 550) castAbility(world,bot,'W');
    return;
  }
  if (bot.championId==='ciara') {
    const point={x:enemyChamp.x,y:enemyChamp.y};
    if(enemyChamp.pendingAction && distToEnemy<300 && castAbility(world,bot,'W',point).ok)return;
    if(distToEnemy<=160 && bot.hp<stats.maxHp*.65 && castAbility(world,bot,'R').ok)return;
    if(distToEnemy<=160 && castAbility(world,bot,'E').ok)return;
    if(distToEnemy<=bot.def.abilities.Q.range)castAbility(world,bot,'Q',point);
    return;
  }
  if (bot.championId === 'verosa') {
    if (distToEnemy<=155 && castAbility(world,bot,'Q',{targetId:enemyChamp.id}).ok) return;
    if (distToEnemy<=240 && castAbility(world,bot,'R').ok) return;
    if (distToEnemy<=225 && castAbility(world,bot,'E',{x:enemyChamp.x,y:enemyChamp.y}).ok) return;
    if (distToEnemy<=325) castAbility(world,bot,'W');
    return;
  }
  if (bot.championId === 'barnard') {
    const allies=world.champions.filter(c=>c.team===bot.team && c.alive && dist(c,bot)<=325);
    const point={x:enemyChamp.x,y:enemyChamp.y};
    if (distToEnemy<=425 && castAbility(world,bot,'Q',point).ok) return;
    const ally=allies.find(c=>c!==bot && c.hp<computeUnitStats(c).maxHp*.7);
    if (ally && castAbility(world,bot,'W',{targetId:ally.id}).ok) return;
    if (distToEnemy<=stats.attackRange+175) castAbility(world,bot,'E',point);
    return;
  }
  if (bot.championId === 'antares') {
    const kit = bot.def.abilities;
    if (distToEnemy<kit.R.radius && bot.hp < stats.maxHp*.75 && castAbility(world,bot,'E').ok) return;
    if (distToEnemy<=kit.R.radius && castAbility(world,bot,'R').ok) return;
    const point={x:enemyChamp.x,y:enemyChamp.y};
    if (distToEnemy<=kit.Q.range && castAbility(world,bot,'Q',point).ok) return;
    if (distToEnemy<=kit.W.range) castAbility(world,bot,'W',point);
    return;
  }
  if (bot.championId === 'annalita') {
    if (distToEnemy <= bot.def.abilities.R.range && canCastAbility(world, bot, 'R', { targetId: enemyChamp.id }).ok) {
      const enemyStats = computeUnitStats(enemyChamp);
      if (enemyChamp.hp / enemyStats.maxHp < 0.65) {
        castAbility(world, bot, 'R', { targetId: enemyChamp.id });
        return;
      }
    }
    if (enemyChamp.effects.some(e => e.type === 'frostbite' && e.isUnstable) && canCastAbility(world, bot, 'E', {targetId: enemyChamp.id}).ok) {
      castAbility(world, bot, 'E', {targetId: enemyChamp.id});
      return;
    }
    if (distToEnemy < stats.attackRange * .65 && distToEnemy <= bot.def.abilities.W.range && canCastAbility(world, bot, 'W', { x: enemyChamp.x, y: enemyChamp.y }).ok) {
      castAbility(world, bot, 'W', { x: enemyChamp.x, y: enemyChamp.y });
      return;
    }
    if (distToEnemy <= bot.def.abilities.Q.range && canCastAbility(world, bot, 'Q', { x: enemyChamp.x, y: enemyChamp.y }).ok) {
      castAbility(world, bot, 'Q', { x: enemyChamp.x, y: enemyChamp.y });
      return;
    }
    if (distToEnemy <= bot.def.abilities.E.range && canCastAbility(world, bot, 'E', { targetId: enemyChamp.id }).ok) {
      castAbility(world, bot, 'E', { targetId: enemyChamp.id });
    }
    return;
  }

  if (bot.championId === 'slayther') {
    const rRank = bot.ranks.R;
    if (rRank > 0 && canCastAbility(world, bot, 'R', { targetId: enemyChamp.id }).ok) {
      const threshold = getAbilityValues(bot,'R',rRank,stats).threshold;
      if (enemyChamp.hp < threshold) {
        castAbility(world, bot, 'R', { targetId: enemyChamp.id });
        return;
      }
    }
    if (distToEnemy <= bot.def.abilities.E.radius && canCastAbility(world, bot, 'E').ok) {
      castAbility(world, bot, 'E');
      return;
    }
    if (distToEnemy <= bot.def.abilities.Q.radius && canCastAbility(world, bot, 'Q').ok) {
      castAbility(world, bot, 'Q');
      return;
    }
    if (distToEnemy <= bot.def.abilities.W.attackRange && canCastAbility(world, bot, 'W').ok) {
      castAbility(world, bot, 'W');
    }
    return;
  }

  if (bot.championId === 'reeva') {
    if (distToEnemy <= bot.def.abilities.R.radius && canCastAbility(world, bot, 'R').ok) {
      const toxin = enemyChamp.effects.find((e) => e.type === 'toxin');
      const values = getAbilityValues(bot, 'R');
      const damage = calculateMitigatedDamage(values.damage + (toxin?.stacks ?? 0) * values.perStackDamage,
        'physical', computeUnitStats(enemyChamp), stats);
      if ((toxin && toxin.stacks >= 2) || enemyChamp.hp <= damage) {
        castAbility(world, bot, 'R');
        return;
      }
    }
    if (distToEnemy <= bot.def.abilities.Q.range && canCastAbility(world, bot, 'Q', { targetId: enemyChamp.id }).ok) {
      castAbility(world, bot, 'Q', { targetId: enemyChamp.id });
      return;
    }
    if (distToEnemy <= bot.def.abilities.W.range && canCastAbility(world, bot, 'W', { x: enemyChamp.x, y: enemyChamp.y }).ok) {
      castAbility(world, bot, 'W', { x: enemyChamp.x, y: enemyChamp.y });
      return;
    }
    if (distToEnemy <= stats.attackRange && canCastAbility(world, bot, 'E').ok) {
      castAbility(world, bot, 'E');
    }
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
