"""Verify alignment, hover, focus, updates and cleanup of the player's active effects."""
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
    page = browser.new_page(viewport={'width': 1280, 'height': 720})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    page.wait_for_selector('#btn-login')
    page.evaluate("""async () => {
      const {GameWorld} = await import('/src/engine/game-world.js');
      const {HudUI} = await import('/src/ui/hud.js');
      const {applyTimedEffect,applyToxinStacks} = await import('/src/engine/status-effects.js');
      document.querySelector('#champ-select-screen').hidden=true;
      document.querySelector('#game-screen').classList.remove('hidden');
      const root = document.querySelector('#hud-root');
      const world = new GameWorld({playerChampionId:'ciara',enemyChampionId:'reeva',
        allies:['barnard'], opponents:['slayther']});
      const hud=new HudUI(root,{camera:{locked:true},uiState:{}});
      const p=world.player, ally=world.champions.find(c=>c.championId==='barnard');
      const enemy=world.champions.find(c=>c.championId==='slayther');
      Object.assign(p,{level:8,skillPoints:0,ranks:{Q:4,W:1,E:2,R:1}});
      hud.show();
      hud.update(world);
      const before = root.querySelector('.hud-bars').getBoundingClientRect().top;
      applyTimedEffect(p,{type:'wardArmor',tag:ally.id,value:40,remaining:3},ally);
      applyTimedEffect(p,{type:'frenzy',charges:2,remaining:4},p);
      p.potionUntil=7;
      applyToxinStacks(p,world.enemyBot,3);
      applyTimedEffect(p,{type:'slow',tag:'slayther_e_slow',pct:.3,remaining:2},enemy);
      hud.update(world);
      if (before!==root.querySelector('.hud-bars').getBoundingClientRect().top) throw Error('shifted deck');
      Object.assign(window,{hud,world,p});
      await document.fonts.ready;
      await Promise.all([...root.querySelectorAll('.hud-status img')].map(el=>el.decode()));
    }""")
    assert page.locator('.hud-buffs .hud-status').count()==3
    assert page.locator('.hud-debuffs .hud-status').count()==2
    for effect, source in [('potion','Self'),('wardArmor','Barnard · Ally'),('toxin','Reeva · Enemy')]:
        badge=page.locator(f'[data-effect="{effect}"]')
        badge.hover()
        tip=badge.locator('[role="tooltip"]')
        assert tip.is_visible() and source in tip.inner_text()
    page.evaluate("""()=>{
      const toxin=document.querySelector('[data-effect="toxin"]');
      p.effects.find(e=>e.type==='toxin').stacks=5;
      hud.update(world);
      if (!toxin.isConnected || toxin.querySelector('b').textContent!=='5') throw Error('lost hover');
    }""")
    page.mouse.move(1,1)
    page.locator('[data-effect="slow"]').focus()
    assert 'Slayther' in page.locator('[data-effect="slow"] [role="tooltip"]').inner_text()
    for width in (1280, 600):
        page.set_viewport_size({'width':width,'height':720})
        page.evaluate("""()=>{
          p.skillPoints=1;
          hud.update(world);
          const rect=s=>document.querySelector(s).getBoundingClientRect();
          const left=rect('.hud-buffs .hud-status'),right=rect('.hud-debuffs .hud-status');
          const deck=rect('.hud-abilities-row');
          if(Math.abs(left.left-deck.left)>1 || Math.abs(right.right-deck.right)>1 ||
             left.bottom>rect('.hud-skill-points').top) throw Error('status alignment');
        }""")
    page.evaluate("p.alive=false;hud.update(world)")
    assert not page.locator('.hud-status').count()
    page.evaluate("p.alive=true;hud.update(world);hud.hide()")
    assert not page.locator('.hud-status').count()
    assert not errors, errors
    browser.close()
print('Status strip alignment, hover, focus, stack refresh and cleanup passed.')
