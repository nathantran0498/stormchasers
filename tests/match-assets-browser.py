"""Check match-only loading, bitmap scaling and release in Chromium."""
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
      const art = await import('/assets/sprites/visual-assets.js');
      const all = Object.entries(art).filter(([key])=>key.endsWith('_ACTIONS') && key!=='SIEGE_ACTIONS');
      const active = () => all.filter(([,sheet])=>sheet.image);
      const check = (ok,reason)=>{if(!ok)throw Error(reason)};
      check(active().length===0,'lobby retains action sheets');
      await art.prepareMatchAssets(['reeva','reeva','lucius']);
      check(active().length===2,'duplicate pick or unrelated sheet');
      const reeva = art.REEVA_ACTIONS.image;
      const picks=['reeva','lucius','annalita','slayther','verosa','freya','arin','azzann','ciara','lesley'];
      await art.prepareMatchAssets(picks.slice(0,6));
      check(art.REEVA_ACTIONS.image.width===reeva.width*.75,'3v3 texture resolution');
      await art.prepareMatchAssets(picks);
      check(active().length===10,'missing match sheet');
      const compact = art.REEVA_ACTIONS.image;
      check(compact.width===reeva.width*.5,'texture resolution');
      const bytes=active().reduce((n,[,s])=>n+s.image.width*s.image.height*4,0);
      const {GameWorld} = await import('/src/engine/game-world.js');
      const {WorldRenderer} = await import('/src/render/world-renderer.js');
      const {Camera} = await import('/src/render/camera.js');
      const {lanePoint}=await import('/src/data/map-config.js');
      const world=new GameWorld({playerChampionId:picks[0],enemyChampionId:picks[1],
        allies:picks.slice(2,6),opponents:picks.slice(6)});
      const camera=Object.assign(new Camera(),lanePoint(.5));
      const view=new WorldRenderer(document.createElement('canvas'));
      world.champions.forEach((c,i)=>Object.assign(c,{x:camera.x+(i%5-2)*165,y:camera.y+Math.floor(i/5)*200}));
      for (const scale of [1,.85,.7]) {
        view.canvas.width=camera.width*scale;
        view.canvas.height=camera.height*scale;
        view.renderScale=scale;
        view.render(world,camera);
        for(const c of world.champions) check(view.championSprite.states.has(c),'missing pose '+c.name);
      }
      art.releaseMatchAssets();
      check(!active().length && compact.width===0,'bitmap still open');
      await art.prepareMatchAssets(['meiko','barnard']);
      check(active().length===2 && art.MEIKO_ACTIONS.image && art.BARNARD_ACTIONS.image,'second match');
      return {champions:picks.length,compactMiB:bytes/2**20,fullMiB:bytes/.5**2/2**20};
    }""")
    print(results)
    browser.close()
