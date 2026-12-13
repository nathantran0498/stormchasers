"""Check live rune timers, simultaneous minor cooldowns, scoreboard and match cleanup."""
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
      document.querySelector('#champ-select-screen').hidden=true;
      document.querySelector('#game-screen').classList.remove('hidden');
      const world=new GameWorld({playerChampionId:'ciara',enemyChampionId:'reeva',
        allies:['barnard','annalita'],opponents:['antares','arin'],
        runes:{primary:'trance',secondary:'finisher',minors:['resolve','impact','pursuit']}});
      const hud=new HudUI(document.querySelector('#hud-root'),{camera:{locked:true},uiState:{}});
      const p=world.player;
      Object.assign(p,{level:8,skillPoints:0,ranks:{Q:4,W:1,E:2,R:1}});
      world.elapsedTime=120;
      p.runes.charges=3;
      Object.assign(p.runes.ready,{trance:126.2,finisher:145,resolve:124,impact:131,pursuit:144});
      hud.show();
      hud.update(world);
      Object.assign(window,{hud,world,p});
      await document.fonts.ready;
    }""")
    assert page.locator('.hud-runes .rune-clock').all_text_contents()==['6.2','25']
    assert page.locator('.hud-debuffs [data-minor]').count()==3
    assert page.locator('[data-minor=resolve] b').inner_text()=='4'
    page.locator('[data-minor=impact]').hover()
    assert 'Heavy Impact' in page.locator('[data-minor=impact] [role=tooltip]').inner_text()
    page.locator('.hud-runes [data-rune=finisher]').hover()
    assert '3 charges' in page.locator('.hud-runes .rune-tip:visible').inner_text()
    assert page.evaluate("""()=>{
      const rect=sel=>document.querySelector(sel).getBoundingClientRect();
      return rect('.hud-runes').right<=rect('.hud-center-deck').left &&
        rect('.hud-runes [data-rune=finisher] .rune-tip').bottom<=rect('.hud-abilities-row').top;
    }""")
    page.evaluate('hud.toggleScoreboard(true); hud.update(world)')
    assert page.locator('.board-runes .rune-sigil').count()==12
    assert page.locator('.board-runes .rune-clock').count()==0
    for row in page.locator('.match-board tbody tr').all():
        assert row.locator('.rune-bonus').count()==3
        for icon in row.locator('.match-rune').all():
            icon.hover()
            assert icon.locator('[role=tooltip]').is_visible()
    for width in [1280, 390]:
        page.set_viewport_size({'width':width,'height':720})
        assert page.evaluate("""()=>{
          const rect=el=>el.getBoundingClientRect();
          const board=rect(document.querySelector('.match-board'));
          return board.top>=0 && board.bottom<=innerHeight &&
            rect(document.querySelector('.hud-equipment')).right<=rect(document.querySelector('.hud-bottom-center')).right &&
            [...document.querySelectorAll('.board-runes')].every(pair=>
              rect(pair.lastElementChild).right<=rect(pair.parentElement.nextElementSibling).left);
        }""")
    page.evaluate('hud.toggleScoreboard(false); world.elapsedTime=127; p.runes.ready.finisher=0; hud.update(world)')
    assert page.locator('.hud-runes .rune-clock').all_text_contents()==['','']
    assert page.locator('.hud-debuffs [data-minor]').count()==2
    page.evaluate('world.elapsedTime=145; hud.update(world)')
    assert page.locator('.hud-debuffs [data-minor]').count()==0
    page.evaluate('hud.hide()')
    assert page.locator('.hud-runes .match-rune').count()==0
    assert not errors, errors
    browser.close()
