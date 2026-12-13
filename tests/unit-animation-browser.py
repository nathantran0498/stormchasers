"""Native ten-frame unit flipbooks, corpse/rubble rendering, map and zoomed input."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_): pass

with ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=Path.cwd())) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True)
        page=browser.new_page(viewport={'width':1280,'height':720},accept_downloads=True)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('response',lambda r:errors.append(str(r.status)+' '+r.url) if r.status>=400 else None)
        page.goto(f'http://127.0.0.1:{server.server_port}/')
        page.wait_for_selector('#btn-login')
        result=page.evaluate('''async () => {
          const a=await import('/assets/sprites/visual-assets.js');await a.loadAllVisualAssets();
          const {prepareMinionFrames,MinionSprite}=await import('/src/render/minion-sprite.js');
          const {prepareTurretDestruction,drawTurretDestruction}=await import('/src/render/structure-sprite.js');
          const {getSpriteBounds}=await import('/src/render/sprite-bounds.js');
          const {Camera}=await import('/src/render/camera.js');
          const {WorldRenderer}=await import('/src/render/world-renderer.js');
          const {MinimapRenderer}=await import('/src/render/minimap-renderer.js');
          const {GameWorld}=await import('/src/engine/game-world.js');
          const {createMinion}=await import('/src/engine/entities.js');
          const {dealDamage}=await import('/src/engine/combat.js');
          const {InputController}=await import('/src/input/input-controller.js');
          const {WORLD_SIZE,lanePoint}=await import('/src/data/map-config.js');
          const {GROUND_Y_SCALE}=await import('/src/render/projection.js');
          const assert=(v,m)=>{if(!v)throw Error(m)};
          const close=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' != '+b);
          let framesChecked=0,sequences=0;
          function check(frames,label) {
            for(let offset=0;offset<frames.length;offset+=10) {
              const hashes=new Set();
              for(const frame of frames.slice(offset,offset+10)) {
                const p=frame.getContext('2d').getImageData(0,0,frame.width,frame.height).data;
                let hash=2166136261;
                for(let i=0;i<p.length;i++)hash=Math.imul(hash^p[i],16777619);
                hashes.add(hash);
                const b=getSpriteBounds(frame,96);
                assert(b.width>8&&b.height>8,label+' empty frame');
                assert(b.left>0&&b.top>0&&b.left+b.width<frame.width&&b.top+b.height<frame.height,label+' clipped art '+(offset+[...frames.slice(offset,offset+10)].indexOf(frame))+' '+JSON.stringify(b));
                framesChecked++;
              }
              assert(hashes.size===10,label+' duplicate animation frames');sequences++;
            }
          }
          const groups=[];
          for(const team of ['blue','red']) {
            for(const type of ['melee','caster']) {
              const frames=prepareMinionFrames(type,team);assert(frames.length===30,'minion frame count');
              check(frames,type+team);
              assert(getSpriteBounds(frames[29],96).height<getSpriteBounds(frames[0],96).height*.7,'corpse stretched upright');
              groups.push({type,team,frames});
            }
            const frames=prepareTurretDestruction(team);check(frames,team+' turret');
            assert(getSpriteBounds(frames[9],96).height<getSpriteBounds(frames[0],96).height*.65,'rubble stretched upright');
          }
          const sample=document.createElement('canvas');sample.width=sample.height=400;const sc=sample.getContext('2d');
          const minion=createMinion('melee','blue');Object.assign(minion,{x:200,y:300,facing:0});
          const sprite=new MinionSprite();
          minion.visualEvent={type:'attack',phase:'windup',time:0,windup:.22,duration:.47};
          sprite.draw(sc,{elapsedTime:.219},minion);assert(sprite.states.get(minion).phase<5,'early release frame');
          minion.visualEvent={type:'attack',phase:'release',time:.22,duration:.25};
          sprite.draw(sc,{elapsedTime:.22},minion);close(sprite.states.get(minion).phase,5);
          minion.alive=false;minion.visualEvent={type:'death',time:.3,duration:1.2};
          sprite.draw(sc,{elapsedTime:.9},minion);assert(sprite.states.get(minion).offset===20,'missing death sequence');

          const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;canvas.style.cssText='position:fixed;inset:0;z-index:99999';document.body.append(canvas);
          const mini=document.createElement('canvas');mini.width=mini.height=176;mini.style.cssText='position:fixed;right:20px;bottom:20px;z-index:100000;width:176px;height:176px';document.body.append(mini);
          const world=new GameWorld({playerChampionId:'annalita',enemyChampionId:'slayther'}),center=lanePoint(.5);
          Object.assign(world.player,center);Object.assign(world.enemyBot,{x:center.x+240,y:center.y-150});
          world.minions=groups.map((g,i)=>Object.assign(createMinion(g.type,g.team),{x:center.x-180+i*110,y:center.y+75,facing:0}));
          const turret=world.structures.find(s=>s.team==='red'&&s.structureKind==='turret');
          Object.assign(turret,{x:center.x+310,y:center.y-40,requiresId:null});world.structures=[turret];
          const camera=new Camera();camera.resize(1280,720);camera.snapTo(center);camera.locked=false;
          new InputController({canvas,minimapCanvas:mini,camera,getWorld:()=>world,uiState:{},onHudDirty:()=>{}});
          const start={x:camera.x,y:camera.y};
          canvas.dispatchEvent(new MouseEvent('mousedown',{button:0,clientX:600,clientY:350,bubbles:true}));
          window.dispatchEvent(new MouseEvent('mousemove',{clientX:688,clientY:394,bubbles:true}));
          close(camera.x,start.x-100);close(camera.y,start.y-50/GROUND_Y_SCALE);
          window.dispatchEvent(new MouseEvent('mouseup',{button:0,clientX:688,clientY:394,bubbles:true}));
          mini.dispatchEvent(new MouseEvent('mousedown',{button:0,clientX:1172,clientY:612,bubbles:true}));
          close(camera.x,WORLD_SIZE/2);close(camera.y,WORLD_SIZE/2);
          camera.snapTo(center);
          const renderer=new WorldRenderer(canvas), minimap=new MinimapRenderer(mini);
          renderer.render(world,camera);minimap.render(world,camera);
          canvas.id='expanded-map-proof';
          window.expandedProof={canvas,mini,world,camera,renderer,minimap,groups,drawTurretDestruction,MinionSprite,createMinion,dealDamage,turret};
          return {framesChecked,sequences,attackReleaseFrame:6,zoom:camera.zoom,mapSize:WORLD_SIZE,dragAndMinimap:'passed'};
        }''')
        page.screenshot(path='/tmp/stormchasers-expanded-map.png')
        # Both actual deaths must still be rendered after combat marks them dead.
        page.evaluate('''() => {
          const p=window.expandedProof,m=p.world.minions[0];
          p.dealDamage(p.world,p.world.player,m,99999,'true');
          p.dealDamage(p.world,p.world.player,p.turret,99999,'true');
          p.world.elapsedTime=.7;p.renderer.render(p.world,p.camera);p.minimap.render(p.world,p.camera);
        }''')
        page.screenshot(path='/tmp/stormchasers-unit-deaths.png')
        assert not errors,errors
        print(result,flush=True)
        browser.close()
