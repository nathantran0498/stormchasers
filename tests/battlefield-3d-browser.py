"""Exercise the live WebGL pipeline with real combat actions. Optionally export review frames."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import os
from playwright.sync_api import sync_playwright


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


with ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=Path.cwd())) as server:
    Thread(target=server.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path="/usr/bin/chromium", args=["--enable-unsafe-swiftshader"]
        )
        page = browser.new_page(viewport={"width": 960, "height": 540})
        errors = []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(f"http://127.0.0.1:{server.server_port}/")
        page.wait_for_selector("#btn-login")
        page.evaluate("""async () => {
          const { WorldRenderer } = await import('/src/render/world-renderer.js');
          const { Camera } = await import('/src/render/camera.js');
          const { GameWorld } = await import('/src/engine/game-world.js');
          const { lanePoint } = await import('/src/data/map-config.js');
          const { createMinion } = await import('/src/engine/entities.js');
          const { castAbility, updateAbilityCasts, updateZones, updateChampionLeaps, onAbilityProjectileHit } = await import('/src/engine/ability-system.js');
          const { tryBasicAttack, updateBasicAttackWindups, updateProjectiles, dealDamage } = await import('/src/engine/combat.js');
          const canvas=document.createElement('canvas');
          canvas.width=960;canvas.height=540;
          canvas.style.cssText='position:fixed;inset:0;z-index:99999';
          document.body.append(canvas);
          const renderer=new WorldRenderer(canvas), scene=renderer.battlefield;
          if(!scene)throw Error('Expected WebGL');
          const camera=new Camera();camera.resize(960,540);
          const center=lanePoint(.5);camera.snapTo(center);
          let world;
          window.act=(id,slot)=>{
            world=new GameWorld({playerChampionId:id,enemyChampionId:id==='slayther'?'annalita':'slayther'});
            const u=world.player, target=world.enemyBot;
            Object.assign(u,{x:center.x-62,y:center.y,facing:0,mana:999,ranks:{Q:1,W:1,E:1,R:1}});
            Object.assign(target,{x:center.x+62,y:center.y,facing:Math.PI});
            world.structures=[world.structures[0]];
            Object.assign(world.structures[0],{x:center.x+235,y:center.y-110});
            world.minions=['caster','melee'].map((type,i)=>Object.assign(createMinion(type,i?'red':'blue'),{x:center.x-110+185*i,y:center.y+110}));
            const ab=u.def.abilities[slot];
            const ok=slot==='AA'?tryBasicAttack(world,u,target):castAbility(world,u,slot,
              ab.targetType.startsWith('unit_enemy')?{targetId:target.id}:{x:target.x,y:target.y}).ok;
            if(!ok)throw Error('Failed action '+id+slot);
          };
          window.step=(dt)=>{
            world.elapsedTime+=dt;
            updateBasicAttackWindups(world);updateAbilityCasts(world);updateChampionLeaps(world,dt);
            updateProjectiles(world,dt,onAbilityProjectileHit);updateZones(world,dt);world.updateVfx(dt);
            renderer.render(world,camera);
            if(scene.gl.info.render.triangles<1000)throw Error('Missing scene geometry');
            for(const {mesh,used} of scene.batches.values()){
              if(!mesh.instanceMatrix.array.subarray(0,used*16).every(Number.isFinite))throw Error('Invalid model transform');
            }
          };
          window.lineup=()=>{
            const heroes=['annalita','slayther','reeva'].map((id,i)=>{
              const hero=new GameWorld({playerChampionId:id,enemyChampionId:'slayther'}).player;
              Object.assign(hero,{x:center.x+(i-1)*120,y:center.y,facing:1.18+i*.12});
              return hero;
            });
            world.champions=heroes;world.structures=[];world.minions=[];world.projectiles=[];world.zones=[];world.vfx=[];
            camera.zoom=2.55;camera.y=center.y-72;
            renderer.render(world,camera);
          };
          window.destroyUnits=()=>{
            for(const u of [world.structures[0],...world.minions])dealDamage(world,world.player,u,99999,'true');
          };
          window.checkRig=()=>{
            for(const u of [...world.minions,...world.champions]){
              const rig=scene.rigs.get(u);
              let mesh;rig.root.traverse(n=>{if(n.isSkinnedMesh)mesh=n;});
              if(mesh.skeleton.bones.length!==13||!mesh.material.map||!mesh.material.normalMap||!mesh.material.roughnessMap||mesh.geometry.index.count<20000)
                throw Error('Incomplete textured skeletal model: '+u.name);
              if(!mesh.skeleton.boneMatrices.every(Number.isFinite))throw Error('Invalid bone transform');
            }
          };
          window.checkRubble=()=>{
            const rig=scene.rigs.get(world.structures[0]);
            if(rig.root.userData.mount.position.y>1)throw Error('Turret did not collapse');
          };
        }""")
        output = os.getenv("STORMCHASERS_REVIEW_DIR")
        if output:
            Path(output).mkdir(parents=True, exist_ok=True)
        for hero in ["annalita", "reeva", "slayther"]:
            for slot in ["AA", "Q", "W", "E", "R"]:
                page.evaluate("([id,slot]) => act(id,slot)", [hero, slot])
                page.evaluate("() => {for(let i=0;i<12;i++) step(.08);checkRig()}")
                if output and slot == "W":
                    page.locator("canvas").last.screenshot(path=str(Path(output) / f"{hero}.png"))
        page.evaluate("() => {destroyUnits(); for(let i=0;i<21;i++)step(.08);checkRubble()}")
        if output:
            page.evaluate("lineup()")
            page.locator("canvas").last.screenshot(path=str(Path(output) / "champions.png"))
        assert not errors, errors
        browser.close()
        print(
            "WebGL verified for three champions, 15 combat actions, minion deaths and turret collapse."
        )
