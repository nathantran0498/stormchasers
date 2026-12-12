import { getAbilityValues } from './ability-values.js';
import { canCastAbility, castAbility } from './ability-system.js';
import { computeUnitStats, calculateMitigatedDamage } from './stats.js';

// Closed list: a champion without AI hints never inherits speculative Q/R casts.
export const legacyProfiles = new Map([
  ['annalita', {}], ['slayther', {}], ['antares', {reach:'Q'}],
  ['lesley', {reach:'E'}], ['verosa', {}], ['ciara', {}], ['azzann', {}],
]);

export function legacyFinisher(world,bot,enemy,stats,defender,distance) {
  for (const slot of ['Q', 'R']) {
    const ability = bot.def.abilities[slot];
    if (distance > (ability.range ?? ability.radius) ||
        !canCastAbility(world, bot, slot, {targetId: enemy.id}).ok) continue;
    const values = getAbilityValues(bot, slot);
    const execute = bot.championId === 'slayther' && slot === 'R' && enemy.hp < values.threshold;
    const raw = values.damage;
    const damage = calculateMitigatedDamage(raw, ability.damageType === 'magic' ? 'magic' : 'physical', defender, stats);
    if (execute || damage >= enemy.hp) {
      return slot;
    }
  }
}

export function tryBotAbilities(world, bot, enemyChamp, stats, distToEnemy) {
  if (bot.championId==='azzann'){
    if(distToEnemy<=325 && enemyChamp.hp<computeUnitStats(enemyChamp).maxHp*.45 && castAbility(world,bot,'R',{targetId:enemyChamp.id}).ok)return;
    if(distToEnemy<=215 && !bot.auraNext && bot.hp>stats.maxHp*.25 && castAbility(world,bot,'W').ok)return;
    if(distToEnemy<=300 && castAbility(world,bot,'E',enemyChamp).ok)return;
    if(distToEnemy>stats.attackRange && distToEnemy<=400)castAbility(world,bot,'Q',enemyChamp);
    return;
  }
  if (bot.championId==='lesley') {
    if (distToEnemy < 180 && castAbility(world,bot,'R',{x:2*bot.x-enemyChamp.x,y:2*bot.y-enemyChamp.y}).ok) return;
    if (distToEnemy <= bot.def.abilities.Q.range && castAbility(world,bot,'Q',enemyChamp).ok) return;
    if (distToEnemy <= bot.def.abilities.E.range && castAbility(world,bot,'E',{targetId:enemyChamp.id}).ok) return;
    if (distToEnemy <= bot.def.abilities.W.radius) castAbility(world,bot,'W');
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

}
