import { TARGET_TYPES as T } from '../data/constants.js';
import { canCastAbility, clampTargetPoint } from './ability-system.js';
import { getAbilityValues } from './ability-values.js';
import { dist, normalize, segmentCircleEntry } from './math.js';
import { computeUnitStats, calculateMitigatedDamage } from './stats.js';
import { getMovementDestination } from './collision.js';
import { CONTROL_TYPES } from './status-effects.js';

const observations = new WeakMap();

// Only consecutive visible samples can contribute to a lead.
export function observe(bot, enemies, now) {
  const previous = observations.get(bot);
  const current = new Map();
  observations.set(bot,current);
  for (const unit of enemies) {
    const last = previous?.get(unit);
    const sample = {x:unit.x,y:unit.y,time:now,vx:0,vy:0};
    current.set(unit,sample);
    if (!last || now <= last.time || now-last.time > .5 || unit.kind === 'structure') continue;
    const delta = normalize(unit.x-last.x,unit.y-last.y);
    const speed = Math.min(delta.len/(now-last.time), computeUnitStats(unit).moveSpeed ?? 0);
    sample.vx = delta.x*speed;
    sample.vy = delta.y*speed;
  }
  return (unit,delay) => {
    const sample = current.get(unit);
    return {x:unit.x + sample.vx*delay, y:unit.y + sample.vy*delay};
  };
}

function clearShot(ctx, target, aim, ab, collision) {
  const {bot,enemies,predict} = ctx;
  const direction = normalize(aim.x-bot.x,aim.y-bot.y);
  const end = {x:bot.x+direction.x*ab.range,y:bot.y+direction.y*ab.range};
  const radius = ab.projectileRadius ?? 0;
  const hit = segmentCircleEntry(bot,end,aim,target.radius+radius);
  if (hit == null) return false;
  if (collision === 'pierce') return true;
  for (const other of enemies) {
    if (other === target || (collision === 'champions' && other.kind !== 'champion')) continue;
    const delay = (ab.castTime ?? 0) + (ab.projectileSpeed ? dist(bot,other)/ab.projectileSpeed : 0);
    const contact = segmentCircleEntry(bot,end,predict(other,delay),other.radius+radius);
    if (contact != null && contact <= hit) return false;
  }
  return true;
}

function supportAction(ctx, ab, rule) {
  const {bot,allies,unsafe,incoming} = ctx;
  let best;
  for (const ally of allies) {
    const self = ab.targetType === T.SELF;
    if (self ? dist(bot,ally) > (ab.radius ?? 0) :
        ab.targetType !== T.UNIT_ALLY_CHAMPION || ally === bot || dist(bot,ally)>ab.range) continue;
    if (rule.mobility && unsafe(getMovementDestination(ctx.world,bot,ally.x,ally.y))) continue;
    const missing = 1 - ally.hp/computeUnitStats(ally).maxHp;
    const controlled = ally.chainPull || ally.effects.some(e => CONTROL_TYPES.has(e.type) &&
      e.remaining > .18 && (e.type !== 'slow' || (e.pct >= .3 && e.remaining > .6)));
    const threatened = incoming(ally).length || ctx.rivals.some(e =>
      e.attackTargetId === ally.id || e.pendingAction?.targetId === ally.id ||
      dist(e,ally) <= computeUnitStats(e).attackRange);
    if (rule.purpose === 'cleanse' ? !controlled : missing < .3 && !threatened && !controlled) continue;
    const score = (rule.priority ?? 85) + missing*12 + (threatened ? 8 : 0) + (ally === bot && bot.retreating ? 45 : 0);
    if (!best || score > best.score) best = {score,target:ally,payload:self ? {} : {targetId:ally.id}};
  }
  return best;
}

function offensiveAction(ctx, ab, rule, target, values) {
  const {bot,stats,predict,unsafe} = ctx;
  const distance = dist(bot,target);
  const delay = (ab.castTime ?? 0) + (ab.projectileSpeed ? distance/ab.projectileSpeed : 0);
  const aim = predict(target,delay);
  let payload = {};
  let center;
  switch (ab.targetType) {
    case T.UNIT_ENEMY:
    case T.UNIT_ENEMY_CHAMPION:
      if (dist(bot,predict(target,ab.castTime ?? 0)) > ab.range) return;
      payload = {targetId:target.id};
      break;
    case T.DIRECTION:
      if (!ab.range || !['first','champions','pierce'].includes(rule.collision) ||
          !clearShot(ctx,target,aim,ab,rule.collision)) return;
      payload = aim;
      break;
    case T.POINT:
      center = clampTargetPoint(bot,aim,ab.range);
      if (rule.mobility) {
        center = getMovementDestination(ctx.world,bot,center.x,center.y);
        if (unsafe(center)) return;
      }
      if (rule.followUp === 'attack') {
        if (distance <= stats.attackRange || dist(center,aim)>stats.attackRange) return;
      } else if (!ab.radius || dist(center,aim)>ab.radius) return;
      payload = center;
      break;
    case T.SELF:
      center = bot;
      if (rule.purpose === 'empower' ? dist(bot,aim)>stats.attackRange :
          !ab.radius || dist(bot,aim)>ab.radius) return;
      break;
    default: return;
  }
  const effect = rule.stackEffect && target.effects.find(e=>e.type === rule.stackEffect && e.remaining > delay);
  const stacks = effect?.stacks ?? 0;
  const raw = values.damage + stacks*values.perStackDamage;
  const lethal = raw > 0 && ab.damageType &&
    calculateMitigatedDamage(raw,ab.damageType,computeUnitStats(target),stats) >= target.hp;
  if (rule.purpose === 'finish' && !lethal && !(rule.minStacks && stacks >= rule.minStacks)) return;
  const extraHits = center && ab.radius ? ctx.rivals.filter(other =>
    other !== target && dist(center,predict(other,delay)) <= ab.radius).length : 0;
  const score = (rule.priority ?? 65) + extraHits*8 + (lethal ? 40 : 0) - distance/150;
  return {score, target, payload, lethal};
}

export function skillChoices(ctx) {
  const {world,bot,stats,rivals} = ctx;
  const choices = [];
  for (const [slot,rule] of Object.entries(bot.def.ai?.skills ?? {})) {
    const ab = bot.def.abilities[slot];
    if (!ab || !bot.ranks[slot] || !rule || bot.cooldowns[slot] > 0) continue;
    const add = action => {
      if (action && canCastAbility(world,bot,slot,action.payload).ok) {
        choices.push({...action,slot,kind:rule.purpose});
      }
    };
    if (['protect','cleanse'].includes(rule.purpose)) {
      add(supportAction(ctx,ab,rule));
    } else if (rule.purpose === 'escape' && bot.retreating) {
      if (![T.POINT,T.DIRECTION].includes(ab.targetType) || !ab.range) continue;
      const point = clampTargetPoint(bot,ctx.home,ab.range);
      if (!ctx.unsafe(point)) add({score:125,payload:point});
    } else if (['poke','engage','finish','zone','empower'].includes(rule.purpose)) {
      const values = getAbilityValues(bot,slot,bot.ranks[slot],stats);
      for (const enemy of rivals) add(offensiveAction(ctx,ab,rule,enemy,values));
    }
  }
  return choices;
}
