// Every position, clearance and speed is in Stormchasers world units.
const S=10000, towerRange=400, mid=S/2, laneWidth=720, T=2*Math.PI;
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n)), length=(p,q)=>Math.hypot(q[0]-p[0],q[1]-p[1]);
const mix=(p,q,t)=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];
const mirror=([x,y])=>[y,x], turn=([x,y])=>[S-x,S-y], flip=p=>mirror(turn(p));
const teams=['blue','red'], blue='#61dafa',red='#ff777d', colors={blue,red}, routes=[], forts=[], walls=[], camps=[];
const core=[950,S-950],pad=[495,S-495];
const compact=([x,y])=>[x*S/12000,y*S/12000];
function polyline(points){
 const segments=[0];points.slice(1).forEach((p,i)=>segments.push(segments[i]+length(points[i],p)));
 const total=segments.at(-1);
 function at(s){
  s=clamp(s,0,total);
  let lo=1,i=segments.length-1;while(lo<i){const j=(lo+i)>>1;if(segments[j]<s)lo=j+1;else i=j}
  return mix(points[i-1],points[i],(s-segments[i-1])/(segments[i]-segments[i-1]));
 }
 return {points,at,total};
}
function route(name,points,distances){
 const lane=polyline(points);
 const axis=name==='Mid'?[Math.SQRT1_2,Math.SQRT1_2]:name==='Top'?[1,0]:[0,-1];
 const stations=distances.concat(distances.map(d=>lane.total-d));
 // Smooth diversions clear each plinth. Arc length controls speed, even while turning.
 const march=[];
 for(let j=0,n=Math.ceil(lane.total/6);j<=n;j++){
  const s=j*lane.total/n,p=lane.at(s);
  let off=0;
  for(const u of stations)if(Math.abs(s-u)<390)off=150*Math.cos((s-u)*Math.PI/780)**2;
  const normal=s<lane.total/2?axis:mirror(axis);
  march.push([p[0]+normal[0]*off,p[1]+normal[1]*off])
 }
 lane.march=polyline(march);lane.name=name;routes.push(lane);
 teams.forEach(team=>{
  forts.push({kind:'hall',team,route:name,p:lane.at(team==='blue'?0:lane.total),r:104,name:name+' barracks'});
  distances.forEach((d,i)=>{
    const station=team==='blue'?d:lane.total-d;
    const normal=team==='blue'?axis:mirror(axis);
    forts.push({team,p:lane.at(station),station,normal,lane:name,kind:'tower',r:52,name:name+' T'+(3-i)})
  });
 });
}
const topPath=[[900,8160],[900,2225]];
for(let i=1;i<=36;i++){
 const t=i/36;topPath.push([900+1325*t*t,900+1325*(1-t)**2]);
}
topPath.push(mirror(topPath[0]));
const lineT=[795,2660,4870];
route('Top',topPath,lineT);
route('Mid',[[1650,8350],[8350,1650]],[820,2110,3430]);
route('Bot',topPath.map(flip),lineT);
for(const team of teams){
 const f=team==='blue'?p=>p:turn;
 forts.push({team,p:f(core),kind:'core',r:136,name:'Nexus'},{team,p:f(pad),kind:'pad',r:0,name:'Fountain'});
 for(const p of [[950,8530],[1470,9050]]) forts.push({team,p:f(p),kind:'tower',r:52,name:'Nexus guard'});
}
const pits=[{name:'Tempest Wyrm',p:[2950,2950],cell:6,color:'#c78cff'},{name:'Ember Titan',p:[7050,7050],cell:7,color:'#ffa650'}];
const wilds=[[[2150,3860],3,'Direwolves'],[[3420,5670],4,'Rune Sentinel'],[[2250,7470],5,'Briar Tusks']];
const spines=[
 [[1720,2720],[1930,2940],[2290,3000]],
 [[1695,3700],[1690,4070],[2020,4330],[2390,4320]],
 [[3040,4240],[3400,4450],[3780,4320]],
 [[1830,5280],[2130,4950],[2580,4920]],
 [[2820,5310],[2820,5800],[3110,6100],[3590,6150]],
 [[3960,4900],[4160,5260],[4110,5620]],
 [[1760,5830],[1840,6360],[2250,6530]],
 [[2520,6970],[2970,7020],[3010,7340]],
 [[1690,7420],[1710,7850],[2060,8070]],
 [[1920,8620],[2100,8810]],
 [[3670,6840],[3950,6450]],
 [[4670,5460],[4710,5980]]
];
for(const f of [p=>p,mirror,turn,flip]){
 for(const [p,cell,name] of wilds)camps.push({name,p:f(compact(p)),cell});
 for(const w of spines)walls.push({pts:w.map(compact).map(f),r:137});
}
for(const f of [p=>p,turn]){
 for(const w of [[[210,7580],[425,7580]],[[1375,7600],[1500,7630],[1610,7700]],[[2300,8390],[2370,8500],[2400,8625]],[[2420,9575],[2420,9790]]])
  walls.push({pts:w.map(f),r:100,gate:true});
}
// Offset the actual road, including the long bends. Openings use clear widths
// after the round collision caps on each end of the rock formations.
const passes=[];
function buildBank(lane,side){
 const outer=lane.name!=='Mid'&&side===-1,rad=98;
 const samples=[];
 function bank(s){
  const t=lane.at(s),a=lane.at(s-46),b=lane.at(s+46);
  const k=side*(lane.name==='Top'?1:-1)/length(a,b);
  return {p:t,n:[(a[1]-b[1])*k,(b[0]-a[0])*k]};
 }
 for(let i=0,n=Math.ceil(lane.total/45);i<=n;i++){
  const {p,n:v}=bank(lane.total*i/n);
  const offset=laneWidth/2+rad+10+10*Math.sin(Math.PI*i/n*42)**2;
  samples.push(p.map((u,k)=>u+v[k]*offset))
 }
 const path=polyline(samples),L=path.total;
 const half=lane.name==='Mid'?[[1500,370],[3450,390]]:[[1230,350],[3520,352],[5490,340]];
 const slots=outer?[]:[...half,[L/2,lane.name==='Mid'?820:690],...half.map(([s,w])=>[L-s,w]).reverse()];
 let start=outer?400:565;
 function rock(end){
  const pts=[];
  for(let i=0,n=Math.ceil((end-start)/64);i<=n;i++)pts.push(path.at(start+(end-start)*i/n));
  walls.push({lane:lane.name,side,r:rad,pts,outer})
 }
 for(const [s,w] of slots){
  rock(s-w/2-rad);
  const center=path.at(s),a=path.at(s-45),b=path.at(s+45);
  const k=(lane.name==='Top'?1:-1)*side/length(a,b),normal=[(a[1]-b[1])*k,(b[0]-a[0])*k];
  passes.push({lane:lane.name,side,p:center,normal,w,river:w>500});
  start=s+w/2+rad;
 }
 rock(L-(outer?400:565));
 if(outer)for(const s of [400,L-400]){const anchor=path.at(s);walls.push({pts:[anchor,anchor.map(v=>v<500?80:v>S-500?S-80:v)],r:rad,lane:lane.name,side,outer})}
}
for(const lane of routes)for(const side of [1,-1])buildBank(lane,side);
// Cache coarse bounds so only the nearest ridges are tested on each step.
for(const w of walls){
 const xs=w.pts.map(p=>p[0]),ys=w.pts.map(p=>p[1]);
 w.rect=[Math.min(...xs)-w.r,Math.min(...ys)-w.r,Math.max(...xs)+w.r,Math.max(...ys)+w.r]
}
function hitsWall(p,w,r){
 const [x,y]=p,[l,t,h,b]=w.rect;
 return x+r>=l&&x-r<=h&&y+r>=t&&y-r<=b&&pathDist(p,w.pts)<r+w.r
}

