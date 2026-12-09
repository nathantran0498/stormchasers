/**
 * Champion Select screen controller.
 */

import { CHAMPION_LIST, getChampionDef } from '../data/champions/index.js';
import { getChampionAsset } from '../../assets/sprites/champions.js';
import { getAbilityIcon } from '../../assets/icons/ability-icons.js';

export class ChampSelectUI {
  constructor(rootEl, { onStartMatch }) {
    this.root = rootEl;
    this.onStartMatch = onStartMatch;
    this.selectedPlayerId = 'annalita';
    this.selectedEnemyId = 'slayther';
  }

  show() {
    this.root.classList.remove('hidden');
    this.render();
  }

  hide() {
    this.root.classList.add('hidden');
  }

  render() {
    const playerDef = getChampionDef(this.selectedPlayerId);
    const enemyOptions = CHAMPION_LIST;

    this.root.innerHTML = `
      <div class="cs-shell">
        <header class="cs-header">
          <div>
            <div class="cs-eyebrow">STORMCHASERS • SINGLE-LANE ARENA</div>
            <h1 class="cs-title">CHAMPION SELECT</h1>
          </div>
          <div class="cs-controls-pill">
            <span><strong>Right-Click</strong> Move</span>
            <span><strong>Left-Click</strong> Target &amp; Attack</span>
            <span><strong>Q / W / E / R</strong> Cast</span>
            <span><strong>+ / Ctrl+Key</strong> Rank Up</span>
          </div>
        </header>

        <div class="cs-main">
          <section class="cs-roster-col">
            <h2 class="cs-section-label">Choose Your Champion (Blue Team)</h2>
            <div class="cs-cards">
              ${CHAMPION_LIST.map((c) => {
                const asset = getChampionAsset(c.id);
                const active = c.id === this.selectedPlayerId ? 'is-selected' : '';
                return `
                  <button class="cs-card ${active}" data-pick-player="${c.id}" style="--champ-color:${c.themeColor}">
                    <img class="cs-card-portrait" src="${asset.portrait}" alt="${c.name}" />
                    <div class="cs-card-meta">
                      <div class="cs-card-name">${c.name}</div>
                      <div class="cs-card-role">${c.role} • ${c.attackType === 'ranged' ? 'Ranged' : 'Melee'}</div>
                    </div>
                  </button>
                `;
              }).join('')}
            </div>

            <div class="cs-enemy-picker">
              <h2 class="cs-section-label">Enemy Bot Opponent (Red Team)</h2>
              <div class="cs-enemy-pills">
                ${enemyOptions
                  .map((c) => {
                    const active = c.id === this.selectedEnemyId ? 'is-selected' : '';
                    return `<button class="cs-enemy-btn ${active}" data-pick-enemy="${c.id}">${c.name}</button>`;
                  })
                  .join('')}
              </div>
            </div>
          </section>

          <section class="cs-detail-col" style="--champ-color:${playerDef.themeColor}">
            <div class="cs-hero-banner">
              <img class="cs-hero-portrait" src="${getChampionAsset(playerDef.id).portrait}" alt="${playerDef.name}" />
              <div>
                <div class="cs-hero-role">${playerDef.role} • ${playerDef.resourceType}</div>
                <h2 class="cs-hero-name">${playerDef.name} <span class="cs-hero-title">${playerDef.title}</span></h2>
                <p class="cs-hero-summary">${playerDef.summary}</p>
                <div class="cs-base-stats">
                  <span>HP <b>${playerDef.stats.maxHp}</b></span>
                  <span>AD <b>${playerDef.stats.attackDamage}</b></span>
                  <span>AP <b>${playerDef.stats.abilityPower}</b></span>
                  <span>ARM <b>${playerDef.stats.armor}</b></span>
                  <span>MR <b>${playerDef.stats.magicResist}</b></span>
                  <span>AS <b>${playerDef.stats.attackSpeed.toFixed(2)}</b></span>
                  <span>MS <b>${playerDef.stats.moveSpeed}</b></span>
                </div>
              </div>
            </div>

            <div class="cs-abilities-list">
              ${['P', 'Q', 'W', 'E', 'R']
                .map((slot) => {
                  const ab = playerDef.abilities[slot];
                  const meta =
                    slot === 'P'
                      ? 'Passive'
                      : `CD: ${ab.cooldown.join('/')}s • Cost: ${ab.cost.join('/')} Mana`;
                  return `
                    <div class="cs-ability-row">
                      <img class="cs-ab-icon" src="${getAbilityIcon(playerDef.id, slot)}" alt="${ab.name}" />
                      <div class="cs-ab-body">
                        <div class="cs-ab-head">
                          <span class="cs-ab-slot">${slot}</span>
                          <span class="cs-ab-name">${ab.name}</span>
                          <span class="cs-ab-meta">${meta}</span>
                        </div>
                        <div class="cs-ab-desc">${ab.description}</div>
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>

            <div class="cs-footer-actions">
              <button class="cs-start-btn" id="btn-start-match">LOCK IN &amp; ENTER LANE</button>
            </div>
          </section>
        </div>
      </div>
    `;

    this.root.querySelectorAll('[data-pick-player]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedPlayerId = btn.dataset.pickPlayer;
        if (this.selectedEnemyId === this.selectedPlayerId) {
          const other = CHAMPION_LIST.find((c) => c.id !== this.selectedPlayerId);
          if (other) this.selectedEnemyId = other.id;
        }
        this.render();
      });
    });

    this.root.querySelectorAll('[data-pick-enemy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedEnemyId = btn.dataset.pickEnemy;
        this.render();
      });
    });

    this.root.querySelector('#btn-start-match').addEventListener('click', () => {
      this.onStartMatch({
        playerChampionId: this.selectedPlayerId,
        enemyChampionId: this.selectedEnemyId,
      });
    });
  }
}
