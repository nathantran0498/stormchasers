import { GROUND_Y_SCALE as ground } from './projection.js';

const blue = '#195dfa', ice = '#91dcff', ember = '#ff650e', silver = '#fcffff';
const tau = Math.PI*2;
const clamp = n => Math.max(0,Math.min(1,n));

// A soft penumbra behind a sharp edge. Alpha is always relative to the scene fade.
function glow(ctx,x,y,r,color,alpha=1) {
  const g=ctx.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color);
  g.addColorStop(.4,color+'77');
  g.addColorStop(1,color+'00');
  ctx.save();
  ctx.globalAlpha*=alpha;
  ctx.fillStyle=g;
  ctx.fillRect(x-r,y-r,2*r,2*r);
  ctx.restore();
}

function edge(ctx,path,color,width,alpha=1) {
  ctx.save();
  ctx.globalAlpha*=alpha;
  ctx.lineWidth=width;
  ctx.strokeStyle=color;
  ctx.stroke(path);
  ctx.restore();
}

function glint(ctx,x,y,r,color=silver) {
  ctx.save();
  ctx.translate(x,y);
  ctx.fillStyle=color;
  ctx.beginPath();
  for (let i=0;i<8;i++) {
    const a=i*tau/8, length=i%2 ? r*.17 : r;
    ctx.lineTo(length*Math.cos(a),length*Math.sin(a));
  }
  ctx.fill();
  ctx.restore();
}

function sparks(ctx,t,r,color,n) {
  for(let i=0;i<n;i++) {
    const angle=i*2.4, d=r*(.47+.53*Math.sin(53*i)**2)*Math.sqrt(t);
    const x=d*Math.cos(angle), y=d*Math.sin(angle)+r*t*(t-.8)*.56;
    glint(ctx,x,y,(i%4+2)*(1-t),i%3 ? color : silver);
  }
}

function insignia(ctx,red,pulse) {
  const border=red?'#ff3221':'#509aff';
  glow(ctx,0,0,18,border,.75);
  ctx.lineJoin='round';
  for(const sign of [-1,1]) {
    ctx.save();
    ctx.rotate(sign*.77);
    const sword=new Path2D('M0 -15 L2 -10 L1.55 5 L5 4 L4 7 L1 7 L1 11 L2 12 L0 14 L-2 12 L-1 11 L-1 7 L-4 7 L-5 4 L-1.55 5 L-2 -10 Z');
    edge(ctx,sword,'#080d21',4);
    edge(ctx,sword,border,red ? 1.6+pulse : 1.4);
    ctx.fillStyle=red?'#ffe49c':'#eafaff';
    ctx.fill(sword);
    ctx.fillStyle=red?'#ff6935':'#499aff';
    ctx.fill(new Path2D('M0 -13 L1.5 -9 L1 5 L0 5Z'));
    ctx.restore();
  }
  ctx.fillStyle='#081123';
  ctx.fill(new Path2D('M0 -4 L4 0 L0 4 L-4 0Z'));
  glint(ctx,0,0,3+pulse,red?'#ffb12b':ice);
}

export function drawJudgment(ctx,c,time,x,y,width,maxHp) {
  const threshold=Math.max(0,...Object.values(c.conviction ?? {}));
  const red=c.verdict?.end>time;
  if (!red && !threshold) return;
  ctx.save();
  if (threshold>0) {
    const size=width*clamp(threshold/maxHp);
    ctx.fillStyle='#260e28ba';
    ctx.fillRect(x,y,size,9);
    ctx.fillStyle='#100b26';
    ctx.fillRect(x+size-1.8,y-1,3.6,11);
    ctx.fillStyle=red?'#ffcc70':'#bdfaff';
    ctx.fillRect(x+size-.85,y-1,1.7,11);
    ctx.beginPath();
    ctx.moveTo(x+size-3,y-2);
    ctx.lineTo(x+size+3,y-2);
    ctx.lineTo(x+size,y+2);
    ctx.fill();
  }
  const offset=c.championId==='lesley' && c.ranks.R>0 ? 20 : 0;
  ctx.translate(x+width+17+offset,y+5);
  const pulse=red ? (.5+.5*Math.cos((c.verdict.end-time)*tau*2))**2 : 0;
  ctx.scale(.9+pulse*.16,.9+pulse*.16);
  if(red) {
    for(let i=0;i<9;i++) {
      const phase=(time*1.7+i*.37)%1;
      const x=Math.cos(i*2.4)*10;
      mist(ctx,x,-phase*17,11,18,-x*.04,'#ff2508',1-phase);
      glow(ctx,x,-phase*15,5*(1-phase),'#ff4714');
    }
  }
  insignia(ctx,red,pulse);
  ctx.restore();
}

