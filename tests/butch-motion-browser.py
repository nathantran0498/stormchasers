"""Verify the Butch atlas, both directions and the real render scale in 1v1 and 3v3."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


with ThreadingHTTPServer(('127.0.0.1', 0), Quiet) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', headless=True)
    page = browser.new_page()
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    page.wait_for_selector('#btn-login')
    print(page.evaluate("""async () => {
      const {BUTCH_ACTIONS:sheet,prepareMatchAssets}=await import('/assets/sprites/visual-assets.js');
      const {ChampionSprite}=await import('/src/render/champion-sprite.js');
      const {GameWorld}=await import('/src/engine/game-world.js');
      const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
      ctx.canvas.width=320;
      ctx.canvas.height=240;
      const draw=ctx.drawImage.bind(ctx);
      const {butchPose}=await import('/src/render/butch-motion.js');
      const {drawButchBody}=await import('/src/render/butch-effects.js');
      // Check both hand anchors and the last-stand signal on a transparent layer.
      const pixel=(x,y)=>ctx.getImageData(x+80,y+64,1,1).data;
      function paint(tile,effects,lastStand){
        ctx.clearRect(0,0,320,240);
        ctx.save();
        ctx.translate(160,224);
        drawButchBody(ctx,{effects,lastStand},tile,1);
        ctx.restore();
      }
      for(let i=0;i<235;i++){
        if([8,9,178,179].includes(i) || (i>=150 && i<170))continue;
        const [x,y,lx,ly,rx,ry]=butchPose(i);
        paint(i,[{type:'berserk',remaining:1}]);
        if(pixel(lx,ly)[3]<150 || pixel(rx,ry)[3]<150)throw Error('unlit grip '+i);
        paint(i,[{type:'rage',remaining:1}]);
        if(pixel(x+3,y)[1]>150)throw Error('early eye flare '+i);
        paint(i,[],{end:4});
        if(pixel(x+3,y)[1]<200 || pixel(x-3,y)[1]<200)throw Error('missing eye flare '+i);
      }
      const report=[];
      for(const team of [false,true]){
        const w=new GameWorld({playerChampionId:'butch',enemyChampionId:'reeva',
          allies:team?['arin','lucius']:[],opponents:team?['meiko','slayther']:[]});
        const a=w.player, renderer=new ChampionSprite();
        await prepareMatchAssets(w.champions.map(c=>c.championId));
        const density=team?.75:1;
        if(sheet.density!==density || sheet.image.width!==3200*density ||
           sheet.image.height!==5760*density) throw Error('incorrect atlas dimensions');
        const poses=new Set();
        for(let i=0;i<240;i++){
          if([8,9,178,179].includes(i))continue;
          ctx.clearRect(0,0,320,240);
          draw(sheet.image,(i%10)*320*density,Math.floor(i/10)*240*density,
            320*density,240*density,0,0,320,240);
          const px=new Uint32Array(ctx.getImageData(0,0,320,240).data.buffer);
          let count=0,hash=0;
          for(let j=0;j<px.length;j++){
            if((px[j]>>>24)<32)continue;
            if(j%320===0 || j%320===319 || j<320 || j>=320*239)throw Error('clipped '+i);
            hash=Math.imul(hash^px[j],16777619);
            count++;
          }
          if(count<1200)throw Error('empty '+i);
          if(i<170)poses.add(hash);
        }
        if(poses.size!==168)throw Error('repeated main frames '+poses.size);
        const tiles=new Set();
        ctx.drawImage=(...args)=>{
          if(args[0]===renderer.blendCanvas){
            const m=ctx.getTransform();
            const sx=Math.hypot(m.a,m.b)*args[7]/args[3],sy=Math.hypot(m.c,m.d)*args[8]/args[4];
            if(Math.abs(sx-118/144)>1e-8 || Math.abs(sy-118/144)>1e-8)
              throw Error('scale drift '+sx+' '+sy);
            tiles.add(Math.sign(m.a)+'/'+renderer.states.get(a).cachedTile);
          }
          return draw(...args);
        };
        for(const single of [false,true])for(const facing of [0,Math.PI]){
          w.enemyBot.effects=single?[{type:'impaled',sourceId:a.id}]:[];
          for(const kind of ['idle','run','attack','Q','W','E','R','stun','death']){
            a.facing=facing;
            a.alive=kind!=='death';
            a.effects=kind==='stun'?[{type:'stun',remaining:2}]:[];
            const slot=a.def.abilities[kind];
            const wind=kind==='attack'?a.def.stats.attackWindup:slot?.castTime??0;
            const start=w.elapsedTime;
            for(let i=0;i<260;i++){
              const t=i*.01;
              w.elapsedTime=start+t;
              if(kind==='run')a.x+=1.58;
              a.visualEvent=kind==='idle'||kind==='run'?null:{
                time:t<wind?start:start+wind, phase:t<wind?'windup':'release',
                windup:wind, duration:t<wind?wind:.3, type:slot?'cast':kind, slot:kind
              };
              renderer.draw(ctx,w,a);
            }
          }
        }
        if(tiles.size!==472)throw Error('incomplete directional coverage '+tiles.size);
        report.push({density,mainFrames:poses.size,directionalFrames:tiles.size});
      }
      return report;
    }"""))
    browser.close()
