"""Canvas regression checks. Run from the repo with Python + Playwright Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from pathlib import Path
from playwright.sync_api import sync_playwright

class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

with ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=Path.cwd())) as server:
    Thread(target=server.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/usr/bin/chromium', headless=True)
        page = browser.new_page(viewport={'width':1440, 'height':1000})
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('response', lambda r: errors.append(str(r.status)+' '+r.url) if r.status >= 400 else None)
        page.goto(f'http://127.0.0.1:{server.server_port}/')
        page.wait_for_selector('#btn-login')
        result = page.evaluate('''async () => {
          const assets = await import('/assets/sprites/visual-assets.js');
          await assets.visualAssetsReady;
          const {prepareEffectFrames} = await import('/src/render/fx-textures.js');
          const {prepareChampionFrames} = await import('/src/render/champion-frames.js');
          const {drawImpact, drawAbilityEffect, drawCombatProjectile, drawMeleeSwing} = await import('/src/render/combat-effects.js');
          const {drawChemicalPool} = await import('/src/render/chemical-pool.js');
          const {GROUND_Y_SCALE: sy} = await import('/src/render/projection.js');
          const assert = (value, message) => { if (!value) throw Error(message); };
          let cells = 0;
          for (const frames of [prepareEffectFrames(assets.VFX_SHEET.image,6,4), prepareEffectFrames(assets.CHEMICAL_POOL_SHEET.image,5,2)]) {
            for (const frame of frames) {
              const {width:w,height:h}=frame;
              const data=frame.getContext('2d').getImageData(0,0,w,h).data;
              for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
                if(x<2||y<2||x>=w-2||y>=h-2) assert(data[(y*w+x)*4+3]===0,'nontransparent VFX gutter');
              }
              cells++;
            }
          }
          const montage=document.createElement('canvas'); montage.width=1280; montage.height=1152;
          const mc=montage.getContext('2d'); mc.fillStyle='#1b2730';mc.fillRect(0,0,1280,1152);
          let poses=0;
          for(const [heroIndex,[id,sheet]] of Object.entries(Object.entries({annalita:assets.ANNALITA_SHEET,slayther:assets.SLAYTHER_SHEET,reeva:assets.REEVA_SHEET}))) {
            const frames=prepareChampionFrames(sheet.image,id);
            assert(frames.length===100,id+' frame count');
            for(let row=0;row<10;row++) {
              const hashes=new Set();
              for(let col=0;col<10;col++) {
                const frame=frames[row*10+col];
                const pixels=frame.getContext('2d').getImageData(0,0,frame.width,frame.height).data;
                let hash=2166136261, nonempty=0;
                for(let i=0;i<pixels.length;i++) {hash=Math.imul(hash^pixels[i],16777619);if(i%4===3&&pixels[i]>96)nonempty++;}
                assert(nonempty>200,id+' empty pose '+row+','+col);
                hashes.add(hash);poses++;
                const previewRow=[1,2,9].indexOf(row);
                if(previewRow>=0)mc.drawImage(frame,col*128,(Number(heroIndex)*3+previewRow)*128,128,128);
              }
              assert(hashes.size===10,id+' duplicate poses in action '+row);
            }
          }
          montage.id='animation-proof'; document.body.append(montage);
          const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
          const ctx=canvas.getContext('2d');
          function verify(draw, inside, name) {
            ctx.reset();ctx.translate(256,256);ctx.scale(1,sy);draw(ctx);
            const pixels=ctx.getImageData(0,0,512,512).data;
            let painted=0;
            for(let y=0;y<512;y++)for(let x=0;x<512;x++) {
              if(pixels[(y*512+x)*4+3]>2) {painted++;assert(inside(x-256,y-256),name+' escaped bound '+x+','+y);}
            }
            assert(painted>0,name+' invisible');
          }
          let bounds=0;
          for(const t of [0.01,0.25,0.5,0.75,0.99]) {
            for(const style of ['annalita','slayther','reeva']) {
              verify(c=>drawImpact(c,{x:0,y:0,radius:36,style},t),(x,y)=>Math.hypot(x,y+25)<=37.5,'impact '+style);bounds++;
            }
            for(const abilityKey of ['slayther_Q','slayther_W','slayther_E','slayther_R','reeva_R']) {
              verify(c=>drawAbilityEffect(c,{x:0,y:0,radius:190,abilityKey,landing:true},t),(x,y)=>Math.hypot(x,y/sy)<=192,'AoE '+abilityKey);bounds++;
            }
            verify(c=>drawChemicalPool(c,{x:0,y:0,radius:190,elapsed:1+t,duration:5}),(x,y)=>Math.hypot(x,y/sy)<=192,'chemical pool');bounds++;
            verify(c=>drawMeleeSwing(c,{x:0,y:0,radius:130,angle:0,color:'#ffe0a0'},t),(x,y)=>Math.hypot(x,y/sy)<=132,'melee');bounds++;
            for(const empowered of [false,true]) {
              verify(c=>drawMeleeSwing(c,{x:0,y:0,radius:130,angle:1.1,style:'slayther',empowered},t),
                (x,y)=>Math.hypot(x,y/sy)<=132,'axe sweep');bounds++;
            }
            for(const angle of [0,0.7,1.57,2.8]) {
              const dx=Math.cos(angle),dy=Math.sin(angle);
              verify(c=>drawCombatProjectile(c,{}, {kind:'frostWave',startX:-150*dx,startY:-150*dy,x:150*dx,y:150*dy,radius:45}),
                (x,y)=>Math.abs(x*dx+y/sy*dy)<=152&&Math.abs(-x*dy+y/sy*dx)<=47,'frost strip');bounds++;
            }
          }
          // Pool loops without popping at the last-to-first transition.
          const {drawPoolTexture}=await import('/src/render/fx-textures.js');
          function sample(t){ctx.reset();ctx.clearRect(0,0,512,512);drawPoolTexture(ctx,t,256,256,380);return ctx.getImageData(0,0,512,512).data;}
          const before=sample(1-0.0001),after=sample(0.0001);
          let difference=0;for(let i=0;i<before.length;i++)difference+=Math.abs(before[i]-after[i]);
          assert(difference/before.length<0.1,'pool loop discontinuity');
          // Presentation panel for visual review against a dark ground surface.
          const panel=document.createElement('canvas');panel.id='vfx-proof';panel.width=1000;panel.height=650;
          const pc=panel.getContext('2d');pc.fillStyle='#202b30';pc.fillRect(0,0,1000,650);
          pc.save();pc.translate(270,260);pc.scale(1,sy);drawChemicalPool(pc,{x:0,y:0,radius:190,elapsed:1.3,duration:5});pc.restore();
          for(let i=0;i<3;i++){pc.save();pc.translate(600+i*140,240);pc.scale(1,sy);drawImpact(pc,{x:0,y:0,radius:55,style:['annalita','slayther','reeva'][i]},0.35);pc.restore();}
          pc.fillStyle='#f0efe8';pc.font='18px sans-serif';pc.fillText('Chemical pool — bounded ground surface',80,440);pc.fillText('Ice / melee / chemical impacts',550,360);
          document.body.append(panel);
          return {effectCells:cells,championPoses:poses,boundaryChecks:bounds,poolLoopMeanDifference:difference/before.length};
        }''')
        page.evaluate("document.querySelector('#vfx-proof').style.display='none';document.querySelector('#animation-proof').style.cssText='position:fixed;left:0;top:0;z-index:999999;width:1280px;height:1152px'")
        page.locator('#animation-proof').screenshot(path='/tmp/stormchasers-ten-frame-poses.png')
        page.evaluate("document.querySelector('#animation-proof').style.display='none';document.querySelector('#vfx-proof').style.cssText='position:fixed;left:0;top:0;z-index:999999;width:1000px;height:650px'")
        page.locator('#vfx-proof').screenshot(path='/tmp/stormchasers-refined-vfx.png')
        assert not errors, errors
        print(result)
        print('No browser errors or missing resources. Screenshots saved in /tmp.')
        browser.close()
