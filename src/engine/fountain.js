import { DAMAGE_TYPES, FOUNTAIN_LASER } from '../data/constants.js';
import { MAP_CONFIG } from '../data/map-config.js';
import { canTargetUnit, dealDamage } from './combat.js';
import { distSq } from './math.js';

export function createFountainDefenses() {
  // Keep these outside the structure list. They aren't destructible or selectable.
  return Object.entries(MAP_CONFIG.fountains).map(([team,base])=>({
    ...base, team, kind:'fountain', name:'Fountain', id:team+'_fountain', locks:new Map()
  }));
}

export function updateFountainDefenses(world,dt) {
  if (world.phase!=='playing') return;
  for (const fountain of world.fountainDefenses) {
    const {locks,radius}=fountain;
    for (const units of [world.champions,world.minions,world.voidStones]) {
      for (const unit of units) {
        if (unit.team===fountain.team || distSq(unit,fountain)>radius*radius ||
            !canTargetUnit(world,fountain,unit)) continue;
        let lock=locks.get(unit.id);
        if (!lock) {
          lock={readyAt:world.elapsedTime-dt+FOUNTAIN_LASER.lockSeconds, text:0};
          locks.set(unit.id,lock);
        }
        lock.lastSeen=world.elapsedTime;
        const firingTime=Math.min(dt,world.elapsedTime-lock.readyAt);
        if (firingTime<=1e-9) continue;
        // Integrate the part of this frame past the lock deadline. Group only
        // the damage numbers, so high frame rates never flood the screen.
        const dealt=dealDamage(world,fountain,unit,FOUNTAIN_LASER.dps*firingTime,
          DAMAGE_TYPES.TRUE,{silent:true});
        lock.text+=dealt;
        if (lock.text>=150 || (!unit.alive && lock.text>0)) {
          world.pushVfx({type:'floatingText',x:unit.x,y:unit.y-unit.radius-8,
            text:String(Math.round(lock.text)),color:'#ffffff',duration:.36});
          lock.text=0;
        }
        if (!unit.alive) locks.delete(unit.id);
      }
    }
    for (const [id,lock] of locks) if (lock.lastSeen!==world.elapsedTime) locks.delete(id);
  }
}
