"""Check cache reuse and invalidation without relying on machine-specific FPS."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from pathlib import Path
from playwright.sync_api import sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


with ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=Path.cwd())) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', headless=True)
    page = browser.new_page()
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    page.wait_for_selector('#btn-login')
    page.evaluate("""async () => {
      const {Camera} = await import('/src/render/camera.js');
      const {WorldRenderer} = await import('/src/render/world-renderer.js');
      const {MinimapRenderer} = await import('/src/render/minimap-renderer.js');
      const {GameWorld} = await import('/src/engine/game-world.js');
      const {HudUI} = await import('/src/ui/hud.js');
      const {TargetPanelUI} = await import('/src/ui/target-panel.js');
      const assets=await import("/assets/sprites/visual-assets.js");
      await assets.prepareMatchAssets(["verosa","reeva","freya","lesley","lucius","barnard"]);
      const world = new GameWorld({playerChampionId:'verosa', enemyChampionId:'reeva',
        allies:['freya','lesley'], opponents:['lucius','barnard']});
      const camera = new Camera();
      camera.snapTo(world.player);
      const canvas = document.createElement('canvas');
      canvas.width=1280; canvas.height=720;
      const view = new WorldRenderer(canvas);
      const mm = document.createElement('canvas');
      mm.width=mm.height=200;
      const mini = new MinimapRenderer(mm);
      function render() {
        view.render(world, camera);
        mini.render(world, camera);
      }
      render();
      const tiles = [...view.terrain.tiles.values()];
      const first = mini.background;
      render();
      if (!tiles.length || tiles.some(t => ![...view.terrain.tiles.values()].includes(t)) ||
          !first || first !== mini.background) throw Error('static art was rebuilt');
      if (view.championSprite.states.get(world.player).pose) throw Error('unused transition copy');
      const pose = view.championSprite.states.get(world.player);
      const blit = pose.surface.drawImage.bind(pose.surface);
      let copies = 0;
      pose.surface.drawImage = (...args) => { copies++; blit(...args); };
      render();
      world.player.effects.push({type:'polymorph', remaining:1});
      render();
      world.player.effects.pop();
      render();
      if (copies || pose.cachedTile !== 0) throw Error('idle tile was overwritten');
      world.elapsedTime += .4;
      render();
      if (copies !== 1 || pose.cachedTile === 0) throw Error('stale breathing frame');
      const turret = world.structures.find(s => s.team !== world.player.team && s.structureKind==='turret');
      camera.snapTo(turret);
      render();
      const normal = view.ranges.normal;
      turret.attackTargetId = world.player.id;
      render();
      if (!normal || !view.ranges.locked || view.ranges.locked === normal) throw Error('stale turret aggro');
      turret.attackTargetId = null;
      camera.snapTo(world.player);
      for (let i=0; i<20; i++) {
        camera.x += 320;
        render();
        if (view.terrain.tiles.size > 35) throw Error('unbounded terrain cache');
      }
      camera.snapTo(world.player);
      render();
      const old = new Set(view.terrain.tiles.values());
      camera.zoom *= 1.5;
      const oldSurfaces = new Set([...old].map(t=>t.canvas));
      mm.width=mm.height=240;
      render();
      if (![...view.terrain.tiles.values()].some(t=>oldSurfaces.has(t.canvas)))
        throw Error('zoom reallocated all tiles');
      camera.snapTo(turret);
      render();
      if (!view.ranges.normal || view.ranges.normal === normal) throw Error('stale turret scale');
      if ([...view.terrain.tiles.values()].some(t=>old.has(t)) || mini.background.width!==240)
        throw Error('stale zoom or minimap');
      const drawn = [];
      const originalText = view.ctx.fillText;
      view.ctx.fillText = text=>drawn.push(text);
      const stamp = {type:'floatingText', x:camera.x, y:camera.y, duration:1, elapsed:.1, text:'near'};
      view.drawVfx(view.ctx,{vfx:[stamp,{...stamp,x:camera.x+5000,text:'far'}]});
      view.ctx.fillText = originalText;
      if (drawn.join()!=='near') throw Error('incorrect local effect culling');
      const activeTiles = [...view.terrain.tiles.values()];
      view.terrain.dispose();
      if (view.terrain.tiles.size || view.terrain.spare.length ||
          activeTiles.some(t=>t.canvas.width)) throw Error('tile surfaces retained after disposal');
      const root = document.createElement('div'), target = document.createElement('div');
      const hud = new HudUI(root,{camera,uiState:{hoveredAbilitySlot:'W'}});
      const panel = new TargetPanelUI(target);
      world.selectedTargetId=world.player.id;
      world.addFeedMessage('test','normal');
      const update = () => {hud.update(world); panel.update(world)};
      update();
      const observer = new MutationObserver(()=>{});
      for (const node of [root,target]) observer.observe(node,{subtree:true,childList:true});
      update();
      if (observer.takeRecords().length) throw Error('replaced unchanged text');
      world.player.gold=987;
      world.player.hp-=50;
      world.addFeedMessage('changed','normal');
      update();
      if (root.querySelector('#hud-gold').textContent!=='987 G' ||
          !root.querySelector('#hud-feed').textContent.includes('changed') ||
          !target.querySelector('.tp-hp-text').textContent.startsWith(String(Math.ceil(world.player.hp))))
        throw Error('stale UI');

      const duel=new GameWorld({playerChampionId:'meiko',enemyChampionId:'reeva'});
      duel.player.ranks={Q:1,W:1,E:1,R:1};
      hud.update(duel);
      if (root.querySelector('.mana-bar').style.display!=='none' ||
          root.querySelector('[data-cost]:not(.hidden)') ||
          root.querySelector('#hud-tooltip').textContent.includes('Mana'))
        throw Error('Meiko still displays mana');
      const label=slot=>root.querySelector('[data-cost="'+slot+'"]:not(.hidden)')?.textContent;
      duel.player.spiritGuard={start:0,end:3};
      hud.update(duel);
      if(label('W')!=='HOLD') throw Error('guard timing missing');
      duel.elapsedTime=2;
      hud.update(duel);
      if(label('W')!=='END') throw Error('guard recast missing');
      delete duel.player.spiritGuard;
      duel.player.thrownBlade={anchored:true};
      hud.update(duel);
      if(label('E')!=='DASH') throw Error('blade recast missing');
    }""")
    browser.close()
print('Terrain, minimap, champion buffers, HUD and target panel passed.')
