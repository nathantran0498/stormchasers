import { finishLastStand } from './butch.js';
import { createFountainDefenses, updateFountainDefenses } from './fountain.js';
import { chooseBotRunes } from './bot-runes.js';
import { equipRunes, updateRunes } from './runes.js';
import { updateAscension } from './lucius.js';
import { visibleTo } from '../engine/vision.js';
import { updateVoid } from './azzann.js';
import { shotRange } from './lesley.js';
import { updateMeiko } from './meiko.js';
import { updateFencing, updateDuetBoundaries } from './ciara.js';
import { canOpenShop } from './equipment.js';
import { updateEquipmentRecovery } from './combat.js';
/**
 * Core simulation world container and fixed-timestep update loop.
 * Pure gameplay logic — no DOM, Canvas, or browser APIs.
 */

import { resolveBodyCollisions } from './collision.js';
import { announceMatch, createAnnouncerState, updateAnnouncer } from './announcer.js';
import { LEVELING, RESPAWN, TEAMS } from '../data/constants.js';
import { MAP_CONFIG } from '../data/map-config.js';
import { MINION_WAVE_CONFIG } from '../data/minions-data.js';
import { getChampionDef } from '../data/champions/index.js';
import { dist } from './math.js';
import { computeUnitStats } from './stats.js';
import { actionBlocksMovement, cancelPendingAction, isActionLocked, isImmobilized, updateUnitEffects } from './status-effects.js';
import {
  createChampion,
  createMinion,
  createStructure,
  resetEntityIds,
} from './entities.js';
import {
  canTargetUnit,
  dealDamage,
  grantXp,
  healUnit,
  tryBasicAttack,
  updateBasicAttackWindups,
  updateProjectiles,
} from './combat.js';
import { updateRitualMotion } from './barnard.js';
import { updateTempleMotion } from './antares.js';
import { updateArinShadows } from './arin.js';
import { updateAbilityCasts, onAbilityProjectileHit, updateChampionLeaps, updateZones } from './ability-system.js';
import {
  fleeInTerror, moveUnitToward,
  updateBotChampionsAI,
  updateMinionsAI,
  updateTurretsAI,
} from './ai.js';

export class GameWorld {
  constructor({ playerChampionId, enemyChampionId, allies = [], opponents = [], runes }) {
    resetEntityIds();

    this.phase = 'playing'; // 'playing' | 'ended'
    this.winner = null;
    this.elapsedTime = 0;

    this.champions = [];
    this.minions = [];
    this.structures = [];
    this.projectiles = [];
    this.zones = [];
    this.vfx = [];
    this.feed = [];
    this.announcer = createAnnouncerState();
    announceMatch(this, `Welcome summoners to ${MAP_CONFIG.name}!`);
    this.selectedTargetId = null;

    // Spawn structures (2 turrets + 1 nexus per team)
    for (const cfg of MAP_CONFIG.structures) {
      this.structures.push(createStructure(cfg));
    }

    // Spawn Player (Blue Team) and Enemy Bot (Red Team)
    const playerDef = getChampionDef(playerChampionId);
    const botDef = getChampionDef(enemyChampionId);

    this.player = createChampion(playerDef, TEAMS.BLUE, true);
    this.enemyBot = createChampion(botDef, TEAMS.RED, false);
    this.champions.push(this.player, this.enemyBot);

    for (const [team, picks] of [[TEAMS.BLUE, allies], [TEAMS.RED, opponents]]) {
      picks.forEach((id, index) => {
        const bot = createChampion(getChampionDef(id), team, false);
        bot.spawnY += index === 0 ? -48 : 48;
        bot.y = bot.spawnY;
        this.champions.push(bot);
      });
    }

    // Headless scenarios and older saves can still opt out of the draft.
    if (runes) {
      for (const c of this.champions) {
        const teammates = this.champions.filter(a=>a!==c && a.team===c.team);
        equipRunes(c,c.isPlayer ? runes : chooseBotRunes(c.def,teammates.map(a=>a.def)));
      }
    }

    // Wave spawner state
    this.nextWaveTime = MINION_WAVE_CONFIG.initialDelay;
    this.fountainDefenses=createFountainDefenses();
    this.voidStones=[];
    this.waveCount = 0;
    this.pendingSpawns = [];

    this.addFeedMessage(
      `Match started: ${this.champions.filter(c => c.team === TEAMS.BLUE).map(c => c.name).join(", ")} (Blue) vs ${this.champions.filter(c => c.team === TEAMS.RED).map(c => c.name).join(", ")} (Red)!`,
      'highlight'
    );
  }

