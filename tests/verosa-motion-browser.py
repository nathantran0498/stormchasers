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
 const {VEROSA_ACTIONS,loadAllVisualAssets}=await import('/assets/sprites/visual-assets.js');
 await loadAllVisualAssets();
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
 canvas.width=320;canvas.height=240;
 const image=VEROSA_ACTIONS.image;
 if(image.naturalWidth!==3200||image.naturalHeight!==4080) throw Error('bad atlas');
 const hashes=new Set(), edges=[];
 for(let i=0;i<170;i++){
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
 const world=new GameWorld({playerChampionId:'verosa',enemyChampionId:'slayther'});
 const a=world.player;
 const original=ctx.drawImage.bind(ctx);
 ctx.drawImage=(...args)=>{
   if(args[0]===renderer.blendCanvas){
     const m=ctx.getTransform();
     const sx=Math.hypot(m.a,m.b)*args[7]/args[3],sy=Math.hypot(m.c,m.d)*args[8]/args[4];
     if(Math.abs(sx-120/144)>1e-8||Math.abs(sy-120/144)>1e-8)throw Error('scale drift '+sx+' '+sy);
     scales.add([sx,sy].join(','));
   }
   return original(...args);
 };
 for(const facing of [0,Math.PI])for(const kind of ['idle','run','attack','Q','W','E','R','stun','death']){
   a.facing=facing;a.alive=kind!=='death';
   a.effects=kind==='stun'?[{type:'stun',remaining:2}]:[];
   const slot=a.def.abilities[kind];
   const wind=kind==='attack'?a.def.stats.attackWindup:slot?.castTime??0;
   const duration=wind? .3:.45;
   for(let i=0;i<300;i++){
     world.elapsedTime=i*.01;
     if(kind==='run')a.x+=.84;
     a.visualEvent=kind==='idle'||kind==='run'?null:{time:world.elapsedTime<wind?0:wind,phase:world.elapsedTime<wind?'windup':'release',windup:wind,duration:world.elapsedTime<wind?wind:duration,type:slot?'cast':kind,slot:kind};
     a.pendingAction=slot&&world.elapsedTime<wind?{slot:kind,releaseAt:wind}:null;
     view.drawChampion(ctx,world,a);
     const pose=renderer.states.get(a);
     tiles.add(pose.direction+"/"+pose.verosaTile);
   }
 }
 if(hashes.size!==168||edges.length||tiles.size!==336||scales.size!==1)throw Error('Verosa atlas regression');
 return {unique:hashes.size,edge:[...new Set(edges)],directionalFrames:tiles.size,scales:[...scales]};
 }"""))
 browser.close()
