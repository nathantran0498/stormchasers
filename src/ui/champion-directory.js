import { CHAMPION_LIST } from '../data/champions/index.js';
import { getChampionAsset } from '../../assets/sprites/champions.js';
import { getAbilityIcon } from '../../assets/icons/ability-icons.js';
import { getAbilityOverview } from './ability-overview.js';

const roles = ['All', 'Tank', 'Fighter', 'Mage', 'Assassin', 'Marksman', 'Support'];
const bios = {
  lesley:'Stationed along the most perilous frontiers, Lesley has earned her reputation through exceptional marksmanship and an unwavering vigilance. Her keen senses allow her to detect threats long before others recognize their presence, while her remarkable agility keeps her beyond the reach of those who pursue her. Neither darkness nor distance offers sanctuary to those unfortunate enough to find themselves within her sights.',
  ciara:"To Ciara, swordsmanship is an art perfected through discipline, precision, and an unwavering pursuit of excellence. Renowned for her graceful yet merciless fencing techniques, she dismantles her opponents' defenses with calculated movements, turning their aggression against them. Every confrontation is a performance in which she dictates the rhythm, and those unfortunate enough to challenge her rarely survive to witness its final act.",
  verosa:'Guided by an unwavering sense of duty, Verosa has dedicated her life to defending those who cannot defend themselves. Armed with her radiant shield and steadfast blade, she stands resolute against even the most overwhelming adversaries. Neither fear nor suffering can persuade her to abandon her oath, for she believes that true valor lies not in conquering others, but in refusing to forsake those who depend on her.',
  barnard:'Having devoted his life to confronting the malevolent forces that haunt the mortal realm, Barnard wanders from one afflicted settlement to another, seeking neither wealth nor recognition. Through years of mastering martial arts and ancient talismanic rituals, he has become a formidable adversary to wicked spirits. Wherever darkness takes hold, Barnard stands unwavering, shielding the innocent and liberating those bound by its influence.',
  antares: 'An archaic, mythological creature that doubts even the most erudite explorers and archeologists. No artifacts that were ever unveiled mentioned the slightest of their existence alongside the evolution of humanity. No one was ever found alive upon alleged encounter with Antares.',
  annalita: 'Born amid a tundra blizzard and descending from the Frostguard lineage through her father, Annalita exhibits the innate ability to control and direct ice shards, as well as to summon icebergs to serve her strategic needs. When provoked, her fury manifests in the form of an untimely and perilous snowstorm.',
  arin: 'Recognized as one of the most lethal assassins, Arin operates with calculated patience, navigating the shadows and executing her targets without a trace. Since accepting her first assignment, she has never failed a mission. Armed with a pair of enchanted kama, she instills overwhelming terror in her victims during their final moments.',
  slayther: 'A fierce and ruthless General of the Vindicta Party, Slayther embodies a formidable threat on any battlefield. His mere presence serves as a definitive manifestation of power and dominance, as he relentlessly crushes and annihilates opposing forces—particularly those whose hubris blinds them to the peril of retreat.',
  reeva: 'An ambitious young prodigy, Reeva brings chaos to the battlefield through the use of improvised chemicals and potent elixirs. Her concoctions corrode her opponents from within, gradually deteriorating both their physical vitality and cognitive faculties.',
};
const roster = [...CHAMPION_LIST].sort((a,b)=>a.name.localeCompare(b.name,'en'));

export function directoryMarkup(role) {
  const visible = roster.filter(c=>role==='All' || c.role===role || c.roles?.includes(role) || (role==='Fighter' && c.role==='Warrior'));
  return `<main class="cd-main"><h1>Champions</h1><div class="cd-filters" role="group" aria-label="Filter champions by role">
    ${roles.map(r=>`<button data-role="${r}" aria-pressed="${r===role}">${r}</button>`).join('')}</div>
    <div class="cd-grid">${visible.map(c=>`<a class="cd-card" href="#champions/${c.id}">
      <img src="${getChampionAsset(c.id).card ?? getChampionAsset(c.id).portrait}" alt=""><span class="cd-caption"><small>${c.roles?.join(' · ') ?? c.role}</small><strong>${c.name}</strong><span>${c.title}</span></span></a>`).join('')}</div>
    ${visible.length?'':`<p role="status">No ${role.toLowerCase()} champions are available yet.</p>`}</main>`;
}

export function championMarkup(c) {
  const art = getChampionAsset(c.id);
  return `<main class="cd-main"><a href="#champions" class="cd-back">← All champions</a>
    <section class="cd-profile"><img class="cd-art" src="${art.splash ?? art.portrait}" alt="${c.name}">
    <div><small>${c.roles?.join(' · ') ?? c.role}</small><h1>${c.name}</h1><h2>${c.title}</h2><p>${c.biography ?? bios[c.id]}</p>${c.id==='antares' ? '<blockquote>“He was not a knight who has survived the ages. He was something the ages themselves have failed to bury!” <cite>— Anonymous survived explorer</cite></blockquote>' : ''}</div></section>
    <section class="cd-kit"><h2>Abilities</h2>${['P','Q','W','E','R'].map(slot=>{
      const overview=getAbilityOverview(c.id,slot);
      return `<article><img src="${getAbilityIcon(c.id,slot)}" alt=""><div><small>${slot==='P'?'Passive':slot} · ${overview.targeting}</small>
      <h3>${c.abilities[slot].name}</h3><p>${overview.description}</p></div></article>`;
    }).join('')}</section></main>`;
}
