import { getChampionAsset } from '../../assets/sprites/champions.js';
import { getChampionDef } from '../data/champions/index.js';
import { escapeHtml } from './html.js';

function avatar(champion) {
  if (!champion) return '';
  const name = getChampionDef(champion.championId).name;
  return `<span class="announcer-portrait" data-team="${champion.team}"><img src="${getChampionAsset(champion.championId)[champion.ascended?'ascended':'portrait']}" alt="${name} (${champion.team} team)" /></span>`;
}

export class BattleAnnouncerUI {
  constructor(root) {
    this.root = root;
    this.reset();
  }

  reset() {
    this.root.replaceChildren();
    this.root.classList.add('hidden');
    this.world = null;
    this.eventId = null;
  }

  update(world) {
    const event = world.announcer?.current;
    if (!event) {
      if (this.eventId !== null) this.root.replaceChildren();
      this.eventId = null;
      this.root.classList.add('hidden');
      return;
    }
    if (this.world !== world || this.eventId !== event.id) {
      this.world = world;
      this.eventId = event.id;
      this.root.className = 'battle-announcer';
      this.root.dataset.kind = event.kind;
      this.root.dataset.team = event.team;
      this.root.dataset.tier = event.tier;
      // Animate the inner node, so consecutive messages always get an entrance.
      this.root.innerHTML = `<div class="announcer-banner">${avatar(event.killer ?? (event.kind === 'death' ? event.victim : null))}<span class="announcer-text">${escapeHtml(event.text)}</span>${event.kind === 'kill' || event.kind === 'shutdown' ? avatar(event.victim) : ''}${event.kind === 'shutdown' ? '<span class="announcer-text">!</span>' : ''}</div>`;
    }
    this.root.classList.remove('hidden');
    this.root.classList.toggle('is-leaving', event.elapsed >= event.duration - 0.28);
  }
}
