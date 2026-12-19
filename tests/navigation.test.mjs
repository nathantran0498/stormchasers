import test from 'node:test';
import assert from 'node:assert/strict';
import { TerrainNavigation } from '../src/engine/terrain-navigation.js';

const a=[100,500],b=[900,500];
function create(forts=[]){
 return new TerrainNavigation(1000,[{pts:[[500,250],[500,750]],r:20}],forts,
  ([x,y],r)=>Math.min(x,y,1000-x,1000-y)>=r);
}

test('swept clearance and explicit crossing policies',()=>{
 const nav=create();
 for(const [start,end] of [[a,b],[b,a]]){
  assert(!nav.clear(start,end,25));
  assert(!nav.allowsDash(start,end,25,{}));
  assert(nav.allowsDash(start,end,25,{canCrossTerrain:true}));
  assert(!nav.allowsDash(start,[500,500],25,{canCrossTerrain:true}));
  assert(!nav.allowsProjectile(start,end,5,{blockedByTerrain:true}));
  assert(nav.allowsProjectile(start,end,5,{}));
  let p=start;
  for(const q of nav.path(start,end,25)){
   assert(nav.clear(p,q,25));p=q;
  }
  assert.deepEqual(p,end);
 }
});

test('changing obstacles, blocked targets and unreachable clicks',()=>{
 const fort={r:40,p:[230,500]};
 const nav=create([fort]),end=[390,500];
 assert(!nav.clear(a,end,25));
 fort.down=true;
 assert(nav.clear(a,end,25));
 nav.setZones([{kind:'pillar_of_ice',coreRadius:32,alive:true,elapsed:0,duration:4,x:230,y:500}]);
 assert(nav.path(a,end,25).length>1);
 nav.setZones([]);
 assert.deepEqual(nav.path(a,end,25),[end]);
 assert(nav.clear(a,nav.nearest([500,500],25,a),25));
 assert.deepEqual(nav.path(a,[9999,500],25),[]);
});
