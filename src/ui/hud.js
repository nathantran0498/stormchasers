/**
 * In-game HUD: stats readout, health/mana bars, P/Q/W/E/R ability bar,
 * rank-up '+' controls, ability tooltips, match scoreboard, and event feed.
 */

import { getChampionAsset } from '../../assets/sprites/champions.js';
import { equipment, statLabels } from '../data/equipment.js';
import { INVENTORY_LIMIT, slotQuantity } from '../engine/equipment.js';
import { equipmentArt, statAmount } from './equipment-shop.js';
import { escapeHtml } from './html.js';
import { BattleAnnouncerUI } from './battle-announcer.js';
import { getAbilityIcon } from '../../assets/icons/ability-icons.js';
import { TARGET_TYPES } from '../data/constants.js';
import { describeAbility, formatDistance } from './ability-description.js';
import { computeUnitStats } from '../engine/stats.js';
import {
  canRankUpAbility,
  getAbilityCost,
  rankUpAbility,
} from '../engine/ability-system.js';

function itemTooltip(item) {
  return '<strong>'+escapeHtml(item.name)+'</strong><small>'+item.price+' G</small>' +
            Object.entries(item.stats).map(([stat,value]) => '<div>'+statAmount(stat,value)+' '+statLabels[stat]+'</div>').join('') +
            (item.passiveName ? '<b>'+escapeHtml(item.passiveName)+'</b>' : '') +
            (item.text ? '<p>'+escapeHtml(item.text)+'</p>' : '');
}

function recapRows(world,player) {
  return (player.deathRecap ?? []).map((row,index) => {
    const source = world.findUnitById(row.id);
    const skills = Object.entries(row.amounts).map(([slot,amount]) => {
      const spell = source?.def?.abilities[slot];
      const name = spell?.name ?? 'Basic attack';
      const art = spell ? getAbilityIcon(row.championId,slot) : row.championId ? getChampionAsset(row.championId).portrait : null;
      const info = spell ? describeAbility(source,slot) : 'Damage dealt by basic attacks.';
      return `<button class="recap-skill" aria-label="${escapeHtml(name)}: ${Math.round(amount)} damage">
        ${art ? `<img src="${art}" alt="">` : ''}<small>${slot}</small><b>${Math.round(amount)}</b>
        <span class="hud-item-tip" role="tooltip"><strong>${escapeHtml(name)}</strong><p>${escapeHtml(info)}</p></span></button>`;
    }).join('');
    return `<div class="recap-row"><span><small>${index?'Assist':'Killer'}</small>${escapeHtml(row.name ?? 'Enemy')}</span>${skills}</div>`;
  }).join('');
}

export class HudUI {
  constructor(rootEl, { camera, uiState, onSelectChampScreen, onSaveGame }) {
    this.root = rootEl;
    this.camera = camera;
    this.uiState = uiState;
    this.onSelectChampScreen = onSelectChampScreen;
    this.onSaveGame = onSaveGame;
    this.lastBoundChampId = null;

    this.buildShell();
    this.announcer = new BattleAnnouncerUI(this.root.querySelector('#battle-announcer'));
  }

