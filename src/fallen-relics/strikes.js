// Impact art is evaluated in animation seconds, never in render frames.
// Geometry stays deterministic at half speed and when the camera moves.
function pointedStroke(points,width,color){
 const a=[],b=[];
 for(let j=0;j<points.length;j++){
  const [x,y]=points[j],p=points[Math.max(0,j-1)],q=points[Math.min(j+1,points.length-1)];
  const w=width*Math.sin(Math.PI*j/(points.length-1))/Math.max(.01,length(p,q));
  const nx=(q[1]-p[1])*w,ny=(p[0]-q[0])*w;
  a.push([x+nx,y+ny]);b.unshift([x-nx,y-ny])
 }
 c.beginPath();for(const v of a.concat(b))c.lineTo(...v);
 c.fillStyle=color;c.fill()
}
function bladeArc(point,start,end,width,col,edge){
 const pts=Array.from({length:19},(_,i)=>point(start+(end-start)*i/18));
 pointedStroke(pts,width*2.3,col+'44');pointedStroke(pts,width,col);
 pointedStroke(pts,width*.31,edge)
}
function flares(n,u,r,color){
 for(let i=0;i<n;i++){
  const a=i*2.4,d=(.52+.46*Math.sin(i*3.7)**2)*r;
  const l=(u*.9+.08)*d;
  line(c,[[Math.cos(a)*(l-12*(1-u)),Math.sin(a)*(l-12*(1-u))],[Math.cos(a)*l,Math.sin(a)*l]],color,1+(i%3)*.48);
 }
}
function bite(s){
 const u=clamp(s.impact/.37,0,1);
 c.save();c.globalCompositeOperation='lighter';
 if(s.impact<.12){
  const snap=1-smooth((s.impact+.065)/.12);
  c.globalAlpha*=1-smooth((s.impact-.035)/.085);
  for(const side of [-1,1]){
   c.save();c.scale(1,side);c.translate(0,-23*snap);
   bladeArc(v=>[v*58-29,-9+v*(1-v)*28],0,1,2,'#ffc076','#ffffe3');
   for(const x of [-18,18])pointedStroke([[x,-6],[x+2,-1],[x+5,8]],2.4,'#fff6d9');
   c.restore()
  }
 }
 c.restore();
 if(s.impact<0)return;
 c.save();c.globalAlpha*=1-smooth((u-.32)/.68);
 halo(c,0,0,43*(1-u),'#ffd189e6');
 for(let j=-1;j<=1;j++){
  const head=smooth((u+.08-.045*j)/.38);
  bladeArc(v=>[38-v*79+j*10, -46+v*86+j*6+17*Math.sin(v*Math.PI)],smooth((u-.38)/.62),head,2.9,'#ed9a4c','#fff6d7')
 }
 flares(12,u,61,'#ffdfab');c.restore()
}
function fissures(u){
 c.save();c.scale(1,pack.sy);
 const reach=88*(1-(1-u)**3);
 c.globalAlpha*=1-smooth((u-.42)/.58);
 halo(c,0,0,reach+12,'#2ad8b3a8');
 for(let i=0;i<9;i++){
  c.save();c.rotate(i*T/9+.08*Math.cos(i*7));
  const r=reach*(.78+.2*Math.cos(i*4));
  const pts=[[2,0],[r*.45,5],[r*.64,-5],[r,2]];
  line(c,pts,'#0c181b',6);line(c,pts,'#3be9d5',2.6);
  line(c,[[r*.45,5],[r*.63,16],[r*.73,15]],'#a1fff8',1.15);
  c.restore()
 }
 circle(c,0,0,reach+6,'#7cfff341',8);
 circle(c,0,0,reach+6,'#c3fff1',1.6);
 c.restore()
}
function slam(u){
 c.save();c.globalAlpha*=1-smooth((u-.44)/.56);
 halo(c,0,-10,67*(1-u),'#bbfff8fc');
 for(let i=0;i<18;i++){
  const a=i*2.4,l=(50+40*Math.sin(i*5)**2)*Math.sqrt(u);
  const x=l*Math.cos(a),y=l*Math.sin(a)*.48-4*u*(1-u)*(24+(i%5)*11);
  c.save();c.translate(x,y);c.rotate(7*u+i);
  if(i%3===0)pointedStroke([[0,-10],[2,-2],[0,14]],2,'#92ffed');
  else{
   const r=2+i%5;
   line(c,[[-r,0],[-.45*r,-r],[r,-r*.6],[r*.75,r*.5],[-.65*r,r]],'#182529',1,true);
   c.fillStyle='#635f4d';c.fill();
   line(c,[[-r,0],[-.45*r,-r],[r,-r*.6]],'#91e9ce',1.5)
  }
  c.restore()
 }
 c.restore()
}
function tusks(s){
 const u=clamp((s.impact+.12)/.52,0,1);
 c.save();c.globalAlpha*=1-smooth((u-.48)/.52);
 const head=smooth(u/.54),tail=smooth((u-.28)/.72);
 for(const side of [-1,1]){
  bladeArc(v=>[36-69*v+side*14-22*Math.sin(v*Math.PI),49-119*v+side*6+19*Math.sin(v*Math.PI)],tail,head,5,'#e92e47','#fff2cb')
 }
 if(s.impact>=0){
  const f=clamp(s.impact/.38,0,1);
  halo(c,0,0,52*(1-f),'#ff9259e0');
  for(let j=0;j<11;j++){
   const a=j*2.4,r=(43+27*Math.cos(a*3)**2)*Math.sqrt(f);
   c.save();c.translate(r*Math.cos(a),r*Math.sin(a)-25*Math.sin(f*Math.PI));c.rotate(a+4*f);
   const h=5+j%5;
   pointedStroke([[0,-h],[-1,0],[1,h]],3,'#b10e2e');
   pointedStroke([[0,-h],[1,0],[1,h]],1.35,'#ff9a85');
   c.restore()
  }
 }
 c.restore()
}
function strikeFX(s,ground){
 const k=s.monster,small=s.d<100;
 if(ground&&k!==4)return;
 const point={p:s.target};
 c.save();c.translate(...screen(point?.p??heroP));c.scale(zoom*(point?.side??s.flipX),zoom);
 if(k!==4)c.translate(small?18:9,-P[hero].height*(small?.4:.58));
 else c.translate(21,-7);
 if(small){c.scale(.55,.55);c.globalAlpha=.69}
 if(k===4){
  const f=clamp(s.impact/.52,0,1);
  if(ground)fissures(f);else slam(f)
 }else if(k===3)bite(s);
 else tusks(s);
 c.restore()
}
