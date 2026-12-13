from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright
from pathlib import Path

class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=Path.cwd())) as server, sync_playwright() as pw:
 Thread(target=server.serve_forever,daemon=True).start()
 browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True)
 p=browser.new_page();p.goto(f'http://127.0.0.1:{server.server_port}/');p.wait_for_selector('#btn-login')
 print(p.evaluate("""async()=>{
 const {MEIKO_ACTIONS,loadAllVisualAssets}=await import('/assets/sprites/visual-assets.js');
 await loadAllVisualAssets();
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
 canvas.width=320;canvas.height=240;
 const image=MEIKO_ACTIONS.image;
 if(image.naturalWidth!==3200||image.naturalHeight!==5040) throw Error('bad atlas');
 const hashes=new Set(), edges=[];
 for(let i=0;i<210;i++){
   if(i===8||i===9)continue;
   ctx.clearRect(0,0,320,240);
   ctx.drawImage(image,i%10*320,Math.floor(i/10)*240,320,240,0,0,320,240);
   const pixels=new Uint32Array(ctx.getImageData(0,0,320,240).data.buffer);
   let hash=0,count=0;
   for(let j=0;j<pixels.length;j++){
     if((pixels[j]>>>24)<32) continue;
     if(j%320===0||j%320===319||j<320||j>=320*239)edges.push(i);
     hash=Math.imul(hash^pixels[j],16777619);
     count++;
   }
   if(count<1200)throw Error('empty '+i);
   hashes.add(hash);
 }
 const {WorldRenderer}=await import('/src/render/world-renderer.js');
 const view=new WorldRenderer(canvas),renderer=view.championSprite,scales=new Set(),tiles=new Set();
 const {GameWorld}=await import('/src/engine/game-world.js');
 const world=new GameWorld({playerChampionId:'meiko',enemyChampionId:'slayther'});
 const a=world.player;
 const original=ctx.drawImage.bind(ctx);
 ctx.drawImage=(...args)=>{
   if(args[0]===renderer.blendCanvas){
     const m=ctx.getTransform();
     const sx=Math.hypot(m.a,m.b)*args[7]/args[3],sy=Math.hypot(m.c,m.d)*args[8]/args[4];
     if(Math.abs(sx-114/144)>1e-8||Math.abs(sy-114/144)>1e-8)throw Error('scale drift '+sx+' '+sy);
     scales.add([sx,sy].join(','));
   }
   return original(...args);
 };
 for(const facing of [0,Math.PI])for(const action of ['idle','run','attack','Q','W','E','dash','sweep','R','stun','death']){
   const kind=action==='dash'?'E':action==='sweep'?'Q':action;
   a.spiritGuard=kind==='W'?{start:0,end:3}:null;
   a.facing=facing;a.alive=kind!=='death';
   a.effects=kind==='stun'?[{type:'stun',remaining:2}]:[];
   const slot=a.def.abilities[kind];
   const wind=kind==='attack'?a.def.stats.attackWindup:slot?.castTime??0;
   const duration=wind? .3:.45;
   for(let i=0;i<300;i++){
     world.elapsedTime=i*.01;
     if(kind==='run')a.x+=.84;
     a.visualEvent=kind==='idle'||kind==='run'?null:{sweep:action==='sweep',reel:action==='dash',time:world.elapsedTime<wind?0:wind,phase:world.elapsedTime<wind?'windup':'release',windup:wind,duration:world.elapsedTime<wind?wind:duration,type:slot?'cast':kind,slot:kind};
     a.pendingAction=slot&&world.elapsedTime<wind?{slot:kind,releaseAt:wind}:null;
     view.drawChampion(ctx,world,a);
     const pose=renderer.states.get(a);
     tiles.add(pose.direction+"/"+pose.meikoTile);
   }
 }
 if(hashes.size!==208||edges.length||tiles.size!==416||scales.size!==1)throw Error(JSON.stringify([hashes.size,edges.slice(0,4),tiles.size,scales.size]));
 const target=world.enemyBot;
 Object.assign(target,{x:150,y:190});
 const bars=[],ticks=[];
 const fill=ctx.fillRect.bind(ctx);
 ctx.fillRect=(x,y,w,h)=>{
   if(h===9 && w===84)bars.push([x,y]);
   if(h===11 && w===1.7)ticks.push(x+.85);
   fill(x,y,w,h);
 };
 const plate=time=>{
   world.elapsedTime=time;
   ctx.clearRect(0,0,320,240);
   view.drawChampionBar(ctx,world,target);
   return canvas.toDataURL();
 };
 const clear=plate(0);
 target.verdict={id:a.id,end:8};
 const red=plate(0);
 if(clear===red || red===plate(.25) || clear!==plate(8))throw Error('Verdict pulse or expiry');
 const {computeUnitStats}=await import('/src/engine/stats.js');
 target.conviction={[a.id]:computeUnitStats(target).maxHp/4};
 const normal=plate(8);
 if(normal===clear || ticks.length!==1 || Math.abs(ticks[0]-129)>.001)throw Error('Conviction threshold');
 const {updateMeiko}=await import('/src/engine/meiko.js');
 target.convictionEnds={[a.id]:12};
 const marked=plate(7.99);
 world.elapsedTime=8;
 updateMeiko(world);
 if(marked===normal || plate(8)!==normal || plate(11.99)!==normal || target.verdict)
   throw Error('Verdict must return to steady blue Conviction at 8s');
 world.elapsedTime=12;
 updateMeiko(world);
 if(plate(12)!==clear)throw Error('Expired Conviction still visible');
 if(bars.length!==9 || !bars.every(([x,y])=>x===bars[0][0]&&y===bars[0][1]))throw Error('HP plate displaced');
 return {stableBars:bars.length,unique:hashes.size,edge:[...new Set(edges)],directionalFrames:tiles.size,scales:[...scales]};
 }"""))
 browser.close()
