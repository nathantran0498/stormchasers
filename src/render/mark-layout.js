// World positions stay untouched. All occupied rectangles below are in CSS pixels.
// Assign predictable sides before falling back to the nearest free slot.
const priority=['armorShred','flourish','conviction','toxin','blight','kunaiMark','frostbite'];
const rank=mark=>{const i=priority.indexOf(mark.type);return i<0?priority.length:i;};
const left = new Set(['armorShred','toxin','frostbite','revealed','infernalBlaze','rapid','bloodPact']);
const targetEffects = new Set(['toxin','frostbite','blight','kunaiMark','impaled','infernalBlaze','bloodPact']);

// Some effects live on the attacker. Match them by id, never by an unseen position.
export function collectMarks(world) {
  const marks=new Map(), now=world.elapsedTime;
  function add(id,mark) {
    if(id==null) return;
    if(!marks.has(id)) marks.set(id,[]);
    marks.get(id).push(mark);
  }
  for(const c of world.champions) {
    if(!c.alive) continue;
    for(const e of c.effects) {
      if(e.type==='flourish' && e.stacks>0 && e.remaining>0) add(e.targetId,e);
    }
    if(c.markedUntil>now) add(c.markedTarget,{type:'seeking'});
  }
  for(const p of world.projectiles) {
    if(p.alive && p.markedShot && !marks.get(p.targetId)?.some(e=>e.type==='seeking'))
      add(p.targetId,{type:'seeking'});
  }
  // Per-target rune progress is private to its owner. Ignore stale entries
  // even before the next attack prunes them in the simulation.
  const r=world.player.alive && world.player.runes;
  if(r) {
    const count=(type,id,times,seconds)=>{
      const stacks=times.filter(t=>now-t<=seconds+1e-9).length;
      if(stacks) add(id,{type,stacks});
    };
    if(r.chain) count('rapid',r.chain.id,r.chain.times,6);
    for(const id in r.wayHits) count('wayfarer',id,r.wayHits[id].times,4);
    for(const id in r.echoHits) if(now-r.echoHits[id].time<=4+1e-9) add(id,{type:'echo'});
  }
  return marks;
}

export function addUnitMarks(marks,unit,world) {
  if(!unit.alive || unit.possession) return;
  let list=marks.get(unit.id);
  function add(e) {
    if(!list) marks.set(unit.id,list=[]);
    list.push(e);
  }
  if(unit.verdict?.end>world.elapsedTime || unit.conviction && Object.values(unit.conviction).some(v=>v>0))
    add({type:'conviction',end:unit.verdict?.end});
  for(const e of unit.effects ?? []) {
    if(e.remaining<=0 || e.type==='flourish') continue;
    if(e.type==='revealed') {
      if(e.tag===world.player.team && !unit.effects.some(s=>s.type==='invisible')) add(e);
    } else if(targetEffects.has(e.type) || e.stacks>0) add(e);
  }
  return list;
}

function free(box,occupied) {
  return !occupied.some(other=>box.left<other.right && box.right>other.left &&
    box.top<other.bottom && box.bottom>other.top);
}

// Fill the two edges of the plate first, then wrap. Neighboring plates and
// previously placed emblems reserve space, including during camera zoom.
export function layoutMarks(plates,width,height) {
  const occupied=plates.slice(), placed=[];
  for(const plate of plates) {
    if(!plate.marks || plate.right<0 || plate.left>width || plate.bottom<0 || plate.top>height) continue;
    const size=plate.size ?? (plate.small?21:29);
    // Sort the temporary list only. Never reorder a unit's actual effects.
    for(const mark of plate.marks.slice().sort((a,b)=>rank(a)-rank(b))) {
      const preferred=left.has(mark.type)?-1:1;
      const box={plate,mark,size};
      const tryPlace=(x,y)=>{
        if(x<size/2 || x>width-size/2 || y<size/2 || y>height-size/2) return false;
        box.left=x-size/2;box.right=x+size/2;
        box.top=y-size/2;box.bottom=y+size/2;
        return free(box,occupied);
      };
      let found=false;
      for(let ring=0;ring<=Math.ceil((width+height)/size) && !found;ring++){
        for(let col=0;col<=ring && !found;col++){
          const dy=(ring-col)*(size+1);
          for(const side of [preferred,-preferred]){
            if(side!==preferred && ring===0 && priority.includes(mark.type))continue;
            const x=(side<0?plate.left:plate.right)+side*(size/2+1+col*(size+1));
            if(tryPlace(x,plate.y-dy) || dy && tryPlace(x,plate.y+dy)) {
              found=true;
              break;
            }
          }
        }
      }
      if(found) {occupied.push(box);placed.push(box);}
    }
  }
  return placed;
}
