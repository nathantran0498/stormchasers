import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAMPION_ACTION_ROWS as rows } from '../src/render/champion-animation.js';
import { REEVA_RELEASE, reevaTile } from '../src/render/reeva-motion.js';
import { rifleMuzzle } from '../src/render/reeva-rifle.js';

test('Reeva plays 20 poses per action without releasing early', () => {
  for (const [key,release] of Object.entries(REEVA_RELEASE)) {
    const row = Number(key);
    const event = {time:0,phase:'windup',windup:.27,duration:.3};
    const tile = time => reevaTile({}, {visualEvent:event}, row, time, 0);
    const seen = new Set();
    for (let i=0;i<27;i++) seen.add(tile(i/100));
    assert.equal(Math.max(...seen), release-1);
    event.phase = 'release';
    assert.equal(tile(0),release);
    for (let i=0;i<30;i++) seen.add(tile(i/100));
    assert.equal(seen.size,20);
  }
});

test('Reeva closes her stride by distance and holds the last death pose', () => {
  const stride = i => reevaTile({}, {}, rows.run,0,i/20);
  assert.equal(new Set(Array.from({length:20},(_,i)=>stride(i))).size,20);
  assert.equal(stride(20),stride(0));
  assert.equal(reevaTile({}, {visualEvent:{time:0}}, rows.death,2,0),169);
});

test('Reeva mirrors each muzzle and uses a separate Q socket', () => {
  for (const key of [undefined,'reeva_Q']) {
    const {x,y} = rifleMuzzle(0,key);
    assert.ok(x>0 && y<0);
    assert.deepEqual(rifleMuzzle(Math.PI,key), {x:-x,y});
  }
  assert.notDeepEqual(rifleMuzzle(0),rifleMuzzle(0,'reeva_Q'));
});