// Reuse a soft, irregular brush across the guard, blade fumes and impact smoke.
// Two rotated noise layers keep the outer edge wispy without a per-frame filter.
const mistBrushes=new Map();
function hash(i) {
  const x=Math.sin(i*123.456+15.7)*9876.543;
  return x-Math.floor(x);
}
function noise(x,y) {
  const n=Math.floor(x)+71*Math.floor(y);
  const ramp=u=>u*u*(3-2*u);
  const u=ramp(x-Math.floor(x)), v=ramp(y-Math.floor(y));
  return (hash(n)*(1-u)+hash(n+1)*u)*(1-v)+(hash(n+71)*(1-u)+hash(n+72)*u)*v;
}
function mist(ctx,x,y,w,h,angle,color,opacity) {
  if(!mistBrushes.has(color)) {
    const stamp=document.createElement('canvas');
    stamp.width=stamp.height=96;
    const surface=stamp.getContext('2d'), pixels=surface.createImageData(96,96);
    const rgb=parseInt(color.slice(1),16);
    for(let j=0;j<96;j++) for(let i=0;i<96;i++) {
      const a=i/48-1,b=j/48-1,k=(96*j+i)*4;
      const u=a*3,v=b*4+Math.sin(a*5);
      const cloud=noise(u,v)*.6+noise(2*u,2*v)*.28+noise(5*u,5*v)*.12;
      pixels.data[k]=rgb>>16;
      pixels.data[k+1]=(rgb>>8)&255;
      pixels.data[k+2]=rgb&255;
      pixels.data[k+3]=255*clamp(1-a*a-b*b)**1.6*clamp((cloud-.18)*1.65);
    }
    surface.putImageData(pixels,0,0);
    mistBrushes.set(color,stamp);
  }
  ctx.save();
  ctx.translate(x,y);ctx.rotate(angle);
  ctx.globalAlpha*=opacity;
  ctx.drawImage(mistBrushes.get(color),-w/2,-h/2,w,h);
  ctx.restore();
}

// Sample a blade path in local coordinates. Its normal tapers both ends to a
// point. Offset filaments separate from the silver edge as the wake dissipates.
function wake(ctx,point,width,tint,t,detail=12) {
  const hot=tint===ember, rim=hot?'#ffbb58':ice;
  const n=32;
  const nodes=[];
  for(let i=0;i<=n;i++) {
    const u=i/n;
    const [x,y]=point(u);
    const [x1,y1]=point(u+.001);
    const d=Math.hypot(x1-x,y1-y)||1;
    nodes.push({x,y,nx:(y-y1)/d,ny:(x1-x)/d,w:width*Math.sin(u*Math.PI)**.75});
  }
  function band(offset,thickness,color,opacity,seed=0,start=0,end=n) {
    const p=new Path2D();
    for(const sign of [1,-1]) for(let j=start;j<=end;j++) {
      const i=sign>0?j:end+start-j;
      const {x,y,nx,ny,w}=nodes[i];
      const wave=seed ? Math.sin(i*.35+seed+t*7)*.09+Math.sin(i*.91-seed-t*6)*.044 : 0;
      const z=w*(offset+wave+sign*thickness*Math.sin(Math.PI*(i-start)/(end-start))**.5);
      p.lineTo(x+nx*z,y+ny*z);
    }
    ctx.save();
    ctx.globalAlpha*=opacity;
    ctx.fillStyle=color;
    ctx.fill(p);
    ctx.restore();
  }
  band(.2,.99,tint,.095);
  band(.16,.6,tint,.21);
  band(.08,.32,tint,.36);
  band(0,.14,rim,.32);
  band(0,.054,silver,.85);
  for(let i=1;i<=detail;i++) {
    const h=hash(i);
    band((h-.28)*1.6,.009+hash(i+18)*.022,i%3?rim:silver,.22+h*.39,i,
      Math.floor(hash(i+24)*12),n-Math.floor(hash(i+48)*9));
    if(detail<9)continue;
    const {x,y,nx,ny,w}=nodes[3+Math.floor(h*26)];
    const a=(hash(i+3)-.5)*3.4*(.5+t);
    const px=x+nx*w*a,py=y+ny*w*a;
    if(i%3===0)mist(ctx,px,py,Math.abs(w)*5,Math.abs(w)*2.8,Math.atan2(-nx,ny),tint,.36);
    ctx.fillStyle=i%2?rim:silver;
    ctx.beginPath();
    ctx.ellipse(px,py,1+3*h,.35+.4*h,Math.atan2(-nx,ny),0,tau);
    ctx.fill();
  }
}