  getAllUnits() {
    return [...this.champions, ...this.minions, ...this.structures,...this.voidStones];
  }

  findUnitById(id) {
    if (!id) return null;
    for(const s of this.voidStones)if(s.id===id)return s;
    for (const c of this.champions) if (c.id === id) return c;
    for (const m of this.minions) if (m.id === id) return m;
    for (const s of this.structures) if (s.id === id) return s;
    for (const f of this.fountainDefenses) if (f.id === id) return f;
    return null;
  }

  getEnemiesOf(team) {
    const result = this.voidStones.filter(s=>s.alive && s.team!==team);
    for (const c of this.champions) if (c.alive && c.team !== team) result.push(c);
    for (const m of this.minions) if (m.alive && m.team !== team) result.push(m);
    for (const s of this.structures) if (s.alive && s.team !== team) result.push(s);
    return result;
  }

  pushVfx(effect) {
    this.vfx.push({
      ...effect,
      startedAt: this.elapsedTime,
      elapsed: 0,
    });
  }

  addFeedMessage(text, tone = 'normal') {
    this.feed.unshift({
      text,
      tone,
      time: this.elapsedTime,
    });
    if (this.feed.length > 6) this.feed.pop();
  }

  issuePlayerMove(x, y) {
    if(this.player.controllerId)return;
    const actor=this.findUnitById(this.player.possession?.hostId) ?? this.player;
    if (actor.effects.some(e=>e.type==='taunt'||e.type==='fear')) return;
    if (this.phase !== 'playing' || !actor.alive) return;
    if (actor.pendingAction?.kind === 'attack') cancelPendingAction(actor);
    if (actionBlocksMovement(actor)) return;
    actor.attackTargetId = null;
    actor.recallEnd = null;
    actor.moveTarget = { x, y };
    this.pushVfx({
      type: 'moveClick',
      x,
      y,
      radius: 18,
      color: '#57e39c',
      duration: 0.42,
    });
  }

  issuePlayerSelectAndAttack(targetUnit) {
    if(this.player.controllerId)return;
    const actor=this.findUnitById(this.player.possession?.hostId) ?? this.player;
    if (actor.effects.some(e=>e.type==='taunt'||e.type==='fear')) return;
    if (actor.spiritGuard) return;
    if (!targetUnit) {
      this.selectedTargetId = null;
      return;
    }
    this.selectedTargetId = targetUnit.id;
    if (actor.pendingAction?.kind === 'attack' && actor.pendingAction.targetId !== targetUnit.id) {
      cancelPendingAction(actor);
    }
    if (this.phase !== 'playing' || !actor.alive) return;
    if (actionBlocksMovement(actor)) return;

    if (visibleTo(this,this.player.team,targetUnit) && canTargetUnit(this, actor, targetUnit)) {
      actor.recallEnd = null;
      actor.attackTargetId = targetUnit.id;
      actor.moveTarget = null;
    }
  }

  startRecall(p = this.player) {
    if (p.possession || p.controllerId || this.phase !== 'playing' || !p.alive || p.effects.some(e=>e.type==='taunt') || p.recallEnd != null || p.effects.some(e=>e.type==='fear'||e.type==='polymorph') || isActionLocked(p) || isImmobilized(p)) return false;
    cancelPendingAction(p);
    p.moveTarget = null;
    p.attackTargetId = null;
    p.recallEnd = this.elapsedTime + 8;
    return true;
  }

  stopPlayerActions() {
    if(this.player.controllerId)return;
    const actor=this.findUnitById(this.player.possession?.hostId) ?? this.player;
    if (!actor || actor.effects.some(e=>e.type==='taunt'||e.type==='fear')) return;
    actor.recallEnd = null;
    cancelPendingAction(actor);
    actor.moveTarget = null;
    actor.attackTargetId = null;
  }

