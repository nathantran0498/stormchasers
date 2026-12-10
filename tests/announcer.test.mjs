import test from 'node:test';
import assert from 'node:assert/strict';
import { GameWorld } from '../src/engine/game-world.js';
import { createChampion, createMinion } from '../src/engine/entities.js';
import { dealDamage, handleUnitDeath } from '../src/engine/combat.js';
import { createAnnouncerState, updateAnnouncer, ANNOUNCEMENT_DURATION } from '../src/engine/announcer.js';
import { getChampionDef } from '../src/data/champions/index.js';
import { createSave, parseSave, restoreWorld } from '../src/persistence/save-game.js';

const profile = { name: 'Announcer Test', avatar: 'emblem' };
const events = world => [world.announcer.current, ...world.announcer.queue].filter(Boolean);
const setup = () => new GameWorld({ playerChampionId: 'annalita', enemyChampionId: 'slayther' });
function kill(world, at, victim = world.enemyBot, killer = world.player) {
  world.elapsedTime = at;
  victim.alive = true; victim.hp = 1;
  handleUnitDeath(world, victim, killer);
}

test('a champion kill announces both portrait identities, followed by ACE in 1v1', () => {
  const world = setup();
  dealDamage(world, world.player, world.enemyBot, 99999, 'true');
  const [slain, ace] = events(world);
  assert.equal(world.player.kills, 1);
  assert.equal(world.player.killStreak, 1);
  assert.equal(slain.kind, 'kill');
  assert.equal(slain.text, 'has slain');
  assert.deepEqual(slain.killer, { championId:'annalita', team:'blue' });
  assert.deepEqual(slain.victim, { championId:'slayther', team:'red' });
  assert.equal(ace.text, 'ACE!');
  assert.equal(ace.team, 'blue');
  handleUnitDeath(world, world.enemyBot, world.player);
  assert.equal(events(world).length, 2, 'a dead target cannot announce twice');
});

test('multikills accept an exact 10-second gap and restart after a larger gap', () => {
  for (const [gap, expected] of [[10,'has scored a Double Kill!'],[10.0001,'has slain']]) {
    const world = setup();kill(world,0);kill(world,gap);
    assert.equal(events(world).filter(e=>e.kind==='kill'||e.kind==='multikill')[1].text,expected);
    assert.equal(world.player.multiKillCount,gap===10?2:1);
  }
  const world=setup();kill(world,0);kill(world,9);kill(world,18);
  assert.equal(world.player.multiKillCount,3,'window is measured from the previous kill, not the first');
  assert.ok(events(world).some(e=>e.text==='has scored a Triple Kill!'));
});

test('Double, Triple, Quadra and PENTA replace normal kill text and suppress corresponding streak messages', () => {
  const world=setup();
  for(let i=0;i<5;i++)kill(world,i);
  assert.deepEqual(events(world).filter(e=>e.kind==='multikill').map(e=>e.text),[
    'has scored a Double Kill!','has scored a Triple Kill!','has scored a Quadra Kill!','has scored a PENTAKILL!',
  ]);
  assert.equal(events(world).filter(e=>e.kind==='streak').length,0);
  assert.equal(events(world).filter(e=>e.kind==='kill').length,1);
});

test('uninterrupted kills reach spree, rampage, unstoppable and godlike even outside the multikill window', () => {
  const world=setup();
  for(let i=0;i<7;i++)kill(world,i*11);
  assert.deepEqual(events(world).filter(e=>e.kind==='streak').map(e=>e.text),[
    'is on a killing spree!','is on a rampage!','is unstoppable!','is godlike!','is godlike!',
  ]);
  assert.equal(world.player.killStreak,7);
});

test('only the matching Triple/Quadra/PENTA suppresses a streak milestone', () => {
  const world=setup();
  for(const at of [0,11,22,23])kill(world,at);
  const last=events(world).slice(-3);
  assert.deepEqual(last.map(e=>e.text),['has scored a Double Kill!','is on a rampage!','ACE!']);
});

test('dying resets the victim streak without changing lifetime kills', () => {
  const world=setup();kill(world,0);kill(world,11);
  assert.equal(world.player.killStreak,2);
  kill(world,12,world.player,world.enemyBot);
  assert.equal(world.player.killStreak,0);
  assert.equal(world.player.kills,2);
  world.player.alive=true;kill(world,24);
  assert.equal(world.player.killStreak,1);
  assert.equal(world.player.kills,3);
  assert.equal(events(world).filter(e=>e.kind==='streak').length,0);
});

test('time-based multikills can include posthumous damage while the death resets the no-death streak', () => {
  const world=setup();kill(world,0);
  kill(world,1,world.player,world.enemyBot);
  kill(world,2);
  assert.equal(world.player.alive,false);
  assert.equal(world.player.multiKillCount,2);
  assert.equal(world.player.killStreak,1);
  assert.ok(events(world).some(e=>e.text==='has scored a Double Kill!'));
});

