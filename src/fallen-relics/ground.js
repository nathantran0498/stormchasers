const img={}, canvas=(w,h=w)=>{const c=document.createElement('canvas'); c.width=w;c.height=h;return c};
let seed=5;
function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const sprites=[[27,6,375,385],[409,41,419,343],[832,20,416,364],[22,407,384,371],[420,394,400,393],[842,396,394,376],[1,789,419,437],[423,785,413,431],[843,778,406,437]];
function art(c,i,x,y,w,anchor=.86){
 const s=sprites[i],h=w*s[3]/s[2]; c.drawImage(img.art,...s,x-w/2,y-h*anchor,w,h);
}
function line(c,ps,color,w,close=false){
 c.beginPath();for(const p of ps)c.lineTo(...p);if(close)c.closePath();
 c.lineJoin=c.lineCap='round';c.strokeStyle=color;c.lineWidth=w;c.stroke();
}
function disk(c,x,y,r,col,yScale=1){
 c.beginPath();c.ellipse(x,y,r,r*yScale,0,0,T);c.fillStyle=col;c.fill();
}
function circle(c,x,y,r,col,w){
 c.beginPath();c.arc(x,y,r,0,T);c.strokeStyle=col;c.lineWidth=w;c.stroke();
}
function halo(c,x,y,r,col){
 const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00');
 c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
}
function tile(c,im,x,y,s,span){
 const t=canvas(span*2),a=t.getContext('2d');
 for(const i of [0,1])for(const j of [0,1]){
  a.save();a.translate(2*i*span,2*j*span);a.scale(1-i*2,1-j*2);a.drawImage(im,x,y,s,s,0,0,span,span);a.restore()
 }
 return c.createPattern(t,'repeat');
}
const extra=530,extent=S+2*extra,groundScale=.34;
let ground,backdrop,scenery=[];
const river=Array.from({length:125},(_,i)=>{
 const d=i*104-450,cur=165*Math.sin((d-mid)*T/3800);
 return [d+cur,d-cur]
});
function bake(){
 ground=canvas(Math.round(extent*groundScale));
 const c=ground.getContext('2d');
 c.scale(groundScale,groundScale);c.translate(extra,extra);
 const field=tile(c,img.floor,8,8,610,787), stone=tile(c,img.floor,635,8,610,854),water=tile(c,img.floor,8,635,610,700),dirt=tile(c,img.floor,635,635,610,724);
 c.fillStyle=field;c.fillRect(-extra,-extra,extent,extent);
 c.fillStyle='#0a373d73';c.fillRect(-extra,-extra,extent,extent);
 for(let i=0;i<960;i++)halo(c,rnd()*S,rnd()*S,100+rnd()*790,i%3?'#041a2862':'#c8b65840');
 // Forest trails link both halves of the jungle through staggered gaps.
 for(const f of [p=>p,mirror,turn,flip]){
  for(const track of [
   [[1040,8640],[1400,8530],[2400,8180],[2220,7420],[2430,6850],[2380,5770],[2230,5400],[2570,4450],[2580,3800],[3070,3460]],
   [[1110,4660],[2180,4610],[2700,4500],[3500,4780],[3400,5730],[3920,6190],[4800,6430],[5120,6770]],
   [[1560,3520],[2070,3590],[2400,3850],[2850,3770]],
   [[2260,7400],[2580,7810],[3380,8520]],[[2420,6620],[3370,6620],[4020,6240]],
   [[3500,4800],[3860,4600],[4570,4300],[5040,4990]]
  ]){
   const pts=track.map(compact).map(f);
   for(const w of [512,410,299,182]){c.globalAlpha=.19;line(c,pts,dirt,w)}
   c.globalAlpha=1
  }
 }
 for(const {p:[x,y]} of camps){
  for(const r of [388,344,298,255]){c.globalAlpha=.32;disk(c,x,y,r,dirt)}
  c.globalAlpha=1;halo(c,x,y,440,'#c4a45a54');
 }
 // The worn ground and stepping stones lead to actual gaps in the rock.
 for(const pass of passes.filter(o=>!o.river)){
  const path=[-205,0,227].map(d=>pass.p.map((v,i)=>v+pass.normal[i]*d))
  for(const w of [330,275,230,166]){
   c.globalAlpha=.26;line(c,path,dirt,w)
  }
  c.globalAlpha=1
  for(let i=0;i<75;i++){
   const u=rnd()*2-1,v=rnd()*2-1,r=3+rnd()*9;
   const [x,y]=pass.p.map((q,k)=>q+pass.normal[k]*u*209+pass.normal[1-k]*(k?-1:1)*v*122);
   disk(c,x,y,r,'#18231f90',.65);disk(c,x,y-3,r*.85,'#a79e776e',.6)
  }
 }
 // Bank foam and broken banks are aligned with the same river spline.
 for(const [w,col] of [[1070,'#23432cb0'],[952,'#574b31'],[868,stone],[807,'#4d9281'],[763,water],[638,'#004b6d66'],[462,'#082f5644']])line(c,river,col,w);
 for(let i=0;i<5200;i++){
  let n=Math.floor(rnd()*(river.length-1)),[x,y]=mix(river[n],river[n+1],rnd());
  const k=(rnd()-.5)*618;
  x+=k;y-=k;
  if(Math.abs(k)>244){
   const radius=rnd()*21+3;
   disk(c,x,y,radius*1.2,'#14313495',.75);
   disk(c,x,y-4,radius,i%2?'#53604a':'#45534a',.7);
   disk(c,x-4,y-7,radius*.64,'#a09f788a',.46);
  }else line(c,[[x,y],[x+rnd()*40,y+21]],i%2?'#92ecf138':'#1ed3fd28',rnd()*6+1);
 }
 for(const pit of pits){
  const [x,y]=pit.p;
  disk(c,x,y,607,stone);circle(c,x,y,601,'#182826',32);
  disk(c,x,y,529,'#182632');disk(c,x,y,506,water);halo(c,x,y,534,pit.color+'b0');
  for(const r of [489,473,315])circle(c,x,y,r,pit.color+'a4',7);
  for(let i=0;i<24;i++){
   const a=i*T/24;disk(c,x+481*Math.cos(a),y+481*Math.sin(a),13,'#ffe5a6')
  }
 }
 for(const route of routes){
  const ps=route.points;
  for(const [w,col] of [[905,'#25352a8a'],[844,dirt],[778,'#263525'],[751,stone],[716,'#31332a'],[700,stone],[660,'#97937531'],[643,'#3850426a'],[633,stone]])line(c,ps,col,w);
  for(let i=0;i<route.total;i+=9){
   const p=route.at(i),n=route.at(i+1),a=Math.atan2(n[1]-p[1],n[0]-p[0])+Math.PI/2;
   for(const side of [-1,1]){
    const d=side*(344+rnd()*120+29*Math.sin(i*.019));
    const x=p[0]+d*Math.cos(a),y=p[1]+d*Math.sin(a);
    const overWater=Math.abs(x-y)<615;
    if(overWater){
     if(Math.abs(d)<380)disk(c,x,y,9,'#716348b3');
     continue;
    }
    halo(c,x,y,30+rnd()*61,i%2?'#273e2997':'#52663385');
    const h=rnd()*21+4;
    for(let j=0;j<9;j++){
     const u=x+51*rnd()-25,v=y+45*rnd()-23;
     line(c,[[u,v],[u+18*rnd()-9,v-h*rnd()]],['#2a3624','#53653a','#394f2c','#8a8639','#536233'][j%5],rnd()*4+1);
    }
    if(rnd()<.16){
     disk(c,x,y,h*.81,'#222d21',.68);disk(c,x,y-5,h*.71,'#676645',.67);
     disk(c,x-2,y-10,h*.44,'#8c8764',.49)
    }
   }
  }
  const [x,y]=route.at(route.total/2);
  for(const r of [300,285,173,165])circle(c,x,y,r,'#504634a8',7);
  c.save();c.translate(x,y);c.rotate(Math.PI/4);
  for(const a of [-1,1])for(const b of [-1,1]){
   disk(c,a*345,b*463,76,stone);circle(c,a*345,b*463,67,'#b39454',9);
  }
  c.restore();
 }
 for(const s of forts.filter(s=>s.kind==='core')){
  const [x,y]=s.p;
  for(const [r,co] of [[1480,'#21382b99'],[1410,'#3b3b33'],[1390,stone],[1360,'#9c967c3a']]) disk(c,x,y,r,co);
  for(const r of [560,625,868,887,1210,1227,1310,1331])circle(c,x,y,r,'#403b3090',8);
  for(let i=0;i<32;i++){
   const a=i*T/32;
   line(c,[[x+625*Math.cos(a),y+625*Math.sin(a)],[x+1310*Math.cos(a),y+1310*Math.sin(a)]],'#57524280',4)
  }
 }
 for(const {team,p:[x,y],kind} of forts){
  const col=colors[team],r={tower:133,core:512,hall:177,pad:248}[kind];
  disk(c,x,y,r+15,'#343022a8');c.drawImage(img.sun,x-r,y-r,2*r,2*r);
  circle(c,x,y,r,'#c8af7a',8);
  if(kind==='pad'){
   c.drawImage(img[team+'steps'],x-260,y-260,520,520);
   halo(c,x,y,289,col+'9a');circle(c,x,y,205,col,5);
  }
  if(kind==='core'||kind==='pad'){
   circle(c,x,y,r*.72,col+'ba',4);circle(c,x,y,r*.76,'#393425',6);
   for(let i=0;i<16;i++){
    const a=i*T/16;disk(c,x+r*.74*Math.cos(a),y+r*.74*Math.sin(a),i%4?7:16,col)
   }
  }
 }
 for(const wall of walls){
  const ps=wall.pts;
  line(c,ps,'#12222252',wall.r*2+25);line(c,ps,stone,wall.r*1.77);
  line(c,ps,'#2b322899',wall.r*1.7);
  if(wall.lane){
   const ridge=polyline(ps),N=Math.ceil(ridge.total/117);
   for(let k=0;k<=N;k++){
    const [x,y]=ridge.at(k*ridge.total/N);
    const low=(wall.lane==='Mid'&&wall.side===-1)||(wall.lane==='Bot'&&wall.outer)||(wall.lane==='Top'&&!wall.outer);
    const w=(low?158:187)+rnd()*42;
    scenery.push({p:[x+16*rnd()-8,y+16*rnd()-8],cell:1,w,mirror:rnd()>.5});
    if(k>0&&k<N&&rnd()<.63){
     const size=(low?100:147)+(low?76:115)*rnd();
     scenery.push({p:[x+52*rnd()-26,y+22+rnd()*39],cell:rnd()<.69?0:2,w:size,mirror:rnd()<.5})
    }
   }
   continue
  }
  for(let i=1;i<ps.length;i++){
   const n=Math.ceil(length(ps[i-1],ps[i])/148);
   for(let k=(i===1?0:1);k<=n;k++){
    const p=mix(ps[i-1],ps[i],k/n);
    scenery.push({p,cell:1,w:wall.r*(1.7+.46*rnd()),mirror:rnd()>.5});
    if(!wall.gate&&rnd()<.83)scenery.push({p:[p[0]+rnd()*96-48,p[1]+45],cell:rnd()<.65?0:2,w:172+rnd()*145})
   }
  }
 }
 // Shallow understory on the existing boundaries keeps the paths clear.
 for(const {pts,gate,lane} of walls){
  if(gate||lane)continue;
  const ridge=polyline(pts);
  for(let j=0;j<ridge.total;j+=12){
   const p=ridge.at(j),dir=rnd()*T,rad=122+92*rnd(),x=p[0]+rad*Math.cos(dir),y=p[1]+rad*Math.sin(dir);
   halo(c,x,y,66+45*rnd(),'#304d2188');
   const h=24+rnd()*26;
   for(let k=0;k<14;k++){
    const a=k*2.4,dx=Math.cos(a)*rnd()*h,dy=Math.sin(a)*rnd()*h;
    line(c,[[x,y],[x+dx,y+dy]],'#142b20af',9);
    line(c,[[x+dx*.38,y+dy*.38],[x+dx,y+dy]],['#475929','#566e34','#304824','#7a7b3c'][k%4],5);
    if(rnd()<.04)disk(c,x+dx,y+dy,4,'#dfbe64')
   }
  }
 }
 // Use the same wall footprints for visible trees and collision.
 for(const wall of walls.filter(w=>!w.gate&&!w.lane))for(let i=0;i<14;i++){
  const [x,y]=mix(wall.pts[0],wall.pts.at(-1),rnd());
  halo(c,x+rnd()*205-100,y+rnd()*205-100,246,'#092822a3')
 }
 for(let i=0;i<380;i++){
  const s=rnd()*S, edge=15+rnd()*310, p=[s,edge];
  for(const f of [p=>p,mirror,turn,flip]){
   const at=f(p);
   if(length(at,pad)<382||length(at,turn(pad))<395||length(at,core)<1000||length(at,turn(core))<1000||Math.min(at[0]+at[1],2*S-at[0]-at[1])<1570)continue;
   let size=155+240*rnd();
   if(at[1]>S-350)size=Math.min(size,(at[1]-(S-505))*.65);
   if([pad,turn(pad)].some(([x,y])=>Math.abs(at[0]-x)<200+size*.37&&at[1]>y-140&&at[1]<y+size*1.36+130))continue;
   scenery.push({p:at,cell:rnd()<.66?0:2,w:size})
  }
 }
 // Feather the island perimeter in world space, not relative to the camera.
 const cut=canvas(ground.width),m=cut.getContext('2d');m.setTransform(c.getTransform());
 const rim=[[0,1620],[1620,0],[S-560,0],[S-234,100],[S-51,291],[S,563],[S,S-1620],[S-1620,S],[580,S],[246,S-96],[32,S-318],[0,S-565]];
 m.beginPath();for(const p of rim)m.lineTo(...p);m.closePath();m.fillStyle='#fff';m.fill();
 c.save();c.resetTransform();c.globalCompositeOperation='destination-in';c.filter='blur(24px)';c.drawImage(cut,0,0);c.restore();
 cut.width=0;
 backdrop=tile(c,img.valley,0,0,img.valley.width,1600);
}

