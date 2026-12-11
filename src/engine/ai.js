/**
 * AI controllers for lane minions, turrets, and the enemy bot champion.
 */

import { getMovementDestination, steerAroundStructures } from './collision.js';
import { TEAMS, MINION_AGGRO_RANGE, LANE_COMBAT_RANGE } from '../data/constants.js';
import { MAP_CONFIG } from '../data/map-config.js';
import { angleBetween, constrainToPlayableLane, dist, normalize } from './math.js';
import { computeUnitStats } from './stats.js';
import { actionBlocksMovement, cancelPendingAction, isActionLocked, isImmobilized, isUntargetable } from './status-effects.js';
import { canTargetUnit, tryBasicAttack } from './combat.js';
import { canCastAbility, canRankUpAbility, castAbility, rankUpAbility } from './ability-system.js';

export function updateMinionsAI(world, dt) {
  for (const m of world.minions) {
    if (!m.alive) continue;

    const stats = computeUnitStats(m);
    const forced = world.findUnitById(m.championAggroId);
    const defending = canTargetUnit(world, m, forced) && dist(m, forced) <= MINION_AGGRO_RANGE;
    if (!defending) m.championAggroId = null;
    // Re-evaluate priorities so an arriving minion immediately outranks a champion.
    const target = defending ? forced : findMinionTarget(world, m, LANE_COMBAT_RANGE);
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
  const enemies = world.getEnemiesOf(minion.team).filter(
    (e) => canTargetUnit(world, minion, e) && dist(minion, e) <= range
  );
  if (enemies.length === 0) return null;

  const minions = enemies.filter((e) => e.kind === 'minion');
  const structures = enemies.filter((e) => e.kind === 'structure');
  const champs = enemies.filter((e) => e.kind === 'champion');
  const candidates = minions.length ? minions : structures.length ? structures : champs;
  // Retain an equally ranked target so slight motion cannot restart every swing.
  return candidates.find(e => e.id === minion.attackTargetId) ?? closestTo(minion, candidates);
}

export function updateTurretsAI(world, dt) {
  for (const s of world.structures) {
    if (!s.alive || s.structureKind !== 'turret') continue;

    if (s.forcedTargetTimer > 0) {
      s.forcedTargetTimer = Math.max(0, s.forcedTargetTimer - dt);
      if (s.forcedTargetTimer === 0) s.forcedTargetId = null;
    }

    let target = null;
    if (s.forcedTargetId) {
      const forced = world.findUnitById(s.forcedTargetId);
      if (canTargetUnit(world, s, forced) && dist(s, forced) <= s.attackRange) {
        target = forced;
      } else {
        s.forcedTargetId = null;
        s.forcedTargetTimer = 0;
      }
    }

    if (!target) {
      // Keep current target if still valid and in range
      const curr = world.findUnitById(s.attackTargetId);
      if (canTargetUnit(world, s, curr) && dist(s, curr) <= s.attackRange) {
        target = curr;
      } else {
        const inRange = world.getEnemiesOf(s.team).filter(
          (e) => canTargetUnit(world, s, e) && dist(s, e) <= s.attackRange
        );
        const enemyMinions = inRange.filter((e) => e.kind === 'minion');
        const enemyChamps = inRange.filter((e) => e.kind === 'champion');
        target =
          enemyMinions.length > 0
            ? closestTo(s, enemyMinions)
            : enemyChamps.length > 0
            ? closestTo(s, enemyChamps)
            : null;
      }
    }

    s.attackTargetId = target ? target.id : null;
    if (target) {
      tryBasicAttack(world, s, target);
    }
  }
}

export function updateBotChampionsAI(world, dt) {
  for (const bot of world.champions) {
    if (bot.isPlayer || !bot.alive) continue;
    if (actionBlocksMovement(bot)) continue;

    autoSpendSkillPoints(bot);

    const stats = computeUnitStats(bot);
    const hpRatio = bot.hp / stats.maxHp;
    const ownFountain = MAP_CONFIG.fountains[bot.team];

    // Check turret danger
    const enemyTurretTargetingMe = world.structures.some(
      (s) =>
        s.alive &&
        s.team !== bot.team &&
        s.structureKind === 'turret' &&
        (s.attackTargetId === bot.id ||
          (dist(s, bot) <= s.attackRange + 35 && !hasAlliedMinionInside(world, bot.team, s)))
    );

    const turretExitIsSafe = world.structures.every((structure) =>
      !structure.alive || structure.team === bot.team || structure.structureKind !== 'turret'
      || dist(structure, bot) > structure.attackRange + 150
      || (hasAlliedMinionInside(world, bot.team, structure) && structure.attackTargetId !== bot.id)
    );
    bot.retreating = hpRatio < 0.25 || enemyTurretTargetingMe
      || (Boolean(bot.retreating) && (hpRatio < 0.55 || !turretExitIsSafe));
    if (bot.retreating) {
      bot.attackTargetId = null;
      if (!isImmobilized(bot)) {
        moveUnitToward(bot, ownFountain.x, ownFountain.y, stats.moveSpeed, dt, null, world);
      }
      continue;
    }

    const enemyChamp = world.champions.find(
      (c) => c.team !== bot.team && canTargetUnit(world, bot, c)
    );
    const distToEnemyChamp = enemyChamp ? dist(bot, enemyChamp) : Infinity;

    // Try casting abilities on enemy champion when nearby
    if (enemyChamp && distToEnemyChamp < 760) {
      tryBotAbilities(world, bot, enemyChamp, stats, distToEnemyChamp);
      if (actionBlocksMovement(bot)) continue;
    }

    // Choose attack target (prioritize low-HP minions for last hitting, or enemy champion if close)
    const enemies = world.getEnemiesOf(bot.team).filter(
      (e) => canTargetUnit(world, bot, e) && dist(bot, e) <= 820
    );

    let target = null;
    if (enemyChamp && distToEnemyChamp <= Math.max(stats.attackRange + 150, 440)) {
      target = enemyChamp;
    } else if (enemies.length > 0) {
      const minions = enemies.filter((e) => e.kind === 'minion');
      const structures = enemies.filter((e) => e.kind === 'structure');
      if (minions.length > 0) {
        minions.sort((a, b) => a.hp - b.hp || dist(bot, a) - dist(bot, b));
        target = minions[0];
      } else if (structures.length > 0) {
        target = closestTo(bot, structures);
      } else {
        target = closestTo(bot, enemies);
      }
    }

    if (target) {
      const d = dist(bot, target);
      if (d <= stats.attackRange) {
        tryBasicAttack(world, bot, target);
        if (actionBlocksMovement(bot)) continue;
        // Ranged kiting slight step back if melee enemy is too close
        if (
          bot.def.attackType === 'ranged' &&
          target.kind === 'champion' &&
          d < stats.attackRange * 0.55 &&
          bot.attackCooldown > 0.25 &&
          !isImmobilized(bot)
        ) {
          const away = normalize(bot.x - target.x, bot.y - target.y);
          moveUnitToward(bot, bot.x + away.x * 120, bot.y + away.y * 120, stats.moveSpeed, dt, target, world);
        }
      } else if (!isImmobilized(bot)) {
        moveUnitToward(bot, target.x, target.y, stats.moveSpeed, dt, null, world);
      }
    } else if (!isImmobilized(bot)) {
      // Advance safely toward mid / enemy side behind wave
      const mid = { x: 1400, y: 1400 };
      const goal = bot.team === TEAMS.RED ? mid : mid;
      if (dist(bot, goal) > 120) {
        moveUnitToward(bot, goal.x, goal.y, stats.moveSpeed, dt, null, world);
      }
    }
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
  if (bot.championId === 'annalita') {
    if (distToEnemy <= bot.def.abilities.R.range && canCastAbility(world, bot, 'R', { targetId: enemyChamp.id }).ok) {
      const enemyStats = computeUnitStats(enemyChamp);
      if (enemyChamp.hp / enemyStats.maxHp < 0.65) {
        castAbility(world, bot, 'R', { targetId: enemyChamp.id });
        return;
      }
    }
    if (distToEnemy <= bot.def.abilities.W.range && canCastAbility(world, bot, 'W', { x: enemyChamp.x, y: enemyChamp.y }).ok) {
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
      const abR = bot.def.abilities.R;
      const threshold = abR.baseThreshold[rRank - 1] + abR.adRatio * stats.attackDamage;
      if (enemyChamp.hp < threshold * 1.05) {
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
      if ((toxin && toxin.stacks >= 2) || enemyChamp.hp < 320) {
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
