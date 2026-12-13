// Run with node tests/simulation-benchmark.mjs. No renderer or live roster changes.
import {GameWorld} from '../src/engine/game-world.js';
import {createMinion} from '../src/engine/entities.js';
import {lanePoint} from '../src/data/map-config.js';

for (const n of [1,3,5]) {
  let seed = 987;
  Math.random = () => ((seed = (1664525*seed + 1013904223) >>> 0) / 4294967296);
  const times=[];
  let cs=0;
  for(let run=0;run<5;run++){
    const w=new GameWorld({playerChampionId:'verosa',enemyChampionId:'reeva',
      allies:['slayther','freya','arin','meiko'].slice(0,n-1),
      opponents:['lucius','lesley','annalita','barnard'].slice(0,n-1)});
    const center=lanePoint(.5);
    w.waveCount=1;
    for (const team of ['blue','red']) {
      const side=team==='blue'?-1:1;
      w.champions.filter(c=>c.team===team).forEach((c,i)=>Object.assign(c,{
        x:center.x+side*180,y:center.y-side*120+(i-2)*70
      }));
      for(let i=0;i<n*4;i++){
        const m=createMinion(['caster','melee','siege','caster'][i%4],team);
        m.x=center.x+side*(60+Math.floor(i/5)*50);
        m.y=center.y+(i%5-2)*55;
        w.minions.push(m);
      }
    }
    for(let i=0;i<300;i++){
      const start=performance.now();
      w.step(1/60);
      if(run) times.push(performance.now()-start);
    }
    cs+=w.champions.reduce((sum,c)=>sum+c.cs,0);
  }
  times.sort((a,b)=>a-b);
  const ms=q=>times[Math.floor(times.length*q)].toFixed(3);
  console.log({teamSize:n,minions:8*n,medianMs:ms(.5),p95Ms:ms(.95),p99Ms:ms(.99),cs});
}
