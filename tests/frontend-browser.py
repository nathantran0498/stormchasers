"""End-to-end launcher, blind-pick and portable-save regressions.
Run from repository root with Python Playwright and system Chromium.
"""
import json
import re
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_): pass

def check_images(page, screen):
    result=page.evaluate('''async () => {
      const images=[...document.images].filter(image=>image.getBoundingClientRect().width>0 && image.getBoundingClientRect().height>0);
      await Promise.all(images.map(image=>image.decode()));
      return images.map(image=>{
        const box=image.getBoundingClientRect();
        return {source:image.currentSrc.slice(0,100),width:image.naturalWidth,height:image.naturalHeight,
          rasterScale:Math.max(box.width/image.naturalWidth,box.height/image.naturalHeight)*devicePixelRatio,
          vector:image.currentSrc.startsWith('data:image/svg+xml')};
      });
    }''')
    assert result,screen
    for image in result:
        assert image['width']>0 and image['height']>0,(screen,image)
        assert image['vector'] or image['rasterScale']<=1.05,(screen,'upscaled bitmap',image)

with ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=Path.cwd())) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True)
        context=browser.new_context(accept_downloads=True,viewport={'width':1440,'height':900},device_scale_factor=2)
        errors=[]
        def watch(page):
            page.on('pageerror',lambda error:errors.append(str(error)))
            page.on('response',lambda r:errors.append(str(r.status)+' '+r.url) if r.status>=400 else None)
        page=context.new_page();watch(page)
        base=f'http://127.0.0.1:{server.server_port}/'
        page.goto(base)
        expect(page.locator('#btn-login')).to_be_visible()
        # Native portraits must retain every source pixel, not a small thumbnail.
        native=page.evaluate('''async () => {
          const {CHAMPION_ASSETS}=await import('/assets/sprites/champions.js');
          const {PORTRAIT_SHEET}=await import('/assets/sprites/visual-assets.js');
          const sheet=await PORTRAIT_SHEET.ready, width=sheet.naturalWidth/2, height=sheet.naturalHeight;
          const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
          const ctx=canvas.getContext('2d',{willReadFrequently:true});const sizes={};
          for(const [column,id] of ['slayther','reeva'].entries()) {
            const portrait=new Image();portrait.src=CHAMPION_ASSETS[id].portrait;await portrait.decode();
            if(portrait.naturalWidth!==width || portrait.naturalHeight!==height)throw Error(id+' lost native resolution');
            ctx.drawImage(sheet,column*width,0,width,height,0,0,width,height);
            const expected=ctx.getImageData(0,0,width,height).data;
            ctx.clearRect(0,0,width,height);ctx.drawImage(portrait,0,0);
            const actual=ctx.getImageData(0,0,width,height).data;
            if(!actual.every((value,index)=>value===expected[index]))throw Error(id+' portrait pixels changed');
            sizes[id]=[portrait.naturalWidth,portrait.naturalHeight];
          }
          return sizes;
        }''')
        check_images(page,'login avatars at 2x DPI')
        assert page.locator('html').get_attribute('lang')=='en'
        expect(page.locator('#btn-login')).to_contain_text('ENTER LOBBY')
        page.screenshot(path='/tmp/stormchasers-login.png')
        page.locator('#btn-login').click()
        expect(page.locator('#login-message')).to_contain_text('2 to 24')
        page.locator('#summoner-name').fill('Bão Đông')
        page.locator('[name=avatar][value=reeva]').check()
        page.locator('#btn-login').click()
        expect(page.locator('.sc-welcome h1')).to_have_text('Bão Đông')
        check_images(page,'home at 2x DPI')
        expect(page.locator('#mode-3v3')).to_be_disabled()
        expect(page.locator('#mode-5v5')).to_be_disabled()
        assert page.locator('#mode-3v3').evaluate("element=>getComputedStyle(element).filter")=='grayscale(1)'
        page.screenshot(path='/tmp/stormchasers-home.png')
        page.locator('#mode-1v1').click()
        expect(page.locator('#btn-start-match')).to_be_disabled()
        assert page.locator('.bp-champion-name').all_text_contents()==['Annalita','Antares','Arin','Barnard','Reeva','Slayther']
        assert page.locator('[data-pick-enemy]').count()==0
        assert not re.search(r'Annalita|Antares|Arin|Barnard|Reeva|Slayther',page.locator('.bp-enemy').inner_text())
        assert page.locator('.bp-enemy img').count()==0
        checks=0
        for hero in ['annalita','antares','arin','barnard','reeva','slayther']:
            page.locator(f'[data-pick-player={hero}]').click()
            check_images(page,hero+' blind pick at 2x DPI')
            page.locator('.bp-heading h1').hover()
            page.screenshot(path=f'/tmp/stormchasers-select-{hero}-sharp.png')
            for slot in ['P','Q','W','E','R']:
                button=page.locator(f'[data-overview={slot}]')
                button.hover()
                expect(page.locator('#bp-ability-tooltip')).to_be_visible()
                description=page.locator('#bp-ability-tooltip').inner_text()
                assert not re.search(r'\d|%|cooldown|mana|năng lượng|hồi chiêu|\bAD\b|\bAP\b',description,re.I),description
                assert not re.search(r'Annalita|Antares|Arin|Barnard|Reeva|Slayther',page.locator('.bp-enemy').inner_text())
                checks+=1
        page.locator('[data-pick-player=reeva]').click()
        page.locator('[data-overview=W]').focus()
        expect(page.locator('#bp-ability-tooltip')).to_be_visible()
        page.screenshot(path='/tmp/stormchasers-blind-pick.png')
        page.locator('[data-overview=W]').press('Escape')
        expect(page.locator('#bp-ability-tooltip')).to_be_hidden()
        page.locator('#btn-start-match').click()
        expect(page.locator('.sc-loading h1')).to_have_text('The battlefield calls.')
        assert page.locator('#champ-select-screen').evaluate('element=>element.scrollTop')==0
        expect(page.locator('.sc-loading-card')).to_have_count(2)
        expect(page.locator('.sc-loading-card.blue h2')).to_have_text('Reeva')
        check_images(page,'loading at 2x DPI')
        assert page.locator('.sc-loading-card.red h2').inner_text() in ['Annalita','Antares','Arin','Barnard','Reeva','Slayther']
        page.screenshot(path='/tmp/stormchasers-loading.png')
        expect(page.locator('#world-canvas')).to_be_visible(timeout=10000)
        check_images(page,'in-game HUD at 2x DPI')
        page.locator('[data-rankup=Q]').click()
        with page.expect_download() as download_info: page.locator('#btn-save-game').click()
        download=download_info.value
        downloaded_path='/tmp/stormchasers-frontend-save.json'
        download.save_as(downloaded_path)
        saved=json.loads(Path(downloaded_path).read_text())
        assert saved['profile']=={'name':'Bão Đông','avatar':'reeva'}
        player=next(c for c in saved['match']['champions'] if c['isPlayer'])
        assert player['championId']=='reeva' and player['ranks']['Q']==1
        assert saved['match']['elapsedTime']>0
        page.locator('#btn-quit-match').click()
        expect(page.locator('#btn-resume')).to_be_visible()
        expect(page.locator('#save-title')).to_contain_text('Reeva')
        page.reload()
        expect(page.locator('#summoner-name')).to_have_value('Bão Đông')
        expect(page.locator('[name=avatar][value=reeva]')).to_be_checked()
        # Invalid uploads must leave the previous valid save intact.
        previous=page.evaluate("localStorage.getItem('stormchasers.save.v1')")
        page.locator('#save-upload').set_input_files({'name':'bad.json','mimeType':'application/json','buffer':b'{broken'})
        expect(page.locator('#save-message')).to_contain_text('Unable to read')
        assert page.evaluate("localStorage.getItem('stormchasers.save.v1')")==previous
        # A portable save can restore a nonzero timestamp and champion progression.
        saved['match']['elapsedTime']=126.25
        saved['match']['nextWaveTime']=180
        player=next(c for c in saved['match']['champions'] if c['isPlayer'])
        player['level']=6;player['ranks']['Q']=2;player['hp']=321;player['cs']=17
        payload=json.dumps(saved,ensure_ascii=False).encode()
        page.locator('#save-upload').set_input_files({'name':'Stormchasers-save.json','mimeType':'application/json','buffer':payload})
        expect(page.locator('#save-title')).to_contain_text('Reeva')
        expect(page.locator('.sc-save-summary')).to_contain_text('02:06')
        expect(page.locator('.sc-save-summary')).to_contain_text('17 CS')
        page.screenshot(path='/tmp/stormchasers-home-with-save.png')
        page.locator('#btn-resume').click()
        expect(page.locator('#world-canvas')).to_be_visible()
        expect(page.locator('#hud-level')).to_have_text('6')
        expect(page.locator('#hud-cs')).to_have_text('17')
        expect(page.locator('#hud-timer')).to_have_text(re.compile(r'02:0[6-9]'))
        expect(page.locator('#hud-portrait')).to_have_attribute('alt','Reeva')
        # Ability controls must bind the restored world rather than the old match.
        page.locator('[data-cast=E]').click()
        page.locator('#btn-quit-match').click()
        expect(page.locator('#btn-resume')).to_be_visible()
        page.locator('#btn-sign-out').click()
        expect(page.locator('#btn-login')).to_be_visible()
        # A second device starts with no local profile, then imports the same file.
        mobile_context=browser.new_context(viewport={'width':390,'height':844},device_scale_factor=2)
        mobile=mobile_context.new_page();watch(mobile);mobile.goto(base)
        expect(mobile.locator('#btn-login')).to_be_visible()
        check_images(mobile,'mobile login avatars at 2x DPI')
        mobile.screenshot(path='/tmp/stormchasers-login-mobile.png')
        assert mobile.locator('#summoner-name').input_value()==''
        mobile.locator('#save-upload').set_input_files({'name':'Stormchasers-save.json','mimeType':'application/json','buffer':payload})
        expect(mobile.locator('#btn-resume')).to_be_visible()
        assert mobile.evaluate('document.documentElement.scrollWidth<=innerWidth')
        mobile.screenshot(path='/tmp/stormchasers-home-mobile.png')
        mobile.locator('#mode-1v1').click()
        mobile.locator('[data-pick-player=annalita]').click()
        check_images(mobile,'mobile blind pick at 2x DPI')
        mobile.locator('[data-overview=R]').click()
        expect(mobile.locator('#bp-ability-tooltip')).to_be_visible()
        tip=mobile.locator('#bp-ability-tooltip').bounding_box()
        assert tip['x']>=0 and tip['x']+tip['width']<=390.5,tip
        assert mobile.evaluate('document.documentElement.scrollWidth<=innerWidth')
        mobile.screenshot(path='/tmp/stormchasers-blind-pick-mobile.png')
        assert not errors,errors
        print({'overviewTooltips':checks,'lockedModes':2,'blindUntilLoading':True,'portableSaveResume':True,'desktopAndMobile':'passed','nativePortraits':native,'imageQuality':'no broken or upscaled bitmap images at 2x DPI'})
        mobile_context.close();context.close();browser.close()
