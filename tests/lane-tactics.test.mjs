import test from 'node:test';
import assert from 'node:assert/strict';
import {LaneCombat} from '../src/engine/lane-combat.js';
import {planGanks,teamFocus} from '../src/engine/lane-tactics.js';

function scene(team='blue'){
  const other=team==='blue'?'red':'blue';
  const hero=(team,x,position)=>({team,id:position,position,lane:position,hp:800,p:[x,0],stats:{maxHp:800}});
  const jungle=hero(team,0,'Jungle'),ally=hero(team,800,'Top'),target=hero(other,950,'Top');
  const battle=new LaneCombat([],{},{
    allowed:()=>true,next:()=>null,focus:u=>teamFocus(battle,u)
  });
  battle.units=battle.heroes=[jungle,ally,target];
  battle.vision.update(battle.heroes,[]);
  return {battle,jungle,ally,target,other,hero};
}

for(const team of ['blue','red'])test(team+' jungler responds to shared sight, coordinates focus and stops in fog',()=>{
  const {battle,jungle,ally,target,hero,other}=scene(team);
  planGanks(battle);
  assert.equal(jungle.gank.target,target);
  assert.equal(teamFocus(battle,ally),null);
  jungle.p=[820,0];
  const rival=hero(other,830,'Support');
  ally.target=rival;
  assert.equal(battle.choose(ally,[rival,target]),target);
  assert.equal(battle.choose(jungle,[rival,target]),target);
  assert.equal(teamFocus(battle,{...ally,human:true}),null);
  battle.vision.brushes=[{x:950,y:0,rx:70,ry:70}];
  planGanks(battle);
  assert.equal(jungle.gank,null);
  assert.equal(teamFocus(battle,ally),null);
});

test('avoids dives, unsupported fights, low-health starts and abandoned camps',()=>{
  for(const reason of ['tower','ally','health','camp','outnumbered','human']){
    const {battle,jungle,ally,hero,other}=scene();
    if(reason==='tower')battle.towers.push({team:other,p:[1100,0]});
    if(reason==='ally')ally.hp=0;
    if(reason==='health')jungle.hp=250;
    if(reason==='camp')jungle.camp={focus:jungle,state:'Attacking'};
    if(reason==='outnumbered')battle.heroes.push(hero(other,970,'Support'),hero(other,960,'Mid'));
    if(reason==='human')jungle.human=true;
    planGanks(battle);
    assert(!jungle.gank,reason);
  }
});

test('a moving target reaching turret cover immediately ends the call',()=>{
  const {battle,jungle,target,other}=scene();
  battle.towers.push({team:other,p:[1450,0]});
  planGanks(battle);
  assert(jungle.gank);
  target.p=[1100,0];
  planGanks(battle);
  assert(!jungle.gank);
});

test('rotates ahead of a wave without seeing enemies and gives up the ambush on timeout',()=>{
  const {battle,jungle,ally,target}=scene();
  target.p=[5000,0];
  ally.released=true;
  ally.lane={march:{total:2400,at:s=>[s,0]}};
  jungle.stats.moveSpeed=290;
  battle.vision.brushes=[{x:1100,y:30,rx:30,ry:40}];
  planGanks(battle);
  assert.deepEqual(jungle.stage.goal,[1100,30]);
  assert(!jungle.gank);
  battle.time=jungle.stage.until;
  planGanks(battle);
  assert(!jungle.stage);
});

test('finishes a low camp but a fresh camp can be traded for a gank',()=>{
  const {battle,jungle}=scene();
  jungle.stats.attackDamage=75;
  const mob={kind:'monster',p:[30,0],hp:.25,maxHp:800};
  jungle.camp={focus:jungle,state:'Attacking',bodies:[mob]};
  planGanks(battle);
  assert(!jungle.gank);
  mob.hp=1;
  battle.time=1;
  planGanks(battle);
  assert(jungle.gank);
  assert(!jungle.camp);
});