// Bake upright tufts into one reusable transparent texture.
function grassPatch(){
 const tile=canvas(384,432),g=tile.getContext('2d');
 let seed=192;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 g.translate(192,234);
 const shade=g.createRadialGradient(0,0,0,0,0,182);
 shade.addColorStop(0,'#10251e');shade.addColorStop(.86,'#173329ec');shade.addColorStop(1,'#10221900');
 g.fillStyle=shade;g.fillRect(-182,-182,364,364);
 const tufts=[];
 for(let i=0;i<470;i++){
  const r=166*Math.sqrt(rand()),angle=rand()*T;
  tufts.push([r*Math.cos(angle),r*Math.sin(angle)])
 }
 for(const [x,y] of tufts.sort((a,b)=>a[1]-b[1])){
  const h=24+rand()*38,lean=Math.sin(x*.044+y*.02)*12;
  const color=g.createLinearGradient(x,y,x,y-h);
  color.addColorStop(0,'#142d29');color.addColorStop(.6,'#426649');
  color.addColorStop(1,rand()<.22?'#d1c474':'#86a964');
  g.fillStyle=color;
  for(let i=-2;i<=2;i++){
   const tip=x+lean+i*9,top=y-h*(.55+rand()*.45);
   g.beginPath();g.moveTo(x-6,y);
   g.quadraticCurveTo(x+i*4-6,top+8,tip,top);
   g.quadraticCurveTo(x+i*4+1,top+14,x+6,y);g.fill()
  }
 }
 return tile
}
const grass=grassPatch();