  step(dt) {
    updateAnnouncer(this.announcer, Math.min(dt, 0.05));
    if (this.phase !== 'playing') {
      this.updateVfx(dt);
      return;
    }

    const clampedDt = Math.min(dt, 0.05);
    const previousTime = this.elapsedTime;
    this.elapsedTime += clampedDt;
    const warningTime = this.nextWaveTime - 30;
    if (!this.waveCount && previousTime + 1e-9 < warningTime && this.elapsedTime + 1e-9 >= warningTime) {
      announceMatch(this, 'Minions will spawn in 30 seconds!');
    }
    if (this.waveCount && Math.floor((this.elapsedTime + 1e-9) * 2) > Math.floor((previousTime + 1e-9) * 2)) {
      for (const champ of this.champions) champ.gold += 1.5;
    }

    // Expire control effects before resolving queued actions. Newly released
    // projectiles and zones are processed later in this tick.
    for (const unit of this.getAllUnits()) {
      if (!unit.alive) continue;
      if (unit.lastStand && this.elapsedTime+1e-9 >= unit.lastStand.end) {
        finishLastStand(this,unit);
        continue;
      }
      unit.attackCooldown = Math.max(0, unit.attackCooldown - clampedDt);
      updateUnitEffects(this, unit, clampedDt, dealDamage);
    }
    updateBasicAttackWindups(this);
    updateArinShadows(this, clampedDt);
    updateRitualMotion(this);
    updateTempleMotion(this,clampedDt);
    updateFencing(this);
    updateMeiko(this);
    for(const c of this.champions) if(c.ascension) updateAscension(this,c);
    updateAbilityCasts(this);
    updateVoid(this);
    if (this.phase !== 'playing') {
      this.updateVfx(clampedDt);
      return;
    }
    this.updateWaveSpawner(clampedDt);
    this.updateChampions(clampedDt);
    updateChampionLeaps(this, clampedDt);
    updateMinionsAI(this, clampedDt);
    updateTurretsAI(this, clampedDt);
    updateBotChampionsAI(this, clampedDt);
    resolveBodyCollisions(this);
    updateZones(this, clampedDt);
    updateProjectiles(this, clampedDt, onAbilityProjectileHit);
    updateFountainDefenses(this,clampedDt);
    updateRunes(this,dealDamage);

    for (const p of this.champions) {
      if (p.undoSlots?.length && !canOpenShop(this, p)) {
        p.undoSlots = [];
        delete p.recipeUndo;
      }
      if (this.phase === 'playing' && p.alive && p.recallEnd != null && this.elapsedTime + 1e-9 >= p.recallEnd) {
        this.pushVfx({type: 'recallDeparture', x: p.x, y: p.y, team: p.team, duration: .65});
        p.recallEnd = null;
        p.x = p.spawnX;
        p.y = p.spawnY;
        this.pushVfx({type: 'recallArrival', x: p.x, y: p.y, team: p.team, duration: .85});
        p.fountainElapsed = 0;
      }
    }

    updateDuetBoundaries(this);
    // Keep non-targetable corpses until their death flipbook has finished.
    this.minions = this.minions.filter((m) => m.alive || this.elapsedTime - (m.visualEvent?.time ?? -Infinity) < (m.visualEvent?.duration ?? 0));
    this.updateVfx(clampedDt);
  }

  updateWaveSpawner(dt) {
    if (this.elapsedTime + 1e-9 >= this.nextWaveTime) {
      this.waveCount += 1;
      this.nextWaveTime += MINION_WAVE_CONFIG.spawnInterval;
      const elapsedMin = this.elapsedTime / 60;

      for (let i = 0; i < MINION_WAVE_CONFIG.meleeCount; i += 1) {
        this.pendingSpawns.push({
          delay: i * MINION_WAVE_CONFIG.spawnStaggerSeconds,
          type: 'melee',
          elapsedMin,
        });
      }
      for (let i = 0; i < MINION_WAVE_CONFIG.casterCount; i += 1) {
        this.pendingSpawns.push({
          delay:
            (MINION_WAVE_CONFIG.meleeCount + i) * MINION_WAVE_CONFIG.spawnStaggerSeconds,
          type: 'caster',
          elapsedMin,
        });
      }

      if (this.waveCount % MINION_WAVE_CONFIG.siegeEvery === 0) {
        this.pendingSpawns.push({
          delay: (MINION_WAVE_CONFIG.meleeCount + MINION_WAVE_CONFIG.casterCount) * MINION_WAVE_CONFIG.spawnStaggerSeconds,
          type: 'siege', elapsedMin,
        });
      }
      if (this.waveCount === 1) {
        announceMatch(this, 'Minions have spawn!');
        this.addFeedMessage('Minions have spawn!', 'normal');
      }
    }

    const remaining = [];
    for (const item of this.pendingSpawns) {
      item.delay -= dt;
      if (item.delay <= 0) {
        this.minions.push(createMinion(item.type, TEAMS.BLUE, item.elapsedMin));
        this.minions.push(createMinion(item.type, TEAMS.RED, item.elapsedMin));
      } else {
        remaining.push(item);
      }
    }
    this.pendingSpawns = remaining;
  }

