import { LaneVision } from './lane-vision.js';
import { TURRET_ATTACK_RANGE, TURRET_ATTACK_SPEED, TURRET_LOCK_SECONDS, turretDamageAtLevel, MINION_AGGRO_RANGE, LANE_COMBAT_RANGE, FOUNTAIN_LASER, RESPAWN } from '../data/constants.js';
import { calculateMitigatedDamage } from './stats.js';
import { MAP_CONFIG } from '../data/map-config.js';

const aliveIn = (a,b,r) => b?.hp > 0 && (a.p[0]-b.p[0])**2 + (a.p[1]-b.p[1])**2 <= r*r;
const distance = (a,b) => Math.hypot(a.p[0]-b.p[0],a.p[1]-b.p[1]);

// The map supplies routing and lane constraints. All timers use match seconds.
export class LaneCombat {
  constructor(forts, defenses, routing) {
    this.forts = forts;
    this.defenses = defenses;
    this.routing = routing;
    this.towers = forts.filter(f=>f.kind==='tower');
    this.pads = forts.filter(f=>f.kind==='pad');
    this.shots = [];
    this.impacts = [];
    this.time = 0;
    this.winner = null;
    this.units = [];
    this.vision = new LaneVision(routing);
    for (const f of forts) {
      const template = MAP_CONFIG.structures.find(s=>s.id===(
        f.kind==='core' ? 'blue_nexus' : f.name.endsWith('T1') ? 'blue_outer_turret' : 'blue_inner_turret'));
      f.maxHp = f.hp = f.kind==='hall' ? 1200 : template.maxHp;
      f.armor = f.kind==='hall' ? 0 : template.armor;
      f.down = false;
      f.target = f.forced = null;
      f.ready = f.streak = 0;
    }
    this.vision.update([],forts);
  }

  exposed(f) {
    if (f.down || f.kind==='pad') return false;
    if (f.kind==='core') return this.defenses.guards.every(g=>g.team!==f.team || g.down);
    if (f.kind==='hall') return !this.towers.some(t=>t.team===f.team && t.lane===f.route && !t.down);
    if (!f.lane) return this.defenses.exposed(f.team,this.time);
    return f===this.routing.front(f.lane,f.team);
  }

  alert(a,b,includeTowers=true) {
    for (const u of this.units) {
      if (u.id || !u.hp || u.team!==b.team || !aliveIn(u,a,MINION_AGGRO_RANGE) || !this.routing.allowed(u,a)) continue;
      if (!this.vision.sees(u.team,a)) continue;
      u.forced = a;
      if (u.pending?.target!==a) u.pending = null;
    }
    if (!includeTowers) return;
    for (const t of this.towers) {
      if (!t.down && t.team===b.team && aliveIn(t,a,TURRET_ATTACK_RANGE) && aliveIn(t,b,TURRET_ATTACK_RANGE)) t.forced=a;
    }
  }

  hit(a,b,raw,laser=false) {
    if (this.winner || !b.hp || b.team===a.team || (b.kind && !this.exposed(b))) return;
    let damage = laser ? raw : calculateMitigatedDamage(raw,'physical',b.stats||b,a.stats);
    if (b.kind==='tower' && !this.units.some(u=>!u.id && u.team!==b.team && aliveIn(b,u,TURRET_ATTACK_RANGE))) damage*=.33;
    if (b.kind==='tower'||b.kind==='hall') {
      if (!this.defenses.damage(b,damage,this.time)) return;
    } else b.hp=Math.max(0,b.hp-damage);
    if (a.id && b.id && a.hp) this.alert(a,b);
    if (!laser) this.impacts.push({p:b.p,team:a.team,at:this.time});
    if (b.hp) return;
    b.pending=b.target=b.forced=null;
    this.routing.defeat?.(a,b);
    if (b.kind) {
      b.down=true;
      this.routing.changed();
      if (b.kind==='core') this.winner=a.team;
    } else if (b.id) {
      b.respawnAt=this.time+Math.min(RESPAWN.MAX_SECONDS,RESPAWN.BASE_SECONDS+b.level*RESPAWN.PER_LEVEL_SECONDS);
    }
  }

  release(a,b,damage,speed) {
    if (!b.hp) return;
    this.vision.reveal(a);
    if (speed>0) this.shots.push({a,b,p:a.p,speed,damage});
    else this.hit(a,b,damage);
  }

  tower(t,enemies,level) {
    if (t.down) return;
    const inRange = u=>aliveIn(t,u,TURRET_ATTACK_RANGE) && this.vision.sees(t.team,u);
    if (!inRange(t.forced)) t.forced=null;
    let target=t.forced || (inRange(t.target) && t.target);
    if (!target) {
      let best=Infinity;
      for (const u of enemies) {
        if (!inRange(u)) continue;
        const score=distance(t,u)+(u.id?TURRET_ATTACK_RANGE+1:0);
        if (score<best) { best=score; target=u; }
      }
    }
    target ||= null;
    if (target!==t.target) {
      t.target=target;
      t.streak=0;
      t.lock=this.time+(target?.id?TURRET_LOCK_SECONDS:0);
    }
    if (!target || this.time+1e-9<Math.max(t.ready,t.lock)) return;
    const damage=turretDamageAtLevel(level)*(1+.35*t.streak);
    if (target.id) t.streak=Math.min(6,t.streak+1);
    t.ready=this.time+1/TURRET_ATTACK_SPEED;
    this.release(t,target,damage,920);
  }