function ribbon(ctx,length,bend,width,tint,t=0) {
  wake(ctx,u=>[u*length,2*bend*u*(1-u)],width,tint,t,Math.abs(width)>8?15:5);
}

function flare(ctx,r,tint) {
  glow(ctx,0,0,r,tint,.65);
  glow(ctx,0,0,r*.4,silver,.78);
  ctx.save();
  ctx.scale(1,.075);
  glow(ctx,0,0,r*1.75,silver);
  ctx.restore();
}

export function drawMeikoEvent(ctx,v) {
  const t=clamp(v.elapsed/v.duration);
  const tint=v.empowered ? ember : blue;
  ctx.save();
  ctx.translate(v.x,v.y);
  ctx.globalCompositeOperation='lighter';
  ctx.globalAlpha*=1-t*t;
  if(v.style==='sweep') {
    ctx.translate(0,-54);
    ctx.globalAlpha*=.81;
    const r=v.range;
    ctx.rotate(tau*(1-(1-t)**3));
    for(let j=0;j<3;j++) {
      ctx.rotate(tau/3);
      wake(ctx,u=>{
        const a=(u-1)*2.87;
        const d=r*(.58+.38*Math.sqrt(u)+.04*t);
        return [d*Math.cos(a),d*Math.sin(a)];
      },-26*(1-.5*t),blue,t);
      glow(ctx,r*.97,0,22,ice,.55);
    }
  } else if(v.style==='thrust' || v.style==='cut') {
    ctx.translate(0,-63/ground);
    ctx.rotate(v.angle);
    const length=v.range;
    if(v.style==='thrust') {
      ctx.translate(17,0);
      const size=length-17;
      for(const side of [-1,1]) {
        wake(ctx,u=>[size*u,side*(.45+t*.35)*v.width*.35*Math.sin(u*Math.PI)
          *Math.cos(5*u-5*t+.8)],side*8,blue,t,9);
      }
      ribbon(ctx,size,0,11,blue,t);
      ctx.translate(size-9,0);
      flare(ctx,19*(1-t),ice);
    } else {
      // The arc follows the outer blade, ending just past the contact point.
      const start=Math.min(46,length*.38);
      const reach=Math.min(101,length-start+5);
      ctx.translate(start,0);
      wake(ctx,u=>[reach*u,(-27+18*t)*Math.sin(u*Math.PI)+12*t*u],
        -6*(1-t*.65),tint,t,6);
    }
  } else {
    ctx.scale(1,1/ground);
    if(v.style==='anchor') {
      flare(ctx,27*(1-t),blue);
      for(let i=0;i<12;i++) {
        const dir=i*2.4, f=hash(i+9);
        const x=Math.cos(dir)*(8+36*f)*t, y=Math.sin(dir)*12*t;
        mist(ctx,x,y-7*t,22+30*t,19+t*8,dir,'#988f83',.56);
        ctx.save();
        ctx.globalCompositeOperation='source-over';
        ctx.translate(x,y-75*f*t*(1-t));ctx.rotate(dir+5*t);
        ctx.fillStyle='#493e36';
        ctx.fillRect(-2,-1,2+3*f,2+f);
        ctx.fillStyle='#cebfa4';ctx.fillRect(-2,-1,3,.7);
        ctx.restore();
      }
      sparks(ctx,t,42,ice,14);
    } else {
      const death=v.style==='execute';
      ctx.translate(0,v.low?-27:-57);
      if(death) {
        // Soul fragments spiral up after the two staggered cuts cross.
        for(let i=0;i<18;i++) {
          const f=hash(i),a=i*2.4+5*t;
          const x=Math.cos(a)*(12+42*f)*Math.sin(Math.PI*t);
          const y=19-147*t*f;
          mist(ctx,x,y,28+25*t,63,a*.2,blue,.26);
          if(i%3===0)glow(ctx,x,y,8,ice,.8);
        }
      }
      if (death) ctx.globalAlpha*=.74;
      sparks(ctx,t,death?98:28,death?ice:tint,death?32:12);
      for(const side of death?[-1,1]:[1]) {
        const age=death ? (t-(side>0 ? .09 : 0))/.64 : t;
        if(age<0||age>=1)continue;
        ctx.save();
        ctx.globalAlpha*=1-age*age;
        ctx.rotate(side*.79);
        const len=(death?90:27)*(.65+.35*Math.min(1,age*5));
        ctx.translate(-len,-3);
        ribbon(ctx,len*2,death?-13:-4,death?15:4,tint,age);
        ctx.restore();
      }
      flare(ctx,(death?39:20)*(1-t)**2,tint);
    }
  }
  ctx.restore();
}