  buildShell() {
    this.root.innerHTML = `
      <div class="hud-top-right">
        <div class="hud-score-pill">
          <span class="blue-text" id="hud-blue-kills">0</span>
          <span class="sep">vs</span>
          <span class="red-text" id="hud-red-kills">0</span>
          <span class="divider">|</span>
          <span title="Kills / Deaths / Assists · Hold Tab for scoreboard">KDA <b id="hud-kda">0/0/0</b></span>
          <span>CS <b id="hud-cs">0</b></span>
          <span class="divider">|</span>
          <span id="hud-wave-countdown" hidden></span>
          <span id="hud-timer">00:00</span>
        </div>
        <button class="hud-mini-btn" id="btn-cam-lock" title="Toggle Camera Lock (Y). Free camera: screen edges, left-/middle-drag, arrow keys or minimap.">Cam: Locked</button>
        <button class="hud-mini-btn" id="btn-save-game">Download Summoner save</button>
        <button class="hud-mini-btn" id="btn-quit-match" title="Leave and discard this unfinished match">Home</button>
      </div>

      <section class="match-board hidden" aria-label="Match scoreboard">
        <h2>Scoreboard</h2>
        ${['blue', 'red'].map(team => `<section class="board-team ${team}">
          <h3>${team === 'blue' ? 'Blue Team' : 'Red Team'}</h3>
          <table><thead><tr><th>Champion</th><th>K/D/A</th><th>CS</th><th>Equipment</th></tr></thead><tbody data-roster="${team}"></tbody></table>
        </section>`).join('')}
      </section>
      <div class="battle-announcer hidden" id="battle-announcer" role="status" aria-live="polite" aria-atomic="true"></div>
      <div class="hud-feed" id="hud-feed"></div>
      <div class="hud-respawn hidden" id="hud-respawn"><strong id="respawn-clock"></strong><div id="recap-rows"></div></div>

      <div class="hud-bottom-center">
        <div class="hud-tooltip hidden" id="hud-tooltip"></div>

        <div class="hud-champ-box">
          <strong class="hud-champ-name" id="hud-champ-name"></strong>
          <div class="hud-stats-grid">
            <div class="stat-cell" title="Attack damage"><span class="stat-k">AD</span><span class="stat-v" id="stat-ad">0</span></div>
            <div class="stat-cell" title="Ability power"><span class="stat-k">AP</span><span class="stat-v" id="stat-ap">0</span></div>
            <div class="stat-cell" title="Armor"><span class="stat-k">ARM</span><span class="stat-v" id="stat-arm">0</span></div>
            <div class="stat-cell" title="Magic resistance"><span class="stat-k">MR</span><span class="stat-v" id="stat-mr">0</span></div>
            <div class="stat-cell" title="Attack speed"><span class="stat-k">AS</span><span class="stat-v" id="stat-as">0</span></div>
            <div class="stat-cell stat-pen" title="Armor penetration (flat | percent)"><span class="stat-k">ARP:</span><span class="stat-v" id="stat-arp">0 | 0%</span></div>
            <div class="stat-cell stat-pen" title="Magic penetration (flat | percent)"><span class="stat-k">MRP:</span><span class="stat-v" id="stat-mrp">0 | 0%</span></div>
            <div class="stat-cell" title="Critical strike chance"><span class="stat-k">CRIT:</span><span class="stat-v" id="stat-crit">0%</span></div>
            <div class="stat-cell" title="Movement speed"><span class="stat-k">MS</span><span class="stat-v" id="stat-ms">0</span></div>
          </div>
        </div>

        <div class="hud-medallion">
          <div class="hud-portrait-wrap">
            <img id="hud-portrait" alt="Champion" />
            <div class="hud-level-badge" id="hud-level">1</div>
          </div>
          <div class="hud-xp-bar"><div class="hud-xp-fill" id="hud-xp-fill"></div></div>
        </div>

        <div class="hud-center-deck">
          <div class="hud-skill-points hidden" id="hud-skill-points"></div>
          <div class="hud-abilities-row" id="hud-abilities-row"></div>
          <div class="hud-bars">
            <div class="hud-bar hp-bar">
              <div class="hud-bar-fill" id="hud-hp-fill"></div>
              <span class="hud-bar-text" id="hud-hp-text">0 / 0</span>
            </div>
            <div class="hud-bar mana-bar">
              <div class="hud-bar-fill" id="hud-mana-fill"></div>
              <span class="hud-bar-text" id="hud-mana-text">0 / 0</span>
            </div>
          </div>
        </div>
        <div class="hud-equipment">
          <div class="hud-slots" aria-label="Equipment slots">
            ${Array.from({length: INVENTORY_LIMIT}, (_, i) => `<div class="hud-item-cell"><button type="button" data-item-slot="${i}"><span class="slot-art"></span><small class="slot-count"></small><kbd>${i+1}</kbd></button><div class="hud-item-tip" role="tooltip" id="item-tip-${i}"></div></div>`).join('')}
          </div>
          <div class="hud-wallet"><strong id="hud-gold"></strong><button id="hud-recall" title="Recall to your fountain after 8 seconds. Taking damage interrupts Recall.">Recall · B</button></div>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-cam-lock').addEventListener('click', () => {
      this.camera.locked = !this.camera.locked;
    });
    this.root.querySelector('#btn-quit-match').addEventListener('click', () => {
      this.onSelectChampScreen();
    });
    this.root.querySelector('#btn-save-game').addEventListener('click', () => this.onSaveGame());
  }

  toggleScoreboard(show) {
    this.root.querySelector('.match-board').classList.toggle('hidden', !show);
  }

  updateScoreboard(world) {
    const board = this.root.querySelector('.match-board');
    if (board.classList.contains('hidden')) return;
    const signature = JSON.stringify(world.champions.map(c =>
      [c.id, c.championId, c.level, c.kills, c.deaths, c.assists, c.cs, c.inventory, c.alive]));
    if (signature === this.scoreSignature) return;
    this.scoreSignature = signature;
    const championRow = c => {
      const slots = Array.from({length: INVENTORY_LIMIT}, (_, index) => {
        const id = equipment.findIndex(item => item.key === c.inventory[index]);
        return id < 0 ? '<span class="board-empty"></span>' :
          `<span class="board-item" tabindex="0" aria-label="${escapeHtml(equipment[id].name)}">${equipmentArt(id)}<span role="tooltip" class="hud-item-tip">${itemTooltip(equipment[id])}</span></span>`;
      }).join('');
      return `<tr class="${c.team}"><th scope="row"><div class="board-champion"><img alt="" src="${escapeHtml(getChampionAsset(c.championId).portrait)}">
        <div>${escapeHtml(c.name)}<small>Lv. ${c.level} · ${escapeHtml(c.def.title)}</small></div></div></th>
        <td>${c.kills}/${c.deaths}/${c.assists ?? 0}</td><td>${c.cs}</td><td><div class="board-items">${slots}</div></td></tr>`;
    };
    for (const roster of board.querySelectorAll('[data-roster]')) {
      roster.innerHTML = world.champions.filter(c => c.team === roster.dataset.roster).map(championRow).join('');
    }
  }

  show() {
    this.root.classList.remove('hidden');
  }

  hide() {
    this.toggleScoreboard(false);
    this.root.classList.add('hidden');
  }

  buildAbilityButtons(world) {
    const player = world.player;
    this.lastBoundChampId = player.championId;
    this.root.querySelector('#hud-champ-name').textContent = player.name;
    const row = this.root.querySelector('#hud-abilities-row');
    row.innerHTML = ['P', 'Q', 'W', 'E', 'R']
      .map((slot) => {
        const ab = player.def.abilities[slot];
        const maxRank = slot === 'P' ? 0 : ab.maxRank;
        const pips =
          maxRank > 0
            ? `<div class="ab-pips">${Array.from({ length: maxRank }, (_, i) => `<span class="ab-pip" data-pip="${slot}-${i}"></span>`).join('')}</div>`
            : `<div class="ab-passive-tag">PASSIVE</div>`;

        return `
          <div class="ab-slot-wrap ${slot === 'P' ? 'is-passive' : ''}" data-slot-wrap="${slot}">
            ${slot !== 'P' ? `<button class="ab-level-btn hidden" data-rankup="${slot}" title="Rank up ${slot} (Ctrl+${slot})">+</button>` : ''}
            <button class="ab-btn" data-cast="${slot}">
              <img src="${getAbilityIcon(player.championId, slot)}" alt="${ab.name}" />
              <span class="ab-key">${slot}</span>
              <span class="ab-cost hidden" data-cost="${slot}"></span>
              <span class="ab-cd hidden" data-cd="${slot}"></span>
            </button>
            ${pips}
          </div>
        `;
      })
      .join('');

    row.querySelectorAll('[data-rankup]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        rankUpAbility(world.player, btn.dataset.rankup);
      });
    });

    row.querySelectorAll('[data-cast]').forEach((btn) => {
      const slot = btn.dataset.cast;
      btn.addEventListener('mouseenter', () => {
        this.uiState.hoveredAbilitySlot = slot;
        this.renderTooltip(world, slot);
      });
      btn.addEventListener('mouseleave', () => {
        if (this.uiState.hoveredAbilitySlot === slot) {
          this.uiState.hoveredAbilitySlot = null;
          this.root.querySelector('#hud-tooltip').classList.add('hidden');
        }
      });

      if (slot === 'P') return;
      btn.addEventListener('click', () => {
        const ab = world.player.def.abilities[slot];
        if (ab.targetType === TARGET_TYPES.SELF) {
          this.uiState.pendingCastSlot = null;
          this.onCastSelf(slot);
        } else {
          this.uiState.pendingCastSlot = this.uiState.pendingCastSlot === slot ? null : slot;
        }
      });
    });
  }

  onCastSelf(slot) {
    if (this.uiState.onSelfCast) {
      this.uiState.onSelfCast(slot);
    }
  }

  renderTooltip(world, slot) {
    const tip = this.root.querySelector('#hud-tooltip');
    const player = world.player;
    const ab = player.def.abilities[slot];
    if (!ab) return;

    const rank = player.ranks[slot] || 0;

    let extra = '';
    if (slot !== 'P') {
      const displayRank = Math.max(1, rank);
      extra += `<div class="tip-meta">${rank === 0 ? 'Rank 1 preview · ' : ''}Cooldown: ${ab.cooldown[displayRank - 1]}s${player.def.resourceType==='None'?'':' • Cost: '+ab.cost[displayRank - 1]+' Mana'}</div>`;
    }

    tip.innerHTML = `
      <div class="tip-title">${slot} — ${ab.name} ${slot !== 'P' ? `(Rank ${rank}/${ab.maxRank})` : ''}</div>
      ${extra}
      <div class="tip-desc">${describeAbility(player, slot)}</div>
      <div class="tip-meta">Damage shown before armor and magic resistance.</div>
    `;
    tip.classList.remove('hidden');
  }

  update(world) {
    const player = world.player;
    if (!player) return;
    this.announcer.update(world);

    if (this.lastBoundChampId !== player.championId) {
      this.buildAbilityButtons(world);
    }

    const stats = computeUnitStats(player);

    for (const button of this.root.querySelectorAll('[data-item-slot]')) {
      const key = player.inventory[Number(button.dataset.itemSlot)] ?? '';
      if (button.dataset.item !== key) {
        const id = equipment.findIndex(item => item.key === key);
        button.dataset.item = key;
        button.querySelector('.slot-art').innerHTML = id >= 0 ? equipmentArt(id) : '';
        const item = equipment[id];
        const tip = button.nextElementSibling;
        button.setAttribute('aria-label', 'Slot '+(Number(button.dataset.itemSlot)+1)+' · '+(item?.name ?? 'Empty slot'));
        if (item) {
          tip.innerHTML = itemTooltip(item);
          button.setAttribute('aria-describedby',tip.id);
        } else {
          tip.replaceChildren();
          button.removeAttribute('aria-describedby');
        }
      }
      button.draggable = Boolean(key);
      const quantity = slotQuantity(player, Number(button.dataset.itemSlot));
      const countText = key === 'potion' ? String(quantity) : '';
      const count = button.querySelector('.slot-count');
      if (count.textContent !== countText) count.textContent = countText;
      button.setAttribute('aria-disabled', key !== 'potion' || !player.alive || player.potionUntil > world.elapsedTime);
    }
    const recall = this.root.querySelector('#hud-recall');
    recall.disabled = !player.alive || player.recallEnd != null;
    recall.textContent = player.recallEnd == null ? 'Recall · B' : Math.max(0, player.recallEnd - world.elapsedTime).toFixed(1)+' s';
    this.root.querySelector('#hud-gold').textContent = Math.floor(player.gold)+' G';
    this.root.querySelector('#stat-arp').textContent = formatPenetration(stats.armorPen, stats.armorPenPct);
    this.root.querySelector('#stat-mrp').textContent = formatPenetration(stats.magicPen, stats.magicPenPct);
    this.root.querySelector('#stat-crit').textContent = stats.critChance+'%';
    // Top bar
    this.root.querySelector('#hud-blue-kills').textContent = world.champions.filter(c => c.team === 'blue').reduce((sum,c) => sum+c.kills,0);
    this.root.querySelector('#hud-red-kills').textContent = world.champions.filter(c => c.team === 'red').reduce((sum,c) => sum+c.kills,0);
    this.root.querySelector('#hud-kda').textContent = `${player.kills}/${player.deaths}/${player.assists ?? 0}`;
    this.updateScoreboard(world);
    this.root.querySelector('#hud-cs').textContent = `${player.cs}`;
    const countdown = this.root.querySelector('#hud-wave-countdown');
    const remaining = Math.ceil(world.nextWaveTime - world.elapsedTime - 1e-9);
    countdown.hidden = world.waveCount > 0 || remaining > 30 || remaining <= 0;
    if (!countdown.hidden) countdown.textContent = 'Minions in ' + remaining + 's';
    const mins = Math.floor(world.elapsedTime / 60);
    const secs = Math.floor(world.elapsedTime % 60);
    this.root.querySelector('#hud-timer').textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    this.root.querySelector('#btn-cam-lock').textContent = this.camera.locked
      ? 'Cam: Locked (Y)'
      : 'Cam: Free (Y)';

    // Portrait & stats
    const portraitImage = this.root.querySelector('#hud-portrait');
    const portraitSource = getChampionAsset(player.championId).portrait;
    if (portraitImage.src !== portraitSource) portraitImage.src = portraitSource;
    portraitImage.alt = player.name;
    portraitImage.title = `${player.name} · Attack range ${formatDistance(stats.attackRange)} · Movement speed ${Math.round(stats.moveSpeed)}`;
    this.root.querySelector('#hud-level').textContent = `${player.level}`;
    const xpPct = Number.isFinite(player.xpToNext)
      ? Math.min(100, (player.xp / player.xpToNext) * 100)
      : 100;
    this.root.querySelector('#hud-xp-fill').style.width = `${xpPct}%`;

    this.root.querySelector('#stat-ad').textContent = Math.round(stats.attackDamage);
    this.root.querySelector('#stat-ap').textContent = Math.round(stats.abilityPower);
    this.root.querySelector('#stat-arm').textContent = Math.round(stats.armor);
    this.root.querySelector('#stat-mr').textContent = Math.round(stats.magicResist);
    this.root.querySelector('#stat-as').textContent = stats.attackSpeed.toFixed(2);
    this.root.querySelector('#stat-ms').textContent = Math.round(stats.moveSpeed);

    // Health & Mana
    const hpPct = Math.max(0, Math.min(100, (player.hp / stats.maxHp) * 100));
    const manaPct = stats.maxMana?Math.max(0, Math.min(100, (player.mana / stats.maxMana) * 100)):0;
    this.root.querySelector('.mana-bar').style.display=player.def.resourceType==='None'?'none':'';
    this.root.querySelector('#hud-hp-fill').style.width = `${hpPct}%`;
    this.root.querySelector('#hud-hp-text').textContent = `${Math.ceil(player.hp)} / ${stats.maxHp}`;
    this.root.querySelector('#hud-mana-fill').style.width = `${manaPct}%`;
    this.root.querySelector('#hud-mana-text').textContent = `${Math.floor(player.mana)} / ${stats.maxMana}`;

    // Skill points banner
    const spEl = this.root.querySelector('#hud-skill-points');
    if (player.skillPoints > 0) {
      spEl.textContent = `LEVEL UP! +${player.skillPoints} Skill Point`;
      spEl.classList.remove('hidden');
    } else {
      spEl.classList.add('hidden');
    }

    if(player.championId==='lesley'){
      const remaining=Math.max(0,(player.bolsterReadyAt ?? 0)-world.elapsedTime);
      const tag=this.root.querySelector('.ab-passive-tag');
      tag.textContent=remaining===0?'LOADED':Math.ceil(remaining)+'s';
      tag.classList.toggle('round-loaded',remaining===0);
    }

    // Ability slots
    for (const slot of ['Q', 'W', 'E', 'R']) {
      const rank = player.ranks[slot];
      const dashAgain = slot==='R' && world.elapsedTime < player.dashUntil;
      const ceaseFire = slot==='E' && player.barrage;
      const cd = dashAgain ? Math.max(0,player.dashAfter-world.elapsedTime) :
        ceaseFire ? Math.max(0,player.barrage.start+1.5-world.elapsedTime) :
        slot === 'E' && player.phantom ? 0 : player.cooldowns[slot];
      const cost = dashAgain || ceaseFire ? 0 : getAbilityCost(player, slot);

      const rankUpBtn = this.root.querySelector(`[data-rankup="${slot}"]`);
      if (rankUpBtn) {
        rankUpBtn.classList.toggle('hidden', !canRankUpAbility(player, slot));
      }

      const castBtn = this.root.querySelector(`[data-cast="${slot}"]`);
      const cdEl = this.root.querySelector(`[data-cd="${slot}"]`);
      const costEl = this.root.querySelector(`[data-cost="${slot}"]`);

      castBtn.classList.toggle('tempo-recast-ready',Boolean(dashAgain && cd<=0));
      castBtn.classList.toggle('tempo-active',slot==='R' && player.championId==='lesley' && player.effects.some(e=>e.type==='tempoSpeed'));
      castBtn.classList.toggle('is-unlearned', rank === 0);
      castBtn.classList.toggle('is-oom', rank > 0 && player.mana < cost);
      castBtn.classList.toggle('is-aiming', this.uiState.pendingCastSlot === slot);

      if (rank > 0) {
        costEl.textContent = dashAgain ? (cd>0?'WAIT':'RECAST') : ceaseFire ? 'STOP' : slot === 'E' && player.phantom ? 'SWAP' : `${cost}`;
        const toggle=player.championId==='azzann' && slot==='W';
        if(toggle)costEl.textContent=player.auraNext?'ON':'OFF';
        costEl.classList.toggle('hidden',player.def.resourceType==='None' && !toggle);
      } else {
        costEl.classList.add('hidden');
      }

      if (cd > 0.05) {
        cdEl.textContent = cd >= 10 ? `${Math.ceil(cd)}` : cd.toFixed(1);
        cdEl.classList.remove('hidden');
      } else {
        cdEl.classList.add('hidden');
      }

      const maxRank = player.def.abilities[slot].maxRank;
      for (let i = 0; i < maxRank; i += 1) {
        const pip = this.root.querySelector(`[data-pip="${slot}-${i}"]`);
        if (pip) pip.classList.toggle('is-filled', i < rank);
      }
    }

    // Respawn banner
    const respawnEl = this.root.querySelector('#hud-respawn');
    this.root.closest('#game-screen')?.classList.toggle('is-dead', !player.alive);
    if (!player.alive) {
      if (player.deathRecap !== this.lastRecap) {
        this.lastRecap = player.deathRecap;
        this.root.querySelector('#recap-rows').innerHTML = recapRows(world,player);
      }
      this.root.querySelector('#respawn-clock').textContent = `YOU ARE DEAD • Respawning in ${Math.ceil(player.respawnTimer)}s`;
      respawnEl.classList.remove('hidden');
    } else {
      respawnEl.classList.add('hidden');
    }

    // Event Feed
    const feedEl = this.root.querySelector('#hud-feed');
    feedEl.innerHTML = world.feed
      .slice(0, 4)
      .map((f) => `<div class="feed-item tone-${['normal', 'highlight'].includes(f.tone) ? f.tone : 'normal'}">${escapeHtml(f.text)}</div>`)
      .join('');
    if (this.uiState.hoveredAbilitySlot) this.renderTooltip(world, this.uiState.hoveredAbilitySlot);

  }
}

function formatPenetration(flat, ratio) {
  return `${flat} | ${Number((ratio * 100).toFixed(2))}%`;
}