  choose(u,enemies) {
    const seen=v=>this.vision.sees(u.team,v);
    if (aliveIn(u,u.forced,MINION_AGGRO_RANGE) && seen(u.forced) && this.routing.allowed(u,u.forced)) return u.forced;
    u.forced=null;
    const focus=u.id && this.routing.focus?.(u);
    if(focus && focus.team!==u.team && aliveIn(u,focus,LANE_COMBAT_RANGE) &&
       seen(focus) && this.routing.allowed(u,focus))return focus;
    let target=null, best=Infinity;
    const consider=(v,rank)=>{
      if (!aliveIn(u,v,LANE_COMBAT_RANGE) || !seen(v)) return;
      const score=rank*(LANE_COMBAT_RANGE+2)+(u.target===v?-1:distance(u,v));
      if (score<best && (v.kind || this.routing.allowed(u,v))) {best=score; target=v;}
    };
    for (const v of enemies) consider(v,v.id?(u.id?0:2):(u.id?1:0));
    const fort=this.routing.next(u);
    if (fort && this.exposed(fort)) consider(fort,u.id?2:1);
    return target;
  }

  act(u,enemies,dt) {
    if (!u.hp) return;
    const s=u.stats;
    u.moving=false;
    if (this.routing.control?.(u,dt)) return;
    if (u.pending) {
      if (this.time+1e-9<u.pending.at && u.pending.target.hp) return;
      this.release(u,u.pending.target,s.attackDamage,s.projectileSpeed);
      u.pending=null;
      return;
    }
    const v=u.target=this.choose(u,enemies);
    if (v) {
      u.face=Math.sign(v.p[0]-u.p[0])||u.face;
      if (aliveIn(u,v,s.attackRange+(u.id?0:.45*(v.r??v.stats.radius)))) {
        if (this.time+1e-9>=(u.ready||0)) {
          if (u.id && v.id) this.alert(u,v,false);
          u.ready=this.time+1/s.attackSpeed;
          if (s.attackWindup) u.pending={target:v,at:this.time+s.attackWindup};
          else this.release(u,v,s.attackDamage,s.projectileSpeed);
        }
        return;
      }
    }
    const old=u.p;
    this.routing.move(u,v,dt*s.moveSpeed);
    u.moving=u.p!==old;
  }

  tick(time,units,roster) {
    if (this.winner) return;
    const dt=time-this.time;
    this.time=time;
    this.units=units;
    this.vision.update(units,this.forts,time);
    this.impacts=this.impacts.filter(hit=>time-hit.at<.18);
    const sides={red:[],blue:[]}, levels={red:0,blue:0}, counts={red:0,blue:0};
    for (const u of units) sides[u.team].push(u);
    for (const u of roster) {
      levels[u.team]+=u.level;
      counts[u.team]++;
      if (!u.hp) continue;
      u.hp=Math.min(u.stats.maxHp,u.hp+(u.stats.hpRegen||0)*dt);
      const pad=this.pads.find(f=>aliveIn(f,u,RESPAWN.FOUNTAIN_RADIUS));
      if (pad) {
        const ally=u.team===pad.team;
        u.padAt??=time+(ally?RESPAWN.FOUNTAIN_TICK_SECONDS:FOUNTAIN_LASER.lockSeconds);
        if (time+1e-9>=u.padAt) {
          if (ally) {
            u.hp=Math.min(u.stats.maxHp,u.hp+u.stats.maxHp*RESPAWN.FOUNTAIN_RESTORE_FRACTION);
            u.padAt+=RESPAWN.FOUNTAIN_TICK_SECONDS;
          } else this.hit(pad,u,FOUNTAIN_LASER.dps*Math.min(dt,time-u.padAt),true);
        }
      } else u.padAt=null;
    }
    this.shots=this.shots.filter(shot=>{
      if (!shot.b.hp) return false;
      const d=distance(shot,shot.b), step=shot.speed*dt;
      if (d<=step) {this.hit(shot.a,shot.b,shot.damage);return false;}
      shot.p=shot.p.map((x,i)=>x+(shot.b.p[i]-x)*step/d);
      return true;
    });
    this.routing.plan?.(this);
    const opponents=u=>sides[u.team==='blue'?'red':'blue'];
    for (const t of this.towers) this.tower(t,opponents(t),levels[t.team]/(counts[t.team]||1));
    for (const u of units) this.act(u,opponents(u),dt);
  }
}
