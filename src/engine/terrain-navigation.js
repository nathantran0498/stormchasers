// A wall is a chain of capsules. Circle obstacles are zero-length segments.
// Sweep the whole movement segment so long steps cannot cut through corners.
function nearSegment(p,a,b,r) {
  const dx=b[0]-a[0], dy=b[1]-a[1];
  const x=p[0]-a[0], y=p[1]-a[1];
  const t=Math.max(0,Math.min(1,(x*dx+y*dy)/(dx*dx+dy*dy||1)));
  return (x-t*dx)**2+(y-t*dy)**2 < r*r;
}
function side(a,b,c) {
  return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
}
function intersects(a,b,c,d,r) {
  return nearSegment(a,c,d,r)||nearSegment(b,c,d,r)||
    nearSegment(c,a,b,r)||nearSegment(d,a,b,r)||
    (side(a,b,c)*side(a,b,d)<0 && side(c,d,a)*side(c,d,b)<0);
}

export class TerrainNavigation {
  constructor(size,walls,structures,inside,spacing=48) {
    this.size=size;
    this.inside=inside;
    this.spacing=spacing;
    this.grid=new Map();
    this.dynamic=[];
    this.revision=0;
    for(const w of walls) for(let i=1;i<w.pts.length;i++)
      this.insert(w.pts[i-1],w.pts[i],w.r);
    for(const f of structures) if(f.r) this.insert(f.p,f.p,f.r,f);
  }

  insert(a,b,r,fort) {
    const entry={a,b,r,fort};
    for(let y=Math.floor((Math.min(a[1],b[1])-r)/256);y<=Math.floor((Math.max(a[1],b[1])+r)/256);y++)
      for(let x=Math.floor((Math.min(a[0],b[0])-r)/256);x<=Math.floor((Math.max(a[0],b[0])+r)/256);x++) {
        const key=y*65536+x;
        if(!this.grid.has(key))this.grid.set(key,[]);
        this.grid.get(key).push(entry);
      }
  }

  setZones(zones) {
    this.dynamic=zones.filter(z=>z.kind==='pillar_of_ice'&&z.alive&&z.elapsed<z.duration)
      .map(z=>({p:[z.x,z.y],r:z.coreRadius}));
    this.revision++;
  }

  clear(a,b,r=0) {
    if(!this.inside(a,r)||!this.inside(b,r))return false;
    for(const z of this.dynamic) if(nearSegment(z.p,a,b,r+z.r))return false;
    const right=Math.floor((Math.max(a[0],b[0])+r)/256);
    const bottom=Math.floor((Math.max(a[1],b[1])+r)/256);
    const left=Math.floor((Math.min(a[0],b[0])-r)/256);
    for(let y=Math.floor((Math.min(a[1],b[1])-r)/256);y<=bottom;y++)
      for(let x=left;x<=right;x++) {
        const cells=this.grid.get(y*65536+x);
        if(!cells)continue;
        for(const s of cells)
          if(!s.fort?.down && intersects(a,b,s.a,s.b,r+s.r))return false;
      }
    return true;
  }

  allowsDash(a,b,r,ability) {
    return this.clear(b,b,r) && (ability.canCrossTerrain===true || this.clear(a,b,r));
  }

  allowsProjectile(a,b,r,ability) {
    return !ability.blockedByTerrain || this.clear(a,b,r);
  }

  nearest(p,r,from=p) {
    const direction=Math.atan2(from[1]-p[1],from[0]-p[0]);
    if(this.clear(p,p,r))return p;
    for(let d=8;d<=512;d+=8)for(let j=0;j<32;j++){
      const a=direction+j*Math.PI/16,q=[p[0]+d*Math.cos(a),p[1]+d*Math.sin(a)];
      if(this.clear(q,q,r))return q;
    }
    return null;
  }

  path(start,request,r) {
    const end=this.nearest(request,r,start);
    if(!end||!this.clear(start,start,r))return [];
    if(this.clear(start,end,r))return [end];
    const step=this.spacing,n=Math.ceil(this.size/step)+1;
    const point=i=>[i%n*step,Math.floor(i/n)*step];
    const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
    const costs=new Float64Array(n*n).fill(Infinity),parent=new Int32Array(n*n);
    const heap=[];
    function push(id,g,prev) {
      costs[id]=g;parent[id]=prev;
      const node={id,g,f:g+distance(point(id),end)};
      let i=heap.length;
      while(i && heap[(i-1)>>1].f>node.f){
        heap[i]=heap[(i-1)>>1];i=(i-1)>>1;
      }
      heap[i]=node;
    }
    function pop(){
      const top=heap[0],tail=heap.pop();
      if(heap.length){
        let i=0;
        while(2*i+1<heap.length){
          let j=2*i+1;
          if(heap[j+1]?.f<heap[j].f)j++;
          if(heap[j].f>=tail.f)break;
          heap[i]=heap[j];i=j;
        }
        heap[i]=tail;
      }
      return top;
    }
    const root=Math.round(start[1]/step)*n+Math.round(start[0]/step);
    for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
      const id=root+y*n+x,p=point(id);
      if(this.clear(start,p,r))push(id,distance(start,p),-1);
    }
    const offsets=[1,-1,n,-n,n+1,n-1,1-n,-n-1];
    function build(id,goal) {
      const result=[goal];
      for(let k=id;k!==-1;k=parent[k]){
        const prev=parent[k]===-1?start:point(parent[k]);
        if(!this.clear(prev,result.at(-1),r))result.push(point(k));
      }
      return result.reverse();
    }
    // A requested point can be inside an isolated pocket. Keep the
    // nearest reachable node and bound the extra search around that pocket.
    let closest=-1,best=Infinity,nearby=0;
    while(heap.length){
      const {id,g}=pop();
      if(costs[id]!==g)continue;
      const p=point(id),remaining=distance(p,end);
      if(remaining<step*2 && this.clear(p,end,r))return build.call(this,id,end);
      const direct=distance(p,request);
      if(direct<best){best=direct;closest=id}
      if(best<step*8 && ++nearby>1200)break;
      for(const delta of offsets){
        const next=id+delta,q=point(next),score=g+distance(p,q);
        if(score<costs[next]&&this.clear(p,q,r))push(next,score,id);
      }
    }
    if(closest===-1 || best>512)return [];
    const p=point(closest);
    let lo=0,hi=1,goal=p;
    for(let i=0;i<10;i++){
      const t=(lo+hi)/2;
      const q=[p[0]+t*(request[0]-p[0]),p[1]+t*(request[1]-p[1])];
      if(this.clear(p,q,r)){goal=q;lo=t}else hi=t;
    }
    return build.call(this,closest,goal);
  }
}
