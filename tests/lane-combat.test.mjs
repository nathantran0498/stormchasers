import test from 'node:test';
import assert from 'node:assert/strict';
import { BaseDefenses } from '../src/engine/barracks.js';
import { LaneCombat } from '../src/engine/lane-combat.js';

function unit(team,x,id) {
  return {team,id,level:1,hp:1000,p:[x,0],stats:{
    radius:20,maxHp:1000,attackRange:155,attackSpeed:1,attackDamage:100,
    attackWindup:.25,armor:25,moveSpeed:250,
  }};
}
function setup() {
  const forts=[];
  function add(kind,name,lane) {
    const f={kind,name,lane,p:[0,0],r:50,team:'red'};
    forts.push(f);
    return f;
  }
  const lanes=['Top','Mid','Bot'];
  const towers=lanes.map(l=>[1,2,3].map(i=>add('tower',l+' T'+i,l)));
  const halls=lanes.map(route=>Object.assign(add('hall','Barracks'),{route}));
  const guards=[add('tower','Guard'),add('tower','Guard')];
  const core=add('core','Nexus');
  const defenses=new BaseDefenses(forts);
  const battle=new LaneCombat(forts,defenses,{
    next:()=>null, move:()=>{}, allowed:()=>true, changed:()=>{},
    front:lane=>towers[lanes.indexOf(lane)].find(t=>!t.down)
  });
  return {battle,defenses,towers,halls,guards,core};
}
test('lane focus, aggro on windup, turret aggro on damage, independent release ranges',()=>{
  const {battle:b,towers:[[t]]}=setup();
  const a=unit('blue',100,'a'),v=unit('red',110,'v'),m=unit('red',130),n=unit('blue',140);
  b.units=[m,n,a,v];
  b.vision.update(b.units,b.forts);
  b.routing.next=()=>t;
  assert.equal(b.choose(n,[v,m]),m);
  assert.equal(b.choose(n,[v]),t);
  m.pending={target:n,at:.1};
  b.act(a,[v,m],.05);
  assert.equal(m.pending,null);
  assert.equal(b.choose(m,[n,a]),a);
  assert.equal(t.forced,null);
  b.time=.25;
  b.act(a,[v],.05);
  assert.equal(t.forced,a);
  a.p=[-200,0];
  assert.equal(b.choose(m,[n,a]),n);
  b.tower(t,[n,a],1);
  assert.equal(t.target,a);
  a.p=[401,0];
  b.tower(t,[n,a],1);
  assert.equal(t.target,n);
});
test('committed shot pursues a fleeing target, physical damage applies once',()=>{
  const {battle:b}=setup();
  const a=unit('blue',0,'a'),v=unit('red',120,'v');
  a.stats.projectileSpeed=500;
  b.vision.update([a,v],b.forts);
  b.act(a,[v],.01);
  v.p=[500,0];
  b.time=.25;
  b.act(a,[],.01);
  assert.equal(b.shots.length,1);
  b.tick(.75,[],[]);
  assert.equal(v.hp,1000);
  b.tick(1.25,[],[]);
  b.tick(1.3,[],[]);
  assert.equal(v.hp,920);
  assert.equal(b.shots.length,0);
});
test('turret waits .75s, ramps to 310%, loses lock and scales with level',()=>{
  const {battle:b,towers:[[t]]}=setup();
  const a=unit('blue',400,'a');
  for(const time of [0,.749]){b.time=time;b.tower(t,[a],1);}
  assert.equal(b.shots.length,0);
  for(let i=0;i<8;i++){
    b.time=.75+i*1.21;
    b.tower(t,[a],1);
    assert.equal(b.shots.length,i+1);
    assert.equal(b.shots.at(-1).damage,185*(1+.35*Math.min(6,i)));
  }
  a.p=[401,0];
  b.tower(t,[a],1);
  a.p=[400,0];
  assert.equal(t.streak,0);
  b.time=15;b.tower(t,[a],18);
  b.time=15.75;b.tower(t,[a],18);
  assert.equal(b.shots.at(-1).damage,315);
});
test('all three lanes enforce order, backdoor reduction, barracks restore and victory',()=>{
  const {battle:b,towers,halls,guards,core,defenses}=setup();
  const a=unit('blue',10,'a'),m=unit('blue',400);
  const destroy=f=>b.hit(a,f,1e6);
  destroy(core);
  assert.equal(b.winner,null);
  for(const [i,[outer,middle,inner]] of towers.entries()){
    destroy(middle); destroy(halls[i]); destroy(guards[0]);
    assert.ok(middle.hp && halls[i].hp && guards[0].hp);
    b.units=[a];
    b.hit(a,outer,140);
    assert.equal(outer.hp,outer.maxHp-33);
    b.units.push(m);
    b.hit(a,outer,140);
    assert.equal(outer.hp,outer.maxHp-133);
    for (const f of [outer,middle,inner,halls[i]]) {destroy(f);assert.ok(f.down);}
  }
  destroy(guards[0]);
  assert.ok(guards[0].down);
  b.time=180;
  defenses.restore(b.time);
  destroy(guards[1]);destroy(core);
  assert.ok(guards[1].hp && core.hp);
  halls.forEach(destroy);
  destroy(guards[1]);destroy(core);
  assert.equal(b.winner,'blue');
});
test('fountain heals allies and resets enemy laser on exit',()=>{
  const pad={kind:'pad',name:'Fountain',p:[0,0],team:'blue'};
  const b=new LaneCombat([pad],new BaseDefenses([]),{});
  const v=unit('red',0,'v'),a=unit('blue',0,'a');
  a.hp=500;
  const advance=t=>b.tick(t,[],[a,v]);
  advance(0);advance(.5);
  assert.equal(a.hp,575);
  assert.equal(v.hp,1000);
  advance(.75);
  assert.equal(v.hp,750);
  v.p=[300,0];advance(.8);
  v.p=[0,0];advance(.9);advance(1.3);
  assert.equal(v.hp,750);
});