// Guard and tip, relative to the boot pivot in the 114-unit character artwork.
const rest=[-3,-54,32,-21];
const keys=[
  [0,...rest],[7,...rest],[10,-16,-46,-67,-29],[19,-17,-53,-67,-39],
  [25,-19,-47,-69,-28],[29,-18,-52,-68,-37],
  [30,-4,-54,32,-22],[31,-5,-58,33,-40],[32,-3,-64,34,-86],
  [33,-20,-94,20,-119],[34,-22,-98,18,-118],[35,-12,-74,30,-90],
  [36,-10,-65,32,-80],[37,0,-59,40,-59],[38,13,-66,47,-66],
  [39,19,-66,56,-68],[40,11,-58,47,-52],[41,3,-51,41,-29],
  [42,-4,-53,32,-29],[43,-1,-50,23,-16],[47,...rest],
  [50,...rest],[53,23,-62,60,-66],[56,4,-43,37,-49],[59,46,-64,87,-68],
  [63,6,-47,41,-55],[66,7,-53,32,-18],[69,...rest],
  [72,-1,-57,28,-77],[77,-12,-60,24,-93],[82,-12,-60,24,-93],[86,-12,-46,23,-29],
  [89,...rest],[109,...rest],[110,...rest],[115,-24,-43,-73,-29],[123,-23,-41,-71,-27],
  [129,...rest],[130,...rest],[134,1,-54,26,-22],[137,12,-82,39,-114],
  [141,32,-85,38,-96],[145,17,-68,52,-47],[148,...rest],[151,...rest],
  [158,16,-68,52,-72],[164,-6,-64,20,-81],[169,...rest],[174,...rest],
  [179,-2,-49,26,-16],[189,...rest]
];

