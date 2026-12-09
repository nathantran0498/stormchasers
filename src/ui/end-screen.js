/**
 * Victory / Defeat overlay modal.
 */

import { TEAMS } from '../data/constants.js';

export class EndScreenUI {
  constructor(rootEl, { onPlayAgain, onChampSelect }) {
    this.root = rootEl;
    this.onPlayAgain = onPlayAgain;
    this.onChampSelect = onChampSelect;
    this.shownForMatch = false;
  }

  reset() {
    this.shownForMatch = false;
    this.root.classList.add('hidden');
    this.root.innerHTML = '';
  }

  show(world) {
    if (this.shownForMatch) return;
    this.shownForMatch = true;

    const victory = world.winner === TEAMS.BLUE;
    const mins = Math.floor(world.elapsedTime / 60);
    const secs = Math.floor(world.elapsedTime % 60);
    const p = world.player;
    const b = world.enemyBot;

    this.root.classList.remove('hidden');
    this.root.innerHTML = `
      <div class="end-modal ${victory ? 'is-victory' : 'is-defeat'}">
        <div class="end-eyebrow">${victory ? 'ENEMY NEXUS DESTROYED' : 'ALLY NEXUS FALLEN'}</div>
        <h2 class="end-title">${victory ? 'VICTORY' : 'DEFEAT'}</h2>
        <div class="end-duration">Match Time: ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}</div>
        <div class="end-summary">
          <div class="end-row">
            <span>You (${p.name} • Lv.${p.level})</span>
            <b>${p.kills} / ${p.deaths} • ${p.cs} CS</b>
          </div>
          <div class="end-row">
            <span>Enemy Bot (${b.name} • Lv.${b.level})</span>
            <b>${b.kills} / ${b.deaths} • ${b.cs} CS</b>
          </div>
        </div>
        <div class="end-actions">
          <button class="end-btn primary" id="btn-play-again">PLAY AGAIN</button>
          <button class="end-btn" id="btn-back-cs">CHAMPION SELECT</button>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-play-again').addEventListener('click', () => this.onPlayAgain());
    this.root.querySelector('#btn-back-cs').addEventListener('click', () => this.onChampSelect());
  }
}
