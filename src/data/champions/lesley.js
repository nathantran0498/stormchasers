import { REEVA } from './reeva.js';
import { TARGET_TYPES } from '../constants.js';

export const LESLEY = {
  ai: { build: 'precision' },
  id:'lesley', name:'Lesley', title:'The Horizon Watcher', role:'Marksman',
  difficulty:'Medium', attackType:'ranged', resourceType:'Mana',
  themeColor:'#ad8551', accentColor:'#ffdda4',
  summary:'A vigilant frontier riflewoman who scans the battlefield and locks onto distant prey.',
  stats:{...REEVA.stats, attackRange:REEVA.stats.attackRange-5, moveSpeed:285},
  abilities:{
    P:{slot:'P', id:'bolster_shot', name:'Bolster Shot', cooldown:[21,18,15,12],
      description:'Periodically empowers her next basic attack with extra range and physical damage. The bonus increases against low-health targets. Champion kills refresh it.'},
    Q:{slot:'Q', id:'seeking_projectile', name:'Seeking Projectile', targetType:TARGET_TYPES.DIRECTION,
      markDuration:6, maxRank:5, range:520, projectileSpeed:950, castTime:.65, cooldown:[13,12,11,10,9], cost:[55,55,60,60,65],
      baseDamage:[55,90,125,160,195], adRatio:[.4,.4,.45,.45,.5],
      description:'Fires a seeking round that marks the first enemy hit and deals physical damage. Her next attack against that enemy gains Bolster Shot.'},
    W:{slot:'W', id:'vigilant_sense', name:'Vigilant Sense', targetType:TARGET_TYPES.SELF,
      maxRank:5, radius:800, revealDuration:5, castTime:0, cooldown:[26,24.5,23,21.5,20], cost:[60,65,70,75,80],
      description:'Grants vision of the scanned area and tracks enemies caught in the initial sweep. Invisible enemies evade detection.'},
    E:{slot:'E', id:'lock_in', name:'Lock-In', targetType:TARGET_TYPES.UNIT_ENEMY_CHAMPION,
      maxRank:5, range:575, castTime:1.25, projectileSpeed:1250, cooldown:[17,15.5,14,12.5,11], cost:[65,70,75,80,85],
      baseDamage:[75,115,155,195,235], adRatio:.75, damageType:'physical', maintainRange:true,
      description:'Kneels to lock onto an enemy champion. Leaving range breaks the lock. The shot homes in and deals physical damage to the first enemy unit hit.'},
    R:{slot:'R', id:'deadly_tempo', name:'Deadly Tempo', targetType:TARGET_TYPES.DIRECTION,
      maxRank:3, range:220, castTime:0, cooldown:[100,95,70], cost:[100,100,100], attackSpeed:[.25,.35,.45], moveSpeed:[.15,.2,.25],
      description:'Dashes and primes Bolster Shot, gaining attack speed and movement speed. She may dash again for the same benefits.'}
  }
};
