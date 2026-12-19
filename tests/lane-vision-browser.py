"""Check visibility on the Fallen Relics canvas and minimap."""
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
    page.evaluate("""()=>{
      const f=document.createElement('iframe');
      f.matchConfig={playerChampionId:'arin',allies:['slayther','annalita','reeva','barnard'],
        enemyChampionId:'butch',opponents:['meiko','freya','lesley','verosa'],
        lanes:['Jungle','Top','Mid','Bot','Support','Top','Jungle','Mid','Bot','Support']};
      f.style='position:fixed;inset:0;width:100%;height:100%;border:none';
      f.src='/src/fallen-relics/index.html';
      document.body.replaceChildren(f);
    }""")
    page.wait_for_selector('iframe')
    frame=page.frames[-1]
    frame.wait_for_function('typeof ready!=="undefined"&&ready')
    frame.evaluate("""()=>{
      playing=false;now=0;resetMarch();
      heroP=me.p=cam=[5000,5000];zoom=.84;
      const enemy=battle.heroes[5];
      enemy.p=[5500,5000];
      window.drawn=[];
      const base=drawActor;
      drawActor=s=>{drawn.push(s);base(s)};
      window.marker=()=>Array.from(mc.getImageData(183,166,1,1).data);
      draw()
    }""")
    assert frame.evaluate("!drawn.includes(battle.heroes[5])")
    hidden=frame.evaluate("marker()")
    frame.evaluate("battle.heroes[1].p=[5160,5150];drawn.length=0;draw()")
    assert frame.evaluate("drawn.includes(battle.heroes[5])")
    assert hidden!=frame.evaluate("marker()")
    frame.evaluate("battle.heroes[1].hp=0;drawn.length=0;draw()")
    assert frame.evaluate("!drawn.includes(battle.heroes[5])")
    assert hidden==frame.evaluate("marker()")
    frame.evaluate("""()=>{
      const b=allCamps[0].bodies[0];
      cam=b.p;pointer=screen(b.p);pointer[1]-=40;draw()
    }""")
    assert frame.evaluate("!underPointer()")
    frame.evaluate("me.p=heroP=[cam[0]-320,cam[1]];draw()")
    # The western approach is screened by the lane wall.
    assert frame.evaluate("!underPointer()")
    frame.evaluate("me.p=heroP=[cam[0]-80,cam[1]];draw()")
    assert frame.evaluate("!!underPointer()")
    assert frame.evaluate("""()=>{
      const foe=battle.heroes[5];
      heroP=me.p=cam=[930,4600];foe.p=[675,4600];
      drawn.length=0;draw();
      if(drawn.includes(foe))return false;
      heroP=me.p=[700,4650];draw();
      if(!drawn.includes(foe))return false;
      const paint=c.drawImage,opacity=[];
      c.drawImage=function(image,...args){
        if(image===img[me.id])opacity.push(this.globalAlpha);
        paint.call(this,image,...args)
      };
      try{
        draw();
        heroP=me.p=[930,4600];drawn.length=0;draw();
        return opacity.length===2 && opacity[0]>0 && opacity[0]<1 &&
          opacity[1]===1 && !drawn.includes(foe) && c.globalAlpha===1
      }finally{c.drawImage=paint}
    }""")
    assert frame.evaluate("""()=>{
      const ally=battle.heroes[2],tower=battle.towers[0], [x,y]=tower.p;
      const order=[], bar=drawActorUI,object=groundDecal,range=towerRanges;
      drawActorUI=(s,...args)=>{order.push(s);bar(s,...args)};
      groundDecal=(a,s)=>{order.push(s);object(a,s)};
      towerRanges=a=>{order.push('range');range(a)};
      cam=[x,y];heroP=me.p=[x-20,y-100];ally.p=[x+20,y-115];
      draw();
      const before=(a,b)=>order.includes(a)&&order.indexOf(a)<order.indexOf(b);
      if(!before('range',tower)||!before(tower,ally)||!before(ally,me))return false;
      order.length=0;ally.p[1]=y-85;draw();
      const [sx,sy]=screen(me.p);
      const pos=healthLayout([me])({x:sx,y:sy-40,w:25,above:6,below:6});
      drawActorUI=bar;groundDecal=object;towerRanges=range;
      return before(tower,me)&&before(me,ally)&&pos<sy-P[me.id].height*zoom
    }""")
    frame.evaluate("""()=>{
      resetMarch();
      const jungler=battle.heroes[6],release=battle.release.bind(battle);
      window.gankHits=[];
      battle.release=(a,b,...args)=>{
        if(a===jungler && b.id && b.hp && a.gank?.target===b){
          gankHits.push([a.gank.lane.name,b.id,battle.time]);
        }
        release(a,b,...args)
      };
      now=90;draw()
    }""")
    print(frame.evaluate('gankHits'))
    assert frame.evaluate('gankHits.length>0')
    print(frame.evaluate("battle.heroes.filter(u=>u.position==='Jungle').map(h=>[h.id,h.earned])"))
    assert frame.evaluate("battle.heroes[6].earned>0")
    assert not errors,errors
    browser.close()
    print('Vision sharing, loss of sight, minimap, neutral targeting and jungle routing passed')
