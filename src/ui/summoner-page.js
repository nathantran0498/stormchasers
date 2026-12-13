import { MISSIONS, XP_PER_LEVEL, masteryPoints, summonerLevel } from '../persistence/summoner.js';
import { CHAMPION_LIST, getChampionDef } from '../data/champions/index.js';
import { getChampionAsset } from '../../assets/sprites/champions.js';
import { escapeHtml as h } from './html.js';

export function summonerPage(save,avatarSource,avatars) {
  const {profile,xp,games,wins,history}=save;
  const level=summonerLevel(xp), current=xp%XP_PER_LEVEL;
  const asset=getChampionAsset(profile.avatar==='emblem'?'annalita':profile.avatar);
  const art=asset.banner ?? asset.splash;
  const missions=save.missions.map(m=>{
    const [,name,description,goal,reward]=MISSIONS[m.id];
    return `<article><div class="su-line"><strong>${name}</strong><b>+${reward} XP</b></div><p>${description}</p><div class="su-meter"><progress value="${m.progress}" max="${goal}" aria-label="${name}"></progress><small>${m.progress.toLocaleString('en-US')} / ${goal.toLocaleString('en-US')}</small></div></article>`;
  }).join('');
  const masteryRows = CHAMPION_LIST.map(({id,name}) => {
    const record = save.mastery[id] ?? {games:0, wins:0};
    return {id, name, points:masteryPoints(record), wins:record.wins};
  }).filter(row => row.points > 0).sort((a,b) => b.points - a.points || a.name.localeCompare(b.name, 'en'))
    .map(({id,name,points,wins}) => `<tr><th scope="row"><img src="${getChampionAsset(id).portrait}" alt="">${h(name)}</th><td>${points.toLocaleString('en-US')}</td><td>${wins.toLocaleString('en-US')}</td></tr>`).join('');
  const matches=history.map(row=>{
    const champ=getChampionDef(row.champion);
    return `<li><img src="${getChampionAsset(row.champion).portrait}" alt=""><div><strong class="${row.win?'su-win':'su-loss'}">${row.win?'Victory':'Defeat'}</strong><small>${champ.name} · Ancient Ruin</small></div><div><strong>${row.kills} / ${row.deaths} / ${row.assists}</strong><small>KDA · ${row.cs} CS</small></div><div><strong>+${row.xp} XP</strong><small>${Math.floor(row.seconds/60)}:${String(row.seconds%60).padStart(2,'0')}</small></div></li>`;
  }).join('');
  return `<main class="su-page"><div class="su-heading"><h1>Summoner</h1><button class="sc-button" id="btn-export-profile">Download Summoner save</button></div>
    <section class="su-hero">
      <img class="su-banner-art" src="${art}" alt="">
      <div class="su-pennant"><img src="${avatarSource(profile.avatar)}" alt="Summoner avatar"></div>
      <div class="su-identity"><h2>${h(profile.name)}</h2><div class="su-line"><strong>Summoner level ${level}</strong><small>${current} / ${XP_PER_LEVEL} XP</small></div>
      <progress value="${current}" max="${XP_PER_LEVEL}" aria-label="Summoner level progress"></progress>
      <button class="sc-text-button" id="su-edit" aria-expanded="false" aria-controls="su-avatars">Change avatar</button></div>
    </section><div id="su-avatars" hidden>${avatars.map(id=>`<button data-avatar="${id}" aria-pressed="${id===profile.avatar}" aria-label="${id==='emblem'?'Stormchasers emblem':getChampionDef(id).name}"><img src="${avatarSource(id)}" alt=""></button>`).join('')}</div>
    <div class="su-record"><span>Career record</span><b>${games} <small>matches</small></b><b>${wins} <small>wins</small></b><b>${games?Math.round(100*wins/games):0}% <small>win rate</small></b></div>
    <div class="su-columns"><section><h2>Active missions</h2><p>Progress is awarded when a match ends.</p>${missions}</section><section><h2>Match history</h2><p>Your five latest completed battles.</p>${matches?`<ul>${matches}</ul>`:'<div class="su-empty">Finish your first match to record a result.</div>'}</section></div>
    <section class="su-mastery"><h2>Champion Mastery</h2><p>Earn 100 points for a victory or 60 for a defeat, plus up to 100 for KDA, ability impact, damage dealt and taken, healing, and support.</p>
      <details class="su-scoring"><summary>How mastery is scored</summary>
      <dl><dt>KDA · 25 pts</dt><dd>Kills and assists per death.</dd>
      <dt>Ability impact · 20 pts</dt><dd>Damage and utility delivered per cast.</dd>
      <dt>Damage dealt · 20 pts</dt><dd>Enemy champion health removed.</dd>
      <dt>Damage taken · 10 pts</dt><dd>Health lost to enemy champions.</dd>
      <dt>Healing · 10 pts</dt><dd>Missing health restored to champions.</dd>
      <dt>Support · 15 pts</dt><dd>Shield damage absorbed, enemy control, allied buffs and successful cleanses.</dd></dl></details>
      <table aria-label="Champion Mastery"><thead><tr><th scope="col">Champion</th><th scope="col" aria-sort="descending">Mastery points</th><th scope="col">Wins</th></tr></thead><tbody>${masteryRows || '<tr><td colspan="3" class="su-empty">Complete a match to earn your first mastery points.</td></tr>'}</tbody></table></section></main>`;
}
