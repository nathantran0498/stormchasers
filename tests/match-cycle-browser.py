"""Run five short 3v3 fights and abandon a duel, without reloading the tab."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from pathlib import Path
from playwright.sync_api import sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


teams = [
    ['lucius', 'meiko', 'arin', 'ciara', 'lesley', 'reeva'],
    ['freya', 'antares', 'annalita', 'slayther', 'barnard', 'verosa'],
]

with ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=Path.cwd())) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', headless=True)
    page = browser.new_page(viewport={'width': 1280, 'height': 720})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    page.wait_for_function("!!document.querySelector('#btn-login')")
    session = page.context.new_cdp_session(page)
    page.evaluate("""async () => {
      const {ChampSelectUI}=await import('/src/ui/champ-select.js');
      const {WorldRenderer}=await import('/src/render/world-renderer.js');
      const {lanePoint}=await import('/src/data/map-config.js');
      const {handleUnitDeath}=await import('/src/engine/combat.js');
      const {SAVE_STORAGE_KEY}=await import('/src/persistence/save-game.js');
      const art=await import('/assets/sprites/visual-assets.js');
      const sheets=Object.entries(art).filter(([key])=>key.endsWith('_ACTIONS') && key!=='SIEGE_ACTIONS').map(([,s])=>s);
      window.active=()=>sheets.filter(s=>s.image);
      const store=Storage.prototype.setItem;
      window.writes=0;
      Storage.prototype.setItem=function(k,v){
        if(k===SAVE_STORAGE_KEY) writes++;
        return store.call(this,k,v);
      };
      window.save=()=>JSON.parse(localStorage.getItem(SAVE_STORAGE_KEY));
      // Skip random draft timers only. Use the normal loading screen and match loop.
      const show=ChampSelectUI.prototype.showHome;
      ChampSelectUI.prototype.showHome=function(...args){
        window.lobby=this;
        return show.apply(this,args);
      };
      window.refs=[];
      window.frames=[];
      const draw=WorldRenderer.prototype.render;
      WorldRenderer.prototype.render=function(world,...args){
        if (window.match?.deref()!==world) {
          window.match=new WeakRef(world);
          refs.push(match,new WeakRef(this));
        }
        frames.push(performance.now());
        return draw.call(this,world,...args);
      };
      window.fight=()=>{
        const w=match.deref();
        w.nextWaveTime=0;
        w.step(.02);
        const center=lanePoint(.5);
        [...w.champions,...w.minions].forEach((c,i)=>Object.assign(c,{
          x:center.x+(c.team==='blue'?-110:110),y:center.y+(i%7-3)*55
        }));
        frames.length=0;
      };
      window.finish=()=>{
        const w=match.deref();
        const nexus=w.structures.find(s=>s.team==='red' && s.structureKind==='nexus');
        handleUnitDeath(w,nexus,w.player);
      };
      document.querySelector('#summoner-name').value='Replay';
      document.querySelector('#btn-login').click();
    }""")
    for i, picks in enumerate(teams * 2 + [teams[0], ['meiko', 'barnard']]):
        page.evaluate("""ids=>{
          frames.length=0;
          lobby.size=ids.length/2;
          lobby.showLoading({playerChampionId:ids[0],enemyChampionId:ids[1],
            allies:ids.slice(2,4),opponents:ids.slice(4)});
        }""", picks)
        page.wait_for_function('frames.length>=2')
        assert page.evaluate('active().length') == len(picks)
        assert page.evaluate('active().every(s=>s.density===(lobby.size===3 ? .75 : 1))')
        if len(picks) == 6:
            assert page.evaluate('active().every(s=>s.image.width===2400 && s.image.height%3===0)')
        page.keyboard.press('p')
        page.wait_for_function("document.querySelector('#equipment-shop').open")
        page.keyboard.press('Escape')
        page.wait_for_function("!document.querySelector('#equipment-shop').open")
        page.evaluate('fight()')
        page.wait_for_function('frames.length>=90')
        assert page.evaluate('writes') == i + 1
        print(i+1, page.evaluate("""()=>{
          const ms=frames.slice(10).map((t,i)=>t-frames[i+9]).sort((a,b)=>a-b);
          return {MiB:Math.round(active().reduce((n,s)=>n+s.image.width*s.image.height*4,0)/2**20),
            p95Ms:ms[Math.floor(ms.length*.95)],over33ms:ms.filter(v=>v>33).length};
        }"""), flush=True)
        if len(picks) == 2:
            page.evaluate("document.querySelector('#btn-quit-match').click()")
        else:
            page.evaluate('finish()')
            page.wait_for_function("!!document.querySelector('#btn-back-cs')")
            assert page.evaluate("""async () => {
              const count=frames.length;
              for(let i=0;i<4;i++) await new Promise(requestAnimationFrame);
              return frames.length===count && !active().length;
            }""")
            if i == 2:
                page.evaluate("document.querySelector('#btn-play-again').click()")
                assert page.evaluate("lobby.screen==='pick' && lobby.size===3")
                page.evaluate("document.querySelector('#btn-back-home').click()")
            else:
                page.evaluate("document.querySelector('#btn-back-cs').click()")
        assert page.evaluate("lobby.screen==='home' && !active().length")
        page.evaluate("new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))")
        # Drop the last painted frame and ask Chromium to collect only in the test.
        session.send('HeapProfiler.collectGarbage')
        assert page.evaluate("refs.every(ref=>!ref.deref())"), 'Old world or renderer is still referenced'
        assert not errors, errors
        games = min(i + 1, 5)
        assert page.evaluate('[writes,save().games,save().history.length]') == [games+1, games, games]
        # Winning twice and destroying structures also awards mission XP.
        assert page.evaluate('save().xp === save().history.reduce((n, h) => n + h.xp, 0)')
        print(session.send('Memory.getDOMCounters'),flush=True)
    browser.close()