  updateChampions(dt) {
    for (const c of this.champions) {
      // Respawn timer
      if (!c.alive) {
        c.fountainElapsed = 0;
        c.respawnTimer -= dt;
        if (c.respawnTimer <= 0 && !this.voidStones.some(s=>s.ownerId===c.id)) {
          c.alive = true;
          c.visualEvent = null;
          c.pendingAction = null;
          c.respawnTimer = 0;
          c.x = c.spawnX;
          c.y = c.spawnY;
          c.effects = [];
          const stats = computeUnitStats(c);
          c.hp = stats.maxHp;
          c.mana = stats.maxMana;
          this.addFeedMessage(`${c.name} has respawned!`, 'normal');
        }
        continue;
      }

      // Ability cooldowns
      for (const slot of ['Q', 'W', 'E', 'R']) {
        if (c.cooldowns[slot] > 0) {
          c.cooldowns[slot] = Math.max(0, c.cooldowns[slot] - dt);
        }
      }

      // Passive XP trickle after waves begin
      if (this.elapsedTime >= MINION_WAVE_CONFIG.initialDelay) {
        grantXp(this, c, LEVELING.PASSIVE_XP_PER_SEC * dt);
      }

      const stats = computeUnitStats(c);

      updateEquipmentRecovery(this, c, stats, dt);

      // Base regen
      c.hp = Math.min(stats.maxHp, c.hp + stats.hpRegen * dt * (1 - stats.healReduction) * stats.healingBonus);
      c.mana = Math.min(stats.maxMana, c.mana + stats.manaRegen * dt);

      // Fountain healing
      const fountain = MAP_CONFIG.fountains[c.team];
      if (dist(c, fountain) <= fountain.radius) {
        const elapsed = (c.fountainElapsed ?? 0) + dt;
        const ticks = Math.floor((elapsed + 1e-9) / RESPAWN.FOUNTAIN_TICK_SECONDS);
        c.fountainElapsed = Math.max(0, elapsed - ticks * RESPAWN.FOUNTAIN_TICK_SECONDS);
        if (ticks > 0) {
          const fraction = ticks * RESPAWN.FOUNTAIN_RESTORE_FRACTION;
          c.hp = Math.min(stats.maxHp, c.hp + stats.maxHp * fraction * stats.healingBonus);
          c.mana = Math.min(stats.maxMana, c.mana + stats.maxMana * fraction);
        }
      } else {
        c.fountainElapsed = 0;
      }

      if (c.possession || actionBlocksMovement(c)) continue;

      if (fleeInTerror(this,c,stats,dt)) continue;
      // Player movement & basic attack target execution
      const taunter=this.findUnitById(c.effects.find(e=>e.type==='taunt')?.sourceId);
      if (taunter?.alive || c.isPlayer || c.controllerId) {
        if (taunter?.alive) { c.attackTargetId=taunter.id; c.moveTarget=null; c.recallEnd=null; }
        if (c.attackTargetId) {
          const target = this.findUnitById(c.attackTargetId);
          if (!visibleTo(this,c.controllerId ? this.findUnitById(c.controllerId)?.team : c.team,target) || !canTargetUnit(this, c, target)) {
            c.attackTargetId = null;
          } else {
            const d = dist(c, target);
            if (d <= shotRange(this,c,target,stats)) {
              tryBasicAttack(this, c, target);
            } else if (!isImmobilized(c)) {
              moveUnitToward(c, target.x, target.y, stats.moveSpeed, dt, null, this);
            }
          }
        } else if (c.moveTarget && !isImmobilized(c)) {
          const arrived = moveUnitToward(c, c.moveTarget.x, c.moveTarget.y, stats.moveSpeed, dt, null, this);
          if (arrived) {
            c.moveTarget = null;
          }
        }
      }
    }
  }

  updateVfx(dt) {
    const next = [];
    for (const v of this.vfx) {
      if (v.type === 'ballroom' || v.type === 'duetCrossing') {
        const owner = this.findUnitById(v.ownerId);
        if (!owner?.alive) continue;
        // Freeze the brief closing animation at the last protected position.
        if (v.elapsed < (v.lifetime ?? v.duration)) {
          v.x = owner.x;
          v.y = owner.y;
        }
      }
      const effectDt = this.phase === 'playing'
        ? Math.min(dt, Math.max(0, this.elapsedTime - (v.startedAt ?? -Infinity))) : dt;
      v.elapsed += effectDt;
      if (v.elapsed < v.duration) {
        next.push(v);
      }
    }
    this.vfx = next;
  }
}
