import test from 'node:test';
import assert from 'node:assert/strict';
import {masteryBonus,masteryPoints,finishMatch,newSummoner,parseSummoner,summonerLevel} from '../src/persistence/summoner.js';
import {GameWorld} from '../src/engine/game-world.js';
import {createSave} from '../src/persistence/save-game.js';
const profile={name:'Meridian',avatar:'antares'};
const make=()=>new GameWorld({playerChampionId:'antares',enemyChampionId:'arin'});

test('only finished matches award XP and cycle three distinct missions',()=>{
  let s=newSummoner(profile);
  const w=make();
  w.player.cs=31;
  assert.equal(finishMatch(s,w),s);
  w.phase='ended';w.winner=w.player.team;w.player.missionStats={structures:2};
  s=finishMatch(s,w);
  assert.equal(s.xp,250);assert.equal(s.missions[2].progress,1);
  assert.deepEqual(s.missions.map(m=>m.id),[3,4,2]);
  assert.equal(finishMatch(s,w),s);
  for(let i=0;i<6;i++){
    const next=make();next.phase='ended';next.winner=i%2?'blue':'red';
    s=finishMatch(s,next);
  }
  assert.equal(s.games,7);assert.equal(s.history.length,5);
  assert.ok(summonerLevel(s.xp)>1);
  assert.deepEqual(parseSummoner(JSON.stringify(s)),s);
  assert.ok(!Object.hasOwn(s,'match'));
});

test('legacy unfinished checkpoints import only the profile, invalid mission IDs are rejected',()=>{
  const old=createSave(profile,make());
  assert.deepEqual(parseSummoner(JSON.stringify(old)),newSummoner(profile));
  const s=newSummoner(profile);s.missions[0].id=777;
  assert.throws(()=>parseSummoner(JSON.stringify(s)));
});

test('mastery outlasts history and legacy saves recover only known matches',()=>{
  let s=newSummoner(profile);
  for(let i=0;i<7;i++){
    const world=make();world.phase='ended';world.winner=i%2?'red':'blue';
    s=finishMatch(s,world);
  }
  assert.deepEqual(s.mastery.antares,{games:7,wins:4});
  assert.deepEqual(parseSummoner(JSON.stringify(s)).mastery,s.mastery);
  delete s.mastery;
  const migrated=parseSummoner(JSON.stringify(s));
  assert.deepEqual(migrated.mastery.antares,{games:5,wins:3});
  assert.deepEqual(parseSummoner(JSON.stringify(migrated)),migrated);
});

test('performance bonus counts assists and effective contributions, caps at 100 and survives export',()=>{
  const w=make(), p=w.player;
  p.kills=0; p.deaths=1; p.assists=2;
  assert.equal(masteryBonus(p,600),10);
  p.assists=20;
  p.missionStats={casts:5,abilityDamage:600,damage:4000,damageTaken:3000,healing:1500,utility:10};
  assert.equal(masteryBonus(p,600),100);
  w.elapsedTime=600; w.phase='ended'; w.winner=p.team;
  const s=finishMatch(newSummoner(profile),w);
  assert.equal(masteryPoints(parseSummoner(JSON.stringify(s)).mastery.antares),200);
  assert.equal(masteryBonus({missionStats:{casts:100}},600),0);
});

test('utility follows the source and target of generic combat effects',async()=>{
  const {applyTimedEffect,cleanseControl}=await import('../src/engine/status-effects.js');
  const source={id:'new-champion',kind:'champion',isPlayer:true,team:'blue'};
  const enemy={kind:'champion',alive:true,team:'red',effects:[]};
  const ally={...enemy,team:'blue',effects:[]};
  const world={champions:[source,enemy,ally]};
  const slow={type:'slow',remaining:1};
  applyTimedEffect(enemy,slow,source);
  applyTimedEffect(enemy,slow,source);
  applyTimedEffect(ally,{type:'new-aura',beneficial:true,remaining:2},source);
  assert.equal(source.missionStats.utility,2);
  applyTimedEffect(ally,slow,enemy);
  assert.ok(cleanseControl(world,source,ally));
  assert.equal(cleanseControl(world,source,ally),false);
  assert.equal(source.missionStats.utility,3);
});

test('mastery table lists only champions with earned points in descending order', async()=>{
  const {summonerPage}=await import('../src/ui/summoner-page.js');
  const save=newSummoner(profile);
  const table=()=>summonerPage(save,()=>'',[]).split('<tbody>')[1].split('</tbody>')[0];
  assert.match(table(),/Complete a match/);
  save.mastery={arin:{games:1,wins:0},verosa:{games:0,wins:0},reeva:{games:2,wins:1}};
  assert.match(table(),/Reeva[\s\S]*Arin/);
  assert.doesNotMatch(table(),/Verosa|Antares/);
});