function segDist(p,a,b){
 const x=b[0]-a[0],y=b[1]-a[1];
 return length(p,mix(a,b,clamp(((p[0]-a[0])*x+(p[1]-a[1])*y)/(x*x+y*y),0,1)));
}
function pathDist(p,ps){
 let d=Infinity;for(let i=1;i<ps.length;i++) d=Math.min(d,segDist(p,ps[i-1],ps[i]));return d;
}
function blocked(p,r=26){
 const [x,y]=p;
 return Math.min(x,y,S-x,S-y)<r+125 || Math.min(x+y,2*S-x-y)<1650+1.42*r ||
  walls.some(w=>hitsWall(p,w,r)) || forts.some(s=>!s.down&&s.r && length(p,s.p)<r+s.r);
}

// Long grass along both side lanes, jungle entrances and river crossings.
// Ellipses describe the playable footprint, independent of sprite projection.
const brushes=[];
for(const transform of [p=>p,mirror,turn,flip]){
 const swap=transform===mirror||transform===flip;
 for(const [cx,cy,w,h] of [[675,2850,102,200],[675,4600,102,215],[675,6500,102,200],
   [1377,2681,130,110],[1360,4647,102,115],[1375,6933,128,110],[3780,5520,106,115]]){
  const [x,y]=transform([cx,cy]);
  brushes.push({x,y,rx:swap?h:w,ry:swap?w:h})
 }
}
for(const x of [1562,4000,4600,5400,6000,8438])brushes.push({x,y:x,rx:143,ry:143});