test('both teams share live sight at the 300 and 400 boundaries, except dead sources',()=>{
  const {battle:b}=setup();
  for(const team of ['red','blue']){
    const other=team==='red'?'blue':'red';
    const m=unit(team,0), ally=unit(team,1000,'scout'),enemy=unit(other,300,'target');
    const tower={kind:'tower',team,p:[2000,0],hp:1000};
    const core={kind:'core',team,p:[3000,0],hp:1000};
    const vision=b.vision;
    vision.update([m,ally,enemy],[tower,core]);
    assert(vision.sees(team,enemy));
    enemy.p=[301,0];
    assert(!vision.sees(team,enemy));
    assert(vision.sees(other,m));
    for(const source of [ally,tower,core]){
      enemy.p=[source.p[0]+400,0];
      assert(vision.sees(team,enemy));
      source.hp=0;
      assert(!vision.sees(team,enemy));
    }
    assert(!vision.covers(team,[3000,0]));
    assert(vision.sees(other,{kind:'tower',team,hp:1,p:[9000,0]}));
    assert(!vision.sees(team,{kind:'monster',hp:1,p:[9000,0]}));
  }
});

test('minion drops forced and ordinary targets outside shared vision without cancelling a swing',()=>{
  const {battle:b}=setup();
  const m=unit('blue',0), ally=unit('blue',600,'scout'),enemy=unit('red',320,'target');
  b.units=[m,ally,enemy];
  b.vision.update(b.units,[]);
  b.alert(enemy,ally);
  assert.equal(m.forced,enemy);
  assert.equal(b.choose(m,[enemy]),enemy);
  ally.hp=0;
  assert.equal(b.choose(m,[enemy]),null);
  assert.equal(m.forced,null);
  enemy.p=[100,0];
  b.act(m,[enemy],.05);
  enemy.p=[350,0];
  b.time=.25;
  b.act(m,[enemy],.05);
  assert.equal(enemy.hp,920);
  assert.equal(b.choose(m,[enemy]),null);
});

test('brush hides targets from champions and towers until scouted or attacking',()=>{
  const {battle:b,towers:[[tower]]}=setup();
  const enemy=unit('blue',210,'arin'),observer=unit('red',50,'butch');
  const scout=unit('red',250);
  b.vision.brushes=[{x:210,y:0,rx:70,ry:60}];
  b.vision.update([enemy,observer],b.forts);
  assert.equal(b.choose(observer,[enemy]),null);
  assert.equal(b.choose(enemy,[observer]),observer);
  b.vision.update([enemy,observer,scout],b.forts);
  assert.equal(b.choose(observer,[enemy]),enemy);
  scout.hp=0;
  b.release(enemy,observer,50,750);
  assert.equal(b.choose(observer,[enemy]),enemy);
  b.tower(tower,[enemy],1);
  assert.equal(tower.target,enemy);
  b.vision.update([enemy,observer],b.forts,1.5);
  b.tower(tower,[enemy],1);
  assert(!tower.target);
  assert.equal(b.choose(observer,[enemy]),null);
  enemy.p=[281,0];
  assert.equal(b.choose(observer,[enemy]),enemy);
});

test('rock faces block attacks from sight even during brush reveal, openings and allies grant sight',()=>{
  const a=unit('red',0,'arin'),b=unit('blue',200,'butch'),spotter=unit('red',180);
  const sim=new LaneCombat([],{},{
    walls:[{pts:[[100,-50],[100,50]],r:20}],
    brushes:[{x:200,y:0,rx:45,ry:40}],
    next:()=>null,allowed:()=>true
  });
  sim.vision.update([a,b],[]);
  sim.vision.reveal(b);
  assert.equal(sim.choose(a,[b]),null);
  sim.vision.update([a,b,spotter],[]);
  assert.equal(sim.choose(a,[b]),b);
  spotter.hp=0;
  a.p=[0,110]; b.p=[200,110];
  assert.equal(sim.choose(a,[b]),b);
});
