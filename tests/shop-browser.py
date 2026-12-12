"""Run from the project root with Python Playwright and Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=Path.cwd())) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever,daemon=True).start()
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    page=browser.new_page(viewport={'width':1440,'height':900})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    page.wait_for_selector('#btn-login')
    page.evaluate("""async()=>{
      const {EquipmentShop}=await import('/src/ui/equipment-shop.js');
      const {GameWorld}=await import('/src/engine/game-world.js');
      const dialog=document.querySelector('#equipment-shop').cloneNode(false);
      document.body.replaceChildren(dialog);
      window.shop=new EquipmentShop(dialog);
      window.w=new GameWorld({playerChampionId:'meiko',enemyChampionId:'reeva'});
      shop.open(w);
    }""")
    def gold(value):
        page.evaluate('g=>{w.player.gold=g;shop.updateGold()}',value)
    def item(i, area='.eq-catalog'):
        return page.locator(f'{area} [data-item="{i}"]').first
    def inventory():
        return page.evaluate('w.player.inventory')
    def shot(label):
        page.mouse.move(1,1)
        page.locator('#equipment-shop').screenshot(path='/tmp/equipment-'+label+'.png')
    gold(4000)
    page.locator('[data-filter="4"]').click()
    for i in range(76,80):
        item(i).click()
        expect(page.locator('.eq-tree .eq-children > .eq-branch > [data-item]').first).to_be_visible()
        expect(page.locator('[data-buy]')).to_be_enabled()
        shot('Armor'+str(i))
    gold(1500)
    page.locator('[data-filter="6"]').click()
    expect(page.locator('.eq-catalog .eq-art-boots')).to_have_count(6)
    item(71).click()
    expect(page.locator('.eq-details')).to_contain_text('-10%')
    shot('Boots')
    item(70).dblclick()
    assert inventory()==['boots']
    expect(page.locator('[data-buy]')).to_have_text('Boot limit reached')
    item(71).click()
    expect(page.locator('[data-buy]')).to_have_text('Buy · 900 G')
    item(71).dblclick()
    item(72).dblclick()
    assert inventory()==['clarity']
    expect(page.locator('[data-buy]')).to_be_disabled()
    page.locator('[data-undo]').click()
    page.locator('[data-undo]').click()
    assert inventory()==[]
    page.locator('[data-filter="1"]').click()
    gold(500)
    item(5).click()
    expect(page.locator('.eq-details [data-item]')).to_have_count(1)
    shot('I')
    item(18).click()
    expect(page.locator('.eq-tree [data-item="15"]')).to_have_count(2)
    expect(item(21,'.eq-upgrades')).to_be_visible()
    item(18).dblclick()
    assert not inventory()
    shot('II')
    item(21).click()
    expect(page.locator('.eq-tree [data-item]')).to_have_count(8)
    expect(page.locator('.eq-upgrades')).to_have_count(0)
    shot('III')
    item(15,'.eq-tree').hover()
    expect(page.locator('.eq-tip')).to_contain_text("Hunter's Crossbow")
    page.locator('#equipment-shop').screenshot(path='/tmp/equipment-hover.png')
    item(15,'.eq-tree').dblclick()
    assert inventory()==['crossbow']
    assert item(18,'.eq-tree').get_attribute('data-price')=='975'
    assert item(5).evaluate("e=>e.classList.contains('eq-unaffordable')")
    gold(975)
    assert not item(18,'.eq-tree').evaluate("e=>e.classList.contains('eq-unaffordable')")
    item(18,'.eq-tree').dblclick()
    assert inventory()==['arbalest']
    item(18,'.eq-tree').click()
    expect(page.locator('.eq-details h2')).to_have_text('Gale Arbalest')
    gold(5000)
    item(21,'.eq-upgrades').dblclick()
    assert inventory()==['storm']
    page.locator('[data-undo]').click()
    assert inventory()==['arbalest']
    item(5).dblclick()
    assert inventory()==['arbalest','brittle']
    page.evaluate("w.player.inventory=Array(6).fill('brittle');shop.render()")
    item(15).dblclick()
    assert inventory()==['brittle']*6
    assert not errors,errors
    browser.close()
    print('Shop tree, tooltip, prices, double-click, full inventory and undo passed')
