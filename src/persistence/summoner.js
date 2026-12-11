import { normalizeProfile, parseSave, MAX_SAVE_BYTES, SAVE_STORAGE_KEY } from './save-game.js';
import { CHAMPION_LIST, getChampionDef } from '../data/champions/index.js';

export const MISSIONS = [
  ['cs', 'Harvest the lane', 'Last-hit 30 minions', 30, 60],
  ['structures', 'Break their defenses', 'Destroy 2 enemy structures', 2, 90],
  ['wins', 'Claim victory', 'Win 2 matches', 2, 100],
  ['kills', 'Champion hunter', 'Defeat 4 enemy champions', 4, 80],
  ['spent', 'Supply run', 'Spend 2,500 gold', 2500, 65],
  ['damage', 'On the offensive', 'Deal 4,000 damage to enemy champions', 4000, 85],
  ['games', 'Battle tested', 'Finish 3 matches', 3, 75],
  ['siege', 'Stop the convoy', 'Last-hit 3 siege minions', 3, 75],
  ['casts', 'Spell practice', 'Cast 40 abilities', 40, 60],
  ['minutes', 'Hold the line', 'Play 15 full minutes across completed matches', 15, 65],
];
export const XP_PER_LEVEL = 300;
export const summonerLevel = xp => 1 + Math.floor(xp / XP_PER_LEVEL);
export const masteryPoints = ({games,wins,bonus=0}) => games * 60 + wins * 40 + bonus;

// Normalize sustained contributions over at least five minutes to limit short-match spikes.
export function masteryBonus(player, seconds) {
  const stats = player.missionStats ?? {};
  const minutes = Math.max(5, seconds / 60);
  const kda = ((player.kills ?? 0) + (player.assists ?? 0)) / Math.max(1, player.deaths ?? 0);
  const utility = stats.utility ?? 0;
  const impact = (stats.abilityDamage ?? 0) + 100 * utility;
  const efficiency = stats.casts ? Math.min(1, stats.casts / 5) * impact / stats.casts : 0;
  return Math.round(
    Math.min(25, 5 * kda) +
    Math.min(20, efficiency / 5) +
    Math.min(20, (stats.damage ?? 0) / minutes / 15) +
    Math.min(10, (stats.damageTaken ?? 0) / minutes / 30) +
    Math.min(10, (stats.healing ?? 0) / minutes / 10) +
    Math.min(15, ((stats.shielding ?? 0) / 10 + 15 * utility) / minutes)
  );
}

function recordChampionGame(mastery, champion, win) {
  const record = mastery[champion] ??= {games:0, wins:0};
  record.games++;
  if (win) record.wins++;
}

export function newSummoner(profile) {
  return {format:'stormchasers-summoner',version:1,profile:normalizeProfile(profile),xp:0,games:0,wins:0,
    missions:[0,1,2].map(id=>({id,progress:0})),nextMission:3,history:[],mastery:{}};
}
export function finishMatch(save,world,date=new Date()) {
  if (world.phase!=='ended' || world.summonerRecorded) return save;
  const p=world.player, win=world.winner===p.team;
  const result=structuredClone(save);
  const totals={...p.missionStats,cs:p.cs,kills:p.kills,games:1,wins:Number(win),minutes:Math.floor(world.elapsedTime/60)};
  let xp=win?100:60;
  for (const m of result.missions) {
    const [metric,,,goal,reward]=MISSIONS[m.id];
    m.progress+=Math.floor(totals[metric]??0);
    if (m.progress<goal) continue;
    xp+=reward;
    while(result.missions.some(active=>active.id===result.nextMission)) result.nextMission=(result.nextMission+1)%MISSIONS.length;
    m.id=result.nextMission;
    m.progress=0;
    result.nextMission=(m.id+1)%MISSIONS.length;
  }
  result.games++; result.wins+=Number(win); result.xp+=xp;
  recordChampionGame(result.mastery, p.championId, win);
  const bonus = masteryBonus(p, world.elapsedTime);
  const record = result.mastery[p.championId];
  if (bonus) record.bonus = (record.bonus ?? 0) + bonus;
  result.history.unshift({champion:p.championId,win,seconds:Math.floor(world.elapsedTime),kills:p.kills,
    deaths:p.deaths,assists:p.assists,cs:p.cs,xp,date:date.toISOString()});
  result.history=result.history.slice(0,5);
  world.summonerRecorded=true;
  return result;
}

