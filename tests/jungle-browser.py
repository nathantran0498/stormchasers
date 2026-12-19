"""Exercise the actual blind draft, inventory hotkeys, cooldown and upgrades."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass

with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='.')) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever,daemon=True).start()
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    page=browser.new_page(viewport={'width':1440,'height':900})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(f'http://127.0.0.1:{server.server_port}')
    page.fill('#summoner-name','JungleTest')
    page.click('#btn-login')
    page.click('#mode-5v5')
    assert page.locator('[data-seat]').count()==10
    page.click('[data-lane="Jungle"]')
    page.click('[data-pick-player="arin"]')
    page.click('#btn-start-match')
    page.wait_for_selector('iframe',timeout=55000)
    frame=page.frames[-1]
    frame.wait_for_function('typeof ready!=="undefined"&&ready')
    assert frame.evaluate("me.position==='Jungle' && battle.heroes.length===10")
    frame.click('#map')
    page.keyboard.press('p')
    frame.dblclick('.eq-catalog [aria-label="Hunter’s Fang"]')
    frame.click('.eq-close')
    slots=frame.locator('#inventory button')
    slots.first.drag_to(slots.last)
    assert frame.evaluate("me.inventory[5]==='ad1'")
    frame.evaluate("""()=>{
      const b=allCamps[0].bodies[0];
      heroP=me.p=[b.p[0]-300,b.p[1]];cam=heroP.slice();follow=false;playing=false;
      draw();
    }""")
    x,y=frame.evaluate('screen(allCamps[0].bodies[0].p)')
    page.mouse.move(x,y-30)
    page.keyboard.press('1')
    assert frame.evaluate('allCamps[0].bodies[0].hp===1')
    page.keyboard.press('6')
    assert frame.evaluate('allCamps[0].bodies[0].hp===460/800 && flash.damage===340')
    frame.evaluate('me.level=18;updateBelt()')
    assert '1880 true damage' in slots.last.get_attribute('title')
    frame.evaluate('heroP=me.p=pad;me.gold=2200;playing=true;centerHero()')
    page.keyboard.press('p')
    frame.wait_for_selector('.eq-details:has-text("Deal 1880 true damage")')
    frame.dblclick('.eq-catalog [aria-label="Stalker’s Edge"]')
    frame.dblclick('.eq-catalog [aria-label="Fang of the Wild Hunt"]')
    frame.click('.eq-close')
    assert frame.evaluate("me.inventory[5]==='ad3' && me.smiteReady>now")
    frame.click('#leave')
    page.wait_for_selector('#mode-3v3')
    page.click('#mode-3v3')
    assert page.locator('[data-seat]').count()==6 and not page.locator('[data-lane]').count()
    assert not errors,errors
    print('Draft, buy, drag, Smite, upgrade, cooldown and 3v3 isolation passed')
    browser.close()
