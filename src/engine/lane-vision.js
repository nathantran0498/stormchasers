import {TerrainNavigation} from './terrain-navigation.js';
import {sightRadius} from './vision.js';

// Keep live references throughout the combat tick. A unit may move or die
// between two decisions, even though new units only spawn between ticks.
class Source {
  constructor(unit) {
    this.unit=unit;
    this.kind=unit.kind || (unit.id?'champion':'minion');
    this.radiusSquared=sightRadius(this)**2;
  }
  get x(){return this.unit.p[0]}
  get y(){return this.unit.p[1]}
  get active(){return this.unit.hp>0 && !this.unit.down}
}
export class LaneVision {
  constructor({walls=[],brushes=[]}={}){
    this.brushes=brushes;
    this.walls=walls.length ? new TerrainNavigation(10000,walls,[],()=>true) : null;
    this.exposedUntil=new WeakMap();
    this.time=0;
    this.cache=new WeakMap();
    this.sources={blue:[],red:[]};
  }
  update(units,forts,time=this.time){
    this.time=time;
    this.sources.blue.length=this.sources.red.length=0;
    for(const group of [units,forts])for(const unit of group){
      if(unit.down||!unit.hp||unit.kind==='hall'||unit.kind==='pad')continue;
      let source=this.cache.get(unit);
      if(!source){
        source=new Source(unit);
        this.cache.set(unit,source);
      }
      this.sources[unit.team].push(source);
    }
  }
  brushAt([x,y]){
    for(const patch of this.brushes){
      const dx=x-patch.x,dy=y-patch.y;
      if(Math.abs(dx)<=patch.rx && Math.abs(dy)<=patch.ry &&
         (dx/patch.rx)**2+(dy/patch.ry)**2<=1)return patch;
    }
    return null;
  }
  reveal(attacker){
    if(this.brushAt(attacker.p))this.exposedUntil.set(attacker,this.time+1.5);
  }
  exposed(unit){return this.exposedUntil.get(unit)>this.time}
  covers(team,p,revealed=false){
    const patch=revealed?null:this.brushAt(p);
    for(const source of this.sources[team]){
      if(source.active && (source.x-p[0])**2+(source.y-p[1])**2<=source.radiusSquared &&
         (!patch || this.brushAt(source.unit.p)===patch) &&
         (!this.walls || this.walls.clear(source.unit.p,p)))return true;
    }
    return false;
  }
  sees(team,unit){
    if(!unit?.hp||unit.down)return false;
    if(unit.team===team||['tower','hall','core','pad'].includes(unit.kind))return true;
    return this.covers(team,unit.p,this.exposed(unit));
  }
}