export function drawSoulflame(ctx,c,state,time) {
  const tile=state?.meikoTile;
  if (tile==null || tile>=190) return;
  const index=keys.findIndex(k=>k[0]>=tile);
  const a=keys[Math.max(0,index-1)],b=keys[index];
  const f=(tile-a[0])/Math.max(1,b[0]-a[0]);
  const [,x,y,u,v]=a.map((p,i)=>p+(b[i]-p)*f);
  ctx.save();
  ctx.translate(c.x,c.y);
  ctx.scale(state.direction,1);
  ctx.translate(x,y);
  ctx.globalCompositeOperation='lighter';
  for(let i=0;i<11;i++) {
    const p=i/11, t=(time*2.25+i*.37)%1;
    const dx=(u-x)*p+3*t*Math.sin(i+time*9), dy=(v-y)*p-14*t;
    mist(ctx,dx,dy-4,18,22+13*t,Math.sin(6*time+i)*.52,ember,.88*(1-t));
    glow(ctx,dx,dy,10*(1-t)+3,ember,.46*(1-t));
    glint(ctx,dx,dy,2*(1-t),'#ffab43');
  }
  ctx.rotate(Math.atan2(v-y,u-x));
  ribbon(ctx,Math.hypot(u-x,v-y),-2,6,ember,time);
  ctx.restore();
}

export function drawSpiritGuard(ctx,c,time,front) {
  const guard=c.spiritGuard;
  ctx.save();
  ctx.translate(c.x,c.y);
  ctx.globalCompositeOperation='lighter';
  const fade=clamp(Math.min(time-guard.start,guard.end-time)*6);
  ctx.globalAlpha*=fade;
  // Draw the rear half beneath the sprite, so the current wraps the body.
  for(let i=0;i<3;i++) {
    const phase=3.45*time+i*tau/3;
    const orbit=u=>{
      const a=u*Math.PI+(front?0:Math.PI);
      const r=39+6*Math.cos(a-phase);
      return [r*Math.cos(a),-53+12*Math.sin(a)+33*Math.sin(a-phase)];
    };
    for(let k=0;k<9;k++) {
      const p=(k/9+time*.6)%1;
      const [x,y]=orbit(p);
      mist(ctx,x,y,50,43+16*Math.cos(k+phase),phase+k,i===1?blue:'#6731ff',.27);
    }
    ctx.save();
    ctx.globalAlpha*=.29;
    wake(ctx,orbit,6+3*Math.sin(phase),i===1?blue:'#8443ff',time,6);
    ctx.restore();
  }
  for(let j=0;j<26;j++) {
    const a=time*3+j*2.4;
    if((Math.sin(a)>0)!==front)continue;
    const v=(time*.67+hash(j))%1;
    const x=(36+11*v)*Math.cos(a), y=-14+Math.sin(a)*14-80*v;
    glow(ctx,x,y,6,ice,.4);
    glint(ctx,x,y,1.9*Math.sin(v*Math.PI),silver);
  }
  ctx.restore();
}

export function drawReel(ctx,c) {
  const dx=c.reeling.fromX-c.x,dy=(c.reeling.fromY-c.y)*ground;
  const length=Math.min(151,Math.hypot(dx,dy));
  if(length<2)return;
  ctx.save();
  ctx.globalCompositeOperation='lighter';
  ctx.translate(c.x,c.y-38);
  ctx.rotate(Math.atan2(dy,dx));
  ctx.translate(length,0);
  ctx.rotate(Math.PI);
  mist(ctx,length*.57,0,length,62,0,blue,.6);
  for(const i of [-1,0,1]) {
    ctx.translate(0,i*13);
    ribbon(ctx,length,i*15,i===0?16:6,blue,Math.hypot(dx,dy)*.01);
    ctx.translate(0,-i*13);
  }
  ctx.restore();
}

export function drawBladeWake(ctx,blade) {
  ctx.save();
  ctx.globalCompositeOperation='lighter';
  if(blade.anchored) {
    glow(ctx,0,0,17,blue,.65);
    glow(ctx,-42,0,7,ice,.38);
  }
  else {
    ctx.translate(-118,0);
    const phase=(blade.x+blade.y)*.014;
    ribbon(ctx,117,-10+Math.sin(phase)*6,9,blue,phase);
    ribbon(ctx,117,13,-4,blue,phase);
    mist(ctx,38,0,109,24,.06,blue,.57);
    glow(ctx,111,0,15,ice,.62);
  }
  ctx.restore();
}