test('ACE waits for the final living opposing champion and follows its kill announcement', () => {
  const world=setup();
  const extra=[createChampion(getChampionDef('reeva'),'red'),createChampion(getChampionDef('annalita'),'red')];
  world.champions.push(...extra);
  kill(world,0);
  assert.equal(events(world).filter(e=>e.kind==='ace').length,0);
  kill(world,1,extra[0]);
  assert.equal(events(world).filter(e=>e.kind==='ace').length,0);
  kill(world,2,extra[1]);
  assert.deepEqual(events(world).slice(-2).map(e=>e.text),['has scored a Triple Kill!','ACE!']);
  assert.equal(events(world).filter(e=>e.kind==='ace').length,1);
  handleUnitDeath(world,extra[1],world.player);
  assert.equal(events(world).filter(e=>e.kind==='ace').length,1);
});

test('minions/buildings do not award champion streaks, while a champion killed by a tower still announces a death and wipe', () => {
  const world=setup();
  const minion=createMinion('melee','red');
  handleUnitDeath(world,minion,world.player);
  assert.equal(events(world).length,0);
  const tower=world.structures.find(unit=>unit.team==='blue'&&unit.structureKind==='turret');
  handleUnitDeath(world,world.enemyBot,tower);
  assert.equal(world.player.killStreak,0);
  const [death,ace]=events(world);
  assert.equal(death.text,'has been slain.');
  assert.equal(death.killer,null);
  assert.equal(death.victim.championId,'slayther');
  assert.equal(ace.text,'ACE!');
});

test('a mutual wipe keeps both teams and portrait snapshots even when killers are dead', () => {
  const world=setup();kill(world,0);
  kill(world,0,world.player,world.enemyBot);
  assert.equal(events(world).filter(e=>e.kind==='ace').length,2);
  assert.deepEqual(events(world).filter(e=>e.kind==='ace').map(e=>e.team),['blue','red']);
  assert.equal(events(world).find(e=>e.kind==='kill'&&e.team==='red').killer.championId,'slayther');
});

test('the queue switches at exact duration, carries leftover time and clears after its final message', () => {
  const world=setup();kill(world,0);
  updateAnnouncer(world.announcer,ANNOUNCEMENT_DURATION-0.01);
  assert.equal(world.announcer.current.text,'has slain');
  updateAnnouncer(world.announcer,0.01);
  assert.equal(world.announcer.current.text,'ACE!');
  assert.ok(Math.abs(world.announcer.current.elapsed)<1e-9);
  updateAnnouncer(world.announcer,0.5);
  assert.ok(Math.abs(world.announcer.current.elapsed-0.5)<1e-9);
  updateAnnouncer(world.announcer,ANNOUNCEMENT_DURATION-0.5);
  assert.equal(world.announcer.current,null);
  const queue=createAnnouncerState();
  assert.doesNotThrow(()=>updateAnnouncer(queue,100));
  kill(world,11);
  updateAnnouncer(world.announcer,ANNOUNCEMENT_DURATION+0.4);
  assert.equal(world.announcer.current.text,'ACE!');
  assert.ok(Math.abs(world.announcer.current.elapsed-0.4)<1e-9);
});

test('announcements continue expiring at match end without advancing combat time', () => {
  const world=setup();kill(world,0);world.phase='ended';
  world.step(0.05);
  assert.equal(world.elapsedTime,0);
  assert.equal(world.announcer.current.elapsed,0.05);
});

test('saves preserve current notification progress, queued ACE and both kill counters', () => {
  const world=setup();kill(world,3);
  updateAnnouncer(world.announcer,1.2);
  const restored=restoreWorld(parseSave(JSON.stringify(createSave(profile,world))).match);
  assert.deepEqual(restored.announcer,world.announcer);
  assert.equal(restored.player.killStreak,1);
  assert.equal(restored.player.lastChampionKillAt,3);
  kill(restored,12);
  assert.equal(restored.player.multiKillCount,2);
  assert.ok(events(restored).some(e=>e.text==='has scored a Double Kill!'));
  updateAnnouncer(restored.announcer,1.2);
  assert.equal(restored.announcer.current.text,'ACE!');
});

test('older saves load with empty announcer state and safe default counters', () => {
  const save=createSave(profile,setup());
  delete save.match.announcer;
  for(const champion of save.match.champions){delete champion.killStreak;delete champion.multiKillCount;delete champion.lastChampionKillAt;}
  const restored=restoreWorld(parseSave(JSON.stringify(save)).match);
  assert.deepEqual(restored.announcer,createAnnouncerState());
  assert.equal(restored.player.killStreak,0);
  assert.equal(restored.player.multiKillCount,0);
  assert.equal(restored.player.lastChampionKillAt,null);
});

test('malformed imported announcer queues and counters are rejected', () => {
  for(const mutate of [
    s=>s.match.announcer.nextId=1,
    s=>s.match.announcer.current.killer.championId='missing',
    s=>s.match.announcer.current.duration=-1,
    s=>s.match.announcer.queue[0].id=s.match.announcer.current.id,
    s=>s.match.champions[0].killStreak=-1,
    s=>s.match.champions[0].lastChampionKillAt=1000,
  ]){
    const world=setup();kill(world,0);const save=createSave(profile,world);mutate(save);
    assert.throws(()=>parseSave(JSON.stringify(save)));
  }
});
