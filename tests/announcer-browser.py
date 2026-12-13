"""Real kill -> announcer -> ACE, plus all presentation tiers and mobile bounds."""
import re
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_): pass

with ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=Path.cwd())) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True)
        page=browser.new_page(viewport={'width':1440,'height':900})
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.on('response',lambda r:errors.append(str(r.status)+' '+r.url) if r.status>=400 else None)
        page.goto(f'http://127.0.0.1:{server.server_port}/')
        expect(page.locator('#btn-login')).to_be_visible()
        page.locator('#summoner-name').fill('Stormchaser')
        page.locator('#btn-login').click()
        page.locator('#mode-1v1').click()
        page.locator('[data-pick-player=annalita]').click()
        # Seed a deterministic combat fixture on the first simulation tick.
        page.evaluate("""async()=>{
          const {GameWorld}=await import('/src/engine/game-world.js');
          const {createAnnouncerState}=await import('/src/engine/announcer.js');
          const step=GameWorld.prototype.step;
          GameWorld.prototype.step=function(dt){
            GameWorld.prototype.step=step;
            this.announcer=createAnnouncerState();
            this.player.x=1400;this.player.y=1400;this.player.kills=1;
            this.enemyBot.x=1475;this.enemyBot.y=1400;this.enemyBot.hp=1;
            this.enemyBot.effects=[{type:'stun',remaining:8}];
            this.player.attackTargetId=this.enemyBot.id;this.nextWaveTime=9999;
            return step.call(this,dt);
          };
        }""")
        page.locator('#btn-start-match').click()
        expect(page.locator('.rn-panel')).to_be_visible()
        expect(page.locator('.sc-loading')).to_be_visible(timeout=19000)
        banner=page.locator('#battle-announcer')
        expect(banner.locator('.announcer-text')).to_have_text('has slain',timeout=6000)
        expect(banner.locator('.announcer-portrait')).to_have_count(2)
        expect(banner.locator('[data-team=blue] img')).to_have_attribute('alt','Annalita (blue team)')
        expect(banner.locator('[data-team=red] img')).to_have_attribute('alt',re.compile(r'.+ \(red team\)'))
        assert banner.locator('[data-team=blue]').evaluate('e=>getComputedStyle(e).borderTopColor')=='rgb(80, 182, 255)'
        assert banner.locator('[data-team=red]').evaluate('e=>getComputedStyle(e).borderTopColor')=='rgb(240, 99, 118)'
        assert banner.locator('.announcer-portrait').first.evaluate('e=>getComputedStyle(e).borderRadius')=='50%'
        assert banner.evaluate('e=>getComputedStyle(e).pointerEvents')=='none'
        assert banner.get_attribute('aria-live')=='polite'
        page.evaluate("async()=>{await Promise.all(document.querySelector('#battle-announcer').getAnimations({subtree:true}).map(a=>a.finished))}")
        page.screenshot(path='/tmp/stormchasers-announcer-kill.png')
        expect(banner.locator('.announcer-text')).to_have_text('ACE!',timeout=5000)
        expect(banner.locator('.announcer-portrait')).to_have_count(0)
        page.evaluate("async()=>{await Promise.all(document.querySelector('#battle-announcer').getAnimations({subtree:true}).map(a=>a.finished))}")
        page.screenshot(path='/tmp/stormchasers-announcer-ace.png')
        expect(banner).to_be_hidden(timeout=5000)
        result=page.evaluate('''async () => {
          const {BattleAnnouncerUI}=await import('/src/ui/battle-announcer.js');
          const {recordChampionDeath,createAnnouncerState}=await import('/src/engine/announcer.js');
          const killer={kind:'champion',championId:'reeva',team:'red',killStreak:0,multiKillCount:0,lastChampionKillAt:null};
          const victim={kind:'champion',championId:'annalita',team:'blue',alive:false};
          const world={elapsedTime:0,champions:[killer,victim],announcer:createAnnouncerState()};
          const cases=[];
          for(let i=0;i<7;i++) {
            world.elapsedTime=i;
            recordChampionDeath(world,victim,killer);
            if(i===0)cases.push(world.announcer.current);
          }
          cases.push(...world.announcer.queue.filter(e=>e.kind==='multikill'));
          const streakWorld={elapsedTime:0,champions:[{...killer,killStreak:0,multiKillCount:0,lastChampionKillAt:null},victim],announcer:createAnnouncerState()};
          for(let i=0;i<6;i++){streakWorld.elapsedTime=i*11;recordChampionDeath(streakWorld,victim,streakWorld.champions[0]);}
          cases.push(...streakWorld.announcer.queue.filter(e=>e.kind==='streak'));
          const root=document.createElement('div');root.id='announcer-preview';root.className='battle-announcer hidden';root.style.zIndex='36';
          document.querySelector('#hud-root').insertBefore(root, document.querySelector('#hud-feed'));
          const ui=new BattleAnnouncerUI(root);
          let counter=100;
          const assert=(value,message)=>{if(!value)throw Error(message)};
          for(const event of cases) {
            event.id=counter++;event.elapsed=0;
            world.announcer.current=event;ui.update(world);
            await Promise.all([...root.querySelectorAll('img')].map(image=>image.decode()));
            assert([...root.querySelectorAll('img')].every(image=>image.naturalWidth>=887 && image.naturalHeight>=887),'low-resolution or broken announcer portrait');
            assert(root.querySelector('.announcer-text').textContent===event.text,'wrong announcement text');
            assert(root.querySelectorAll('.announcer-portrait').length===(event.kind==='kill'?2:1),'wrong portrait count');
            const node=root.firstElementChild;
            event.elapsed=0.5;ui.update(world);
            assert(root.firstElementChild===node,'DOM rebuilt every frame');
            event.elapsed=event.duration-0.1;ui.update(world);
            assert(root.classList.contains('is-leaving'),'no exit transition');
          }
          // A resumed/new match may reuse event IDs but must update the presentation.
          const penta=cases.find(e=>e.tier===5&&e.kind==='multikill');
          penta.elapsed=0;
          const restoredWorld={announcer:{current:penta}};ui.update(restoredWorld);
          assert(root.textContent.includes('PENTAKILL!'),'wrong resumed notification');
          window.announcerProof={world:restoredWorld,ui,root,penta};
          return {presentationCases:cases.length,stableDOM:true,newWorldReset:true};
        }''')
        page.evaluate("async()=>{await Promise.all(document.querySelector('#announcer-preview').getAnimations({subtree:true}).map(a=>a.finished))}")
        page.screenshot(path='/tmp/stormchasers-announcer-penta.png')
        page.set_viewport_size({'width':390,'height':844})
        box=page.locator('#announcer-preview').bounding_box()
        assert box['x']>=0 and box['x']+box['width']<=390.5,box
        expect(page.locator('#announcer-preview .announcer-text')).to_have_text('has scored a PENTAKILL!')
        page.screenshot(path='/tmp/stormchasers-announcer-mobile.png')
        page.evaluate('''() => {
          const {ui,world,root}=window.announcerProof;
          world.announcer.current=null;ui.update(world);
          if(!root.classList.contains('hidden')||root.childElementCount)throw Error('notification did not clear');
        }''')
        assert not errors,errors
        print({'actualChampionKillAndAce':'passed','teamBorders':'blue/red circles','mobileBounds':'passed',**result})
        browser.close()
