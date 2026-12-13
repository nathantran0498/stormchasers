import assert from 'node:assert/strict';
import test from 'node:test';
import { collectMarks, addUnitMarks, layoutMarks } from '../src/render/mark-layout.js';

function scene() {
  const player={id:'player',alive:true,effects:[],team:'blue'};
  const c={id:'enemy',alive:true,kind:'champion',effects:[]};
  const world={player,champions:[player,c],projectiles:[],elapsedTime:10};
  return {world,player,c};
}

test('external and local marks share a victim without replacing each other',()=>{
  const {world,player,c}=scene();
  player.effects.push({type:'flourish',targetId:c.id,stacks:4,remaining:2});
  c.conviction={other:40};
  c.verdict={id:'other',end:12};
  c.effects.push({type:'armorShred',stacks:5},{type:'armorShred',pct:.2},
    {type:'toxin',stacks:3},{type:'blight'},{type:'kunaiMark'},{type:'frostbite'},
    {type:'newEffect',stacks:2},{type:'toxin',remaining:0,stacks:5});
  const marks=collectMarks(world);
  assert.equal(addUnitMarks(marks,player,world),undefined);
  const list=addUnitMarks(marks,c,world);
  assert.deepEqual(list.map(m=>m.type),['flourish','conviction','armorShred','toxin','blight','kunaiMark','frostbite','newEffect']);
  assert.deepEqual(list.filter(m=>m.stacks).map(m=>m.stacks),[4,5,3,2]);
  c.alive=false;
  assert.equal(addUnitMarks(marks,c,world),undefined);
});

test('Lesley mark stays during projectile flight on a minion and reveal respects invisibility',()=>{
  const {world,c,player}=scene();
  c.kind='minion';
  player.markedUntil=11;player.markedTarget=c.id;
  c.effects.push({type:'revealed',tag:'blue'});
  const types=()=>addUnitMarks(collectMarks(world),c,world)?.map(e=>e.type);
  assert.deepEqual(types(),['seeking','revealed']);
  world.elapsedTime=12;
  c.effects.push({type:'invisible'});
  world.projectiles.push({targetId:c.id,alive:true,markedShot:true});
  assert.deepEqual(types(),['seeking']);
  world.projectiles=[];
  assert.equal(types(),undefined);
});

test('rune progress only shows current hits on the right target without changing combat state',()=>{
  const {world,player,c}=scene();
  player.runes={chain:{id:c.id,times:[3,6]},wayHits:{enemy:{times:[7,9]}},echoHits:{enemy:{time:5}}};
  const snapshot=JSON.stringify(player.runes);
  assert.deepEqual(collectMarks(world).get(c.id),[{type:'rapid',stacks:1},{type:'wayfarer',stacks:2}]);
  world.elapsedTime=14;
  assert.equal(collectMarks(world).size,0);
  assert.equal(JSON.stringify(player.runes),snapshot);
});

test('slots avoid other badges, health plates and viewport edges across zoom levels',()=>{
  for(const zoom of [.55,.85,1,1.75,2.5]) {
    const plates=[110,232,312,520].map((x,i)=>({
      left:x-42*zoom,right:x+42*zoom,top:149-22*zoom,bottom:149+20*zoom,y:149,
      small:i===2,marks:['flourish','conviction','armorShred','toxin','blight','frostbite'].map(type=>({type}))
    }));
    const boxes=layoutMarks(plates,640,320);
    assert.equal(boxes.length,24);
    const occupied=plates.slice();
    for(const box of boxes) {
      assert.ok(box.left>=0 && box.right<=640 && box.top>=0 && box.bottom<=320);
      for(const other of occupied) assert.ok(box.right<=other.left || box.left>=other.right ||
        box.bottom<=other.top || box.top>=other.bottom);
      occupied.push(box);
    }
  }
});
