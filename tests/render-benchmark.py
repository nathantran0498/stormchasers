"""Run from repo root. Timings include forced canvas readback, not display FPS."""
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
    results = page.evaluate("""async () => {
      const {GameWorld} = await import('/src/engine/game-world.js');
      const {WorldRenderer} = await import('/src/render/world-renderer.js');
      const {MinimapRenderer} = await import('/src/render/minimap-renderer.js');
      const {Camera} = await import('/src/render/camera.js');
      const {castAbility} = await import('/src/engine/ability-system.js');
      const {lanePoint} = await import('/src/data/map-config.js');
      const {createMinion} = await import('/src/engine/entities.js');
      const assets = await import('/assets/sprites/visual-assets.js');

      const canvas = document.createElement('canvas'), map = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 720;
      map.width = map.height = 200;
      const view = new WorldRenderer(canvas), mini = new MinimapRenderer(map);
      const center = lanePoint(.5), camera = Object.assign(new Camera(), center);
      const results = [];
      // Seed the isolated benchmark page and script both sides for repeatable casts.
      let seed = 987;
      Math.random = () => ((seed = (1664525*seed + 1013904223) >>> 0) / 4294967296);
      for (const size of [1,3,5]) for(const scale of [1,.7]) {
        seed=987;
        const world = new GameWorld({
          playerChampionId:'verosa', enemyChampionId:'reeva',
          allies:['slayther','freya','arin','annalita'].slice(0,size-1),
          opponents:['lucius','lesley','azzann','ciara'].slice(0,size-1)
        });
        await assets.prepareMatchAssets(world.champions.map(c=>c.championId));
        world.champions.forEach((c,i) => Object.assign(c, {
          x:center.x + (i%2 ? 90 : -90), y:center.y + Math.floor(i/2)*80,
          isPlayer:true, ranks:{Q:1,W:1,E:1,R:1}
        }));
        for (const team of ['blue','red']) {
          for (let n=0; n<12; n++) {
            const m = createMinion(['melee','caster','caster','siege'][n%4],team);
            if (n<8) {
              m.x = center.x + (team==='blue' ? -1 : 1)*(60+n*20);
              m.y = center.y - 200 + n*50;
            }
            world.minions.push(m);
          }
        }
        view.renderScale=scale;
        canvas.width=1280*scale;
        canvas.height=720*scale;
        const times = [];
        for (let i=-15; i<200; i++) {
          if (i===1 || i===30) {
            const aim = i===1 ? {...center, targetId:world.player.id} : center;
            for (const c of world.champions) castAbility(world,c,i===1 ? 'W' : 'R',aim);
          }
          world.step(.016);
          const start = performance.now();
          camera.x = center.x + Math.sin(i*.035)*880;
          view.render(world,camera);
          if (i%3===0) mini.render(world,camera);
          // Flush deferred Canvas work before stopping the timer.
          view.ctx.getImageData(0,0,1,1);
          mini.ctx.getImageData(0,0,1,1);
          if (i>=0) times.push(performance.now()-start);
        }
        times.sort((a,b)=>a-b);
        results.push({mode:size+'v'+size,scale, frames:times.length, medianMs:times[100],
          p95Ms:times[190], maxMs:times.at(-1), over33ms:times.filter(t=>t>33.33).length});
      }
      return results;
    }""")
    browser.close()
    for result in results:
        print(result)
