"""Visible sprite heights, calm breathing, foot registration and pose transitions."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
from pathlib import Path
import json
from playwright.sync_api import sync_playwright

class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=Path.cwd())) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True)
        page=browser.new_page(viewport={'width':1280,'height':720},accept_downloads=True)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('response',lambda r:errors.append(str(r.status)+' '+r.url) if r.status>=400 else None)
        page.goto(f'http://127.0.0.1:{server.server_port}/');page.wait_for_selector('#btn-login')
        result=page.evaluate('''async()=>{
          const a=await import('/assets/sprites/visual-assets.js');await a.loadAllVisualAssets();
          const {prepareChampionFrames}=await import('/src/render/champion-frames.js');
          const {getSpriteBounds}=await import('/src/render/sprite-bounds.js');
          const {ChampionSprite}=await import('/src/render/champion-sprite.js');
          const {prepareTurretSprite,drawTurretSprite}=await import('/src/render/structure-sprite.js');
          const {getChampionDrawHeight,TURRET_DRAW_HEIGHT}=await import('/assets/sprites/unit-sizes.js');
          const {GameWorld}=await import('/src/engine/game-world.js');
          const {InputController}=await import('/src/input/input-controller.js');
          const {MinionSprite}=await import('/src/render/minion-sprite.js');
          const {createMinion}=await import('/src/engine/entities.js');
          const {GROUND_Y_SCALE}=await import('/src/render/projection.js');
          const {getChampionDef}=await import('/src/data/champions/index.js');
          const assert=(value,message)=>{if(!value)throw Error(message)};
          const targets={annalita:116.5,slayther:125,reeva:114};
          const report=[];
          const instances={};
          for(const [id,sheet]of Object.entries({annalita:a.ANNALITA_SHEET})) {
            const frames=prepareChampionFrames(sheet.image,id);
            const b=frames.neutralBounds,w=frames[0].width,h=frames[0].height;
            const source=frames[0].getContext('2d').getImageData(0,0,w,h).data;
            let changed=0;
            for(let f=0;f<10;f++) {
              assert(JSON.stringify(getSpriteBounds(frames[f]))===JSON.stringify(b),id+' idle bounds jitter');
              const data=frames[f].getContext('2d').getImageData(0,0,w,h).data;
              for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
                const index=(y*w+x)*4;
                let different=false;for(let channel=0;channel<4;channel++)if(source[index+channel]!==data[index+channel])different=true;
                if(different){
                  changed++;
                  assert(y>b.top+b.height*.2&&y<b.top+b.height*.65,id+' head or legs moved');
                  assert(x>b.left+b.width*.2&&x<b.left+b.width*.76,id+' weapon/outer silhouette moved');
                }
              }
            }
            assert(changed>0,id+' breathing is missing');
            // Every action retains padding in its cache but not in its draw call.
            for(const frame of frames){const f=frame.spriteBounds;assert(f.left>0&&f.top>0&&f.left+f.width<w&&f.top+f.height<h,id+' clipped action');}
            const canvas=document.createElement('canvas');canvas.width=400;canvas.height=320;
            const ctx=canvas.getContext('2d'),native=ctx.drawImage.bind(ctx);let drawArgs;
            const sprite=new ChampionSprite();
            ctx.drawImage=(...args)=>{if(args[0]===sprite.blendCanvas)drawArgs=args;return native(...args)};
            const world=new GameWorld({playerChampionId:id,enemyChampionId:'slayther'}),unit=world.player;
            unit.x=200;unit.y=260;
            sprite.draw(ctx,world,unit);
            assert(Math.abs(drawArgs[8]-targets[id])<1e-9,id+' neutral height is not exact');
            assert(Math.abs(drawArgs[6]+drawArgs[8])<1e-9,id+' feet not at ground anchor');
            assert(drawArgs[1]>0&&drawArgs[2]>0&&drawArgs[3]<w&&drawArgs[4]<h,id+' transparent margins not cropped');
            const first=ctx.getImageData(0,0,400,320).data.slice();
            for(let t=.1;t<=9.6;t+=.1){ctx.clearRect(0,0,400,320);world.elapsedTime=t;sprite.draw(ctx,world,unit);assert(Math.abs(drawArgs[8]-targets[id])<1e-9,id+' idle height varies');}
            ctx.clearRect(0,0,400,320);world.elapsedTime=14.4;sprite.draw(ctx,world,unit);
            const loop=ctx.getImageData(0,0,400,320).data;
            assert(first.every((value,index)=>value===loop[index]),id+' breathing loop does not close');
            const picked=InputController.prototype.pickUnitAt.call({}, {player:unit,getAllUnits:()=>[unit]},unit.x,unit.y-(targets[id]-8)/GROUND_Y_SCALE,{championsOnly:true});
            assert(picked===unit,id+' updated head click region does not match height');
            // Run -> idle keeps the old pose initially, then settles over 200ms.
            world.elapsedTime=15;unit.x+=15;sprite.draw(ctx,world,unit);
            assert(sprite.states.get(unit).row===1,id+' run row missing');
            world.elapsedTime=15.01;sprite.draw(ctx,world,unit);
            assert(sprite.states.get(unit).transitionMix===0,id+' idle snapped immediately');
            world.elapsedTime=15.22;sprite.draw(ctx,world,unit);
            assert(sprite.states.get(unit).row===0&&sprite.states.get(unit).transitionMix===1,id+' idle failed to settle');
            assert(sprite.states.get(unit).poseLift===0,id+' feet still bob at rest');
            report.push({champion:id,visibleHeight:getChampionDrawHeight(id),idleFrames:10,breathPeriod:4.8,headFeetWeapon:'stable'});
            instances[id]={sprite:new ChampionSprite(),unit:{...unit,x:0,y:0,visualEvent:null,effects:[],facing:0},def:getChampionDef(id)};
          }
          for(const id of ['reeva','slayther']){
            const unit=new GameWorld({playerChampionId:id,enemyChampionId:'annalita'}).player;
            const proof=new ChampionSprite(), surface=document.createElement('canvas').getContext('2d');
            const idle=new Set(), scale=targets[id]/144;
            surface.drawImage=(image,x,y,w,h,left,top,width,height)=>{
              if(image!==proof.blendCanvas)return;
              assert(width/w===scale && height/h===scale,id+' changed scale');
              assert(Math.abs(top+224*scale)<1e-9,id+' feet moved');
            };
            for(let i=0;i<=8;i++){
              proof.draw(surface,{elapsedTime:i*.3},unit);
              idle.add(proof.states.get(unit)[id+'Tile']);
            }
            assert(idle.size===8&&proof.states.get(unit)[id+'Tile']===0,id+' idle cycle');
            report.push({champion:id,visibleHeight:targets[id],idleFrames:8,breathPeriod:2.4});
            instances[id]={sprite:new ChampionSprite(),unit:{...unit,x:0,y:0,facing:0},def:getChampionDef(id)};
          }
          const towerReport=[];
          for(const team of ['blue','red']) {
            const sprite=prepareTurretSprite(a.UNIT_SHEET.image,team),bounds=getSpriteBounds(sprite);
            assert(bounds.left===0&&bounds.top===0&&bounds.width===sprite.width&&bounds.height===sprite.height,team+' turret not tightly cropped');
            const c=document.createElement('canvas');c.width=c.height=400;
            const ctx=c.getContext('2d');let args;const native=ctx.drawImage.bind(ctx);ctx.drawImage=(...values)=>{args=values;native(...values)};ctx.translate(200,300);drawTurretSprite(ctx,a.UNIT_SHEET.image,team);
            assert(args[4]===285&&TURRET_DRAW_HEIGHT===285,team+' turret visible height not 285');
            assert(args[2]+args[4]===0,team+' turret ground anchor wrong');
            towerReport.push({team,visibleHeight:285});
          }
          const board=document.createElement('canvas');board.width=1280;board.height=720;board.id='idle-height-proof';board.style.cssText='position:fixed;inset:0;z-index:999999';document.body.append(board);
          const bc=board.getContext('2d');
          const minionSprite=new MinionSprite();
          const melee=createMinion('melee','blue'),caster=createMinion('caster','blue');
          Object.assign(melee,{x:575,y:290,facing:0});Object.assign(caster,{x:615,y:290,facing:0});
          function drawProof(time){
            const bg=bc.createLinearGradient(0,0,0,720);bg.addColorStop(0,'#142735');bg.addColorStop(1,'#07131d');bc.fillStyle=bg;bc.fillRect(0,0,1280,720);
            bc.fillStyle='#e8d6af';bc.font='700 29px "Be Vietnam Pro"';bc.fillText('STORMCHASERS  /  IDLE & SCALE',48,62);
            bc.fillStyle='#9db5c2';bc.font='400 15px "Be Vietnam Pro"';bc.fillText('One neutral pose. Subtle torso breathing. Fixed head, feet and weapon.',48,95);
            bc.strokeStyle='#516370';bc.lineWidth=1;bc.beginPath();bc.moveTo(40,580);bc.lineTo(1240,580);bc.stroke();
            const columns=[['annalita',90],['slayther',210],['reeva',330]];
            for(const [id,x]of columns){const instance=instances[id];bc.save();bc.scale(2,2);instance.unit.x=x;instance.unit.y=290;instance.sprite.draw(bc,{elapsedTime:time},instance.unit);bc.restore();
              bc.fillStyle='#e9dfc8';bc.font='600 20px "Be Vietnam Pro"';bc.textAlign='center';bc.fillText(instance.def.name,x*2,628);bc.fillStyle='#9fbdcd';bc.font='400 15px "Be Vietnam Pro"';bc.fillText(targets[id]+' units',x*2,657);}
            bc.save();bc.scale(2,2);bc.translate(480,290);drawTurretSprite(bc,a.UNIT_SHEET.image,'blue');bc.restore();
            bc.fillStyle='#e9dfc8';bc.font='600 20px "Be Vietnam Pro"';bc.textAlign='center';bc.fillText('Turret',960,628);bc.fillStyle='#9fbdcd';bc.font='400 15px "Be Vietnam Pro"';bc.fillText('285 units / 400 range',960,657);
            bc.save();bc.scale(2,2);minionSprite.draw(bc,{elapsedTime:time},melee);minionSprite.draw(bc,{elapsedTime:time},caster);bc.restore();
            bc.fillStyle='#e9dfc8';bc.font='600 20px \"Be Vietnam Pro\"';bc.fillText('Minions',1190,628);bc.fillStyle='#9fbdcd';bc.font='400 13px \"Be Vietnam Pro\"';bc.fillText('2x previous size',1190,657);
            bc.textAlign='left';bc.fillStyle='#58798d';bc.font='400 10px "Be Vietnam Pro"';bc.fillText('ACTUAL RENDERED SILHOUETTES  /  2x VIEW',48,701);
          }
          drawProof(0);
          window.idleProof={board,drawProof};
          return {champions:report,turrets:towerReport};
        }''')
        page.locator('#idle-height-proof').screenshot(path='/tmp/stormchasers-idle-heights.png')
        Path('/tmp/stormchasers-heights-after.json').write_text(json.dumps(result,indent=2))
        if errors:raise RuntimeError(errors)
        print(json.dumps(result),flush=True)
        # Short review artifact; does not change gameplay or sprite assets.
        with page.expect_download(timeout=20000) as download:
            page.evaluate('''async()=>{
              const {board,drawProof}=window.idleProof;
              const stream=board.captureStream(30),recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9',videoBitsPerSecond:4000000});
              const chunks=[];recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
              const done=new Promise(resolve=>recorder.onstop=resolve);recorder.start();const start=performance.now();
              await new Promise(resolve=>{function frame(now){const elapsed=(now-start)/1000;drawProof(elapsed);if(elapsed>=9.6){recorder.stop();resolve();return;}requestAnimationFrame(frame);}requestAnimationFrame(frame)});
              await done;stream.getTracks().forEach(t=>t.stop());
              const link=document.createElement('a');link.href=URL.createObjectURL(new Blob(chunks,{type:'video/webm'}));link.download='idle-heights.webm';link.click();
            }''')
        download.value.save_as('/tmp/stormchasers-idle-heights.webm')
        browser.close()