const count = n=>Number.isSafeInteger(n) && n>=0;
export function parseSummoner(text) {
  if (typeof text!=='string' || new TextEncoder().encode(text).length>MAX_SAVE_BYTES) throw Error('Save files must be smaller than 4 MB.');
  let s;
  try { s=JSON.parse(text); } catch { throw Error('Unable to read the JSON file.'); }
  if (s?.format==='stormchasers') {
    const old=parseSave(text), fresh=newSummoner(old.profile);
    if (old.match?.phase==='ended') return finishMatch(fresh,{...old.match,player:old.match.champions.find(c=>c.isPlayer)},new Date(old.savedAt));
    return fresh;
  }
  if(s?.format!=='stormchasers-summoner' || s.version!==1 || !count(s.xp) || !count(s.games) ||
     !count(s.wins) || s.wins>s.games || !count(s.nextMission) || s.nextMission>=MISSIONS.length ||
     !Array.isArray(s.missions) || s.missions.length!==3 || new Set(s.missions.map(m=>m?.id)).size!==3 ||
     !s.missions.every(m=>count(m?.id) && MISSIONS[m.id] && count(m.progress) && m.progress<MISSIONS[m.id][3]) ||
     !Array.isArray(s.history) || s.history.length!==Math.min(s.games,5) || !s.history.every(h=>
       h && typeof h.champion==='string' && getChampionDef(h.champion)?.id===h.champion && typeof h.win==='boolean' &&
       [h.seconds,h.kills,h.deaths,h.assists,h.cs,h.xp].every(count) && typeof h.date==='string' && Number.isFinite(Date.parse(h.date))))
    throw Error('Invalid Summoner save.');
  const mastery = {};
  if (s.mastery === undefined) {
    for (const row of s.history) recordChampionGame(mastery, row.champion, row.win);
  } else {
    if (!s.mastery || typeof s.mastery !== 'object' || Array.isArray(s.mastery)) throw Error('Invalid Champion Mastery.');
    for (const [id, record] of Object.entries(s.mastery)) {
      if (!CHAMPION_LIST.some(champion => champion.id === id) || !count(record?.games) ||
          !count(record.wins) || record.wins > record.games || record.games > s.games) throw Error('Invalid Champion Mastery.');
      if (record.bonus !== undefined && (!count(record.bonus) || record.bonus > 100 * record.games))
        throw Error('Invalid Champion Mastery bonus.');
      mastery[id] = {games:record.games, wins:record.wins};
      if (record.bonus) mastery[id].bonus = record.bonus;
    }
  }
  return {...newSummoner(s.profile),mastery,xp:s.xp,games:s.games,wins:s.wins,nextMission:s.nextMission,
    missions:s.missions.map(({id,progress})=>({id,progress})),
    history:s.history.map(({champion,win,seconds,kills,deaths,assists,cs,xp,date})=>({champion,win,seconds,kills,deaths,assists,cs,xp,date}))};
}
export function readSummoner(storage) {
  const raw=storage.getItem(SAVE_STORAGE_KEY);
  if (!raw) return null;
  const save=parseSummoner(raw);
  const migrated=JSON.stringify(save);
  if (migrated!==raw) {
    try { storage.setItem(SAVE_STORAGE_KEY,migrated); } catch { /* A readable profile can still be exported. */ }
  }
  return save;
}
