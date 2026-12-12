import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/engine/game-world.js';
import { castAbility } from '../src/engine/ability-system.js';
import { passiveCooldown, showCooldown } from '../src/ui/ability-cooldown.js';

test('HUD reads the real passive deadlines including resets', () => {
  for (const [playerChampionId,field] of Object.entries({
    arin:'embraceReadyAt', lesley:'bolsterReadyAt', antares:'plateReadyAt',
    verosa:'fervorReadyAt', azzann:'voidReadyAt',
  })) {
    const {player} = new GameWorld({playerChampionId,enemyChampionId:'slayther'});
    assert.equal(passiveCooldown(player,10),0);
    player[field] = 25;
    assert.equal(passiveCooldown(player,10),15,playerChampionId);
    assert.equal(passiveCooldown(player,28),0);
    player[field] = 0;
    assert.equal(passiveCooldown(player,12),0);
  }
});

test('Spellproof Plate only counts down after expiration', () => {
  const w = new GameWorld({playerChampionId:'antares',enemyChampionId:'slayther'});
  const p = w.player;
  p.ranks.E = 1;
  assert.ok(castAbility(w,p,'E').ok);
  for (let i=0;i<590;i++) w.step(.01);
  assert.equal(passiveCooldown(p,w.elapsedTime),0);
  for (let i=0;i<30;i++) w.step(.01);
  assert.ok(passiveCooldown(p,w.elapsedTime)>29);
});

test('passive and active labels use the same precision and clear when ready', () => {
  let hidden;
  const element = {classList:{toggle:(_,value)=>{hidden=value;}}};
  for (const [seconds,label] of [[149.2,'150'],[10,'10'],[7.61,'7.6'],[0,'']]) {
    showCooldown(element,seconds);
    assert.equal(element.textContent,label);
    assert.equal(hidden,!label);
  }
});
