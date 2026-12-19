import test from 'node:test';
import assert from 'node:assert/strict';
import {TeamDraft,LANES} from '../src/ui/team-draft.js';
import {smiteDamage,buyJungle,quoteJungle,jungleItem,useSmite,campXp} from '../src/engine/jungle-items.js';
import {swapInventorySlots} from '../src/engine/equipment.js';

const pad=[0,0];
function hero(){
  return {mode:'5v5',position:'Jungle',hp:600,inventory:[],p:pad,gold:500};
}
test('blind 5v5 reserves exactly one Jungle on each team for every position',()=>{
  for(const lane of LANES){
    const d=new TeamDraft([1,2,3,4,5],5);
    d.blue[0].pick=1;
    assert.equal(d.lock(d.blue,d.blue[0]),false);
    assert(d.chooseLane(lane));
    assert.equal(d.blue[0].lane,lane);
    for(const team of [d.blue,d.red]){
      assert.deepEqual(new Set(team.map(s=>s.lane)),new Set(LANES));
      team.forEach((s,i)=>{s.pick=i+1;assert(d.lock(team,s))});
    }
    assert(d.complete);
    assert(!d.chooseLane('Mid'));
  }
  assert(!new TeamDraft([1,2,3]).chooseLane('Jungle'));
});
test('shop gates, inventory limit, branch exclusivity, no skipping tiers',()=>{
  const h=hero();
  assert(!buyJungle(h,'ap2',pad));
  assert(!buyJungle({...h,position:'Mid'},'ad1',pad));
  for(const mode of ['1v1','3v3',undefined]){
    assert(!buyJungle({...h,mode},'ad1',pad));
    assert(!useSmite({...h,mode,inventory:['ad1']},0,{kind:'monster',p:pad,hp:1,maxHp:800},0));
  }
  assert(!buyJungle({...h,p:[0,221]},'hp1',pad));
  assert(!buyJungle({...h,gold:349},'hp1',pad));
  assert(!buyJungle({...h,inventory:Array(6).fill('brace')},'ap1',pad));
  assert(buyJungle(h,'hp1',pad));
  assert.equal(h.gold,150);
  h.gold=5000;
  for(const k of ['ad1','ap1','ap2','hp1','hp3'])assert(!buyJungle(h,k,pad));
});
for(const branch of ['ad','ap','hp'])test(branch+' upgrades keep Smite cooldown and key, credit components once',()=>{
  const h=hero(),m={p:[400,0],kind:'monster',hp:1,maxHp:800};
  assert(buyJungle(h,branch+1,pad));
  assert(swapInventorySlots(h,0,5));
  assert(!useSmite(h,0,m,0));
  assert(!useSmite(h,5,{...m,kind:'champion'},0));
  assert(!useSmite(h,5,{...m,p:[401,0]},0));
  assert(useSmite(h,5,m,0));
  assert.equal(m.hp,460/800);
  h.gold+=2200;
  for(const i of [2,3]){
    const key=branch+i;
    const component=branch==='hp'?'brace':branch==='ap'?(i===2?'tome':'orb'):(i===2?'brittle':'cutlass');
    const cost=quoteJungle(h,key).cost;
    assert(buyJungle(h,component,pad));
    assert(quoteJungle(h,key).cost<cost);
    assert(buyJungle(h,key,pad));
    assert.equal(h.inventory[5],key);
    assert.equal(jungleItem(h).tier,i);
    assert(!useSmite(h,5,m,59.99));
  }
  assert.equal(h.gold,150);
  h.level=6;
  assert(useSmite(h,5,m,60));
  assert.equal(m.hp,0);
  assert(!useSmite(h,5,m,122));
});
test('camp XP tapers with a lead and never scales with item tier',()=>{
  const lanes=[1,2,3,3,4,6].map(level=>({level,position:'Top'}));
  const jungler=hero();
  for(const [level,xp] of [[2,85],[3,85],[4,55],[5,21]]){
    jungler.level=level;
    assert.equal(campXp(jungler,lanes),xp);
  }
});

test('Smite scales linearly with match level, including overkill and epic objectives',()=>{
  assert.equal(smiteDamage(0),340);
  assert.equal(smiteDamage(19),1880);
  for(let level=1;level<=18;level++){
    const damage=Math.round(340+1540*(level-1)/17);
    assert.equal(smiteDamage(level),damage);
    for(const maxHp of [800,4800]){
      const u={...hero(),level,inventory:['hp3']};
      const b={kind:'monster',hp:1,maxHp,p:pad};
      assert(useSmite(u,0,b,0));
      assert.ok(Math.abs(b.hp*maxHp-Math.max(0,maxHp-damage))<1e-8);
      assert.equal(u.smiteReady,60);
    }
  }
});
