import test from 'node:test';
import assert from 'node:assert/strict';
import { BaseDefenses } from '../src/engine/barracks.js';

function setup() {
  const forts = ['blue','red'].flatMap(team => [
    ...['Top','Mid','Bot'].map(route => ({kind:'hall',team,route})),
    {kind:'tower',team}, {kind:'tower',team},
  ]);
  return new BaseDefenses(forts);
}

test('reinforce only subsequent waves on the breached lane, before respawn', () => {
  const base = setup();
  const hall = base.opposingHall('Bot','red');
  assert(base.damage(hall,1200,40));
  assert(!base.reinforce('Bot','red',40));
  assert(base.reinforce('Bot','red',70));
  assert(!base.reinforce('Mid','red',70));
  assert(!base.reinforce('Bot','blue',70));
  assert(!base.reinforce('Bot','red',220));
  assert(base.restore(220));
  assert.equal(hall.hp,1200);
  assert(base.damage(hall,1200,222));
  assert.equal(hall.restoreAt,402);
});

test('both guards only take damage while all three allied barracks are down', () => {
  const base = setup();
  const [a,b,c] = base.halls;
  const [one,two,other] = base.guards;
  base.damage(a,1200,1);
  base.damage(b,1200,2);
  assert(!base.damage(one,50,10));
  assert(!base.damage(two,50,10));
  base.damage(c,1200,12);
  assert(base.damage(one,50,13));
  assert(base.damage(two,1200,13));
  assert(!base.damage(other,50,13));
  assert(!base.damage(one,50,181));
  base.restore(181);
  assert(!base.damage(one,50,181));
  assert.equal(one.hp,1150);
  assert(two.down);
  assert(!a.down && b.down && c.down);
  base.reset();
  assert(base.structures.every(f=>!f.down && f.hp===1200 && f.restoreAt===null));
});
