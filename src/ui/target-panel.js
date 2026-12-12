import { visibleTo } from '../engine/vision.js';
/**
 * Selected Target Inspection Frame (Top-Left HUD).
 */

import { formatPercent } from './ability-description.js';
import { TEAMS } from '../data/constants.js';
import { computeUnitStats } from '../engine/stats.js';
import { isStructureProtected } from '../engine/combat.js';

export class TargetPanelUI {
  constructor(rootEl) {
    this.root = rootEl;
  }

  update(world) {
    const unit = world.findUnitById(world.selectedTargetId);
    if (!unit || !unit.alive || !visibleTo(world,world.player.team,unit)) {
      this.root.classList.add('hidden');
      return;
    }

    this.root.classList.remove('hidden');
    const stats = computeUnitStats(unit);
    const hpPct = Math.max(0, Math.min(100, (unit.hp / stats.maxHp) * 100));
    const teamLabel = unit.team === TEAMS.BLUE ? 'BLUE' : 'RED';

    const badges = [];
    if (unit.kind === 'structure' && isStructureProtected(world, unit)) {
      badges.push('<span class="tp-badge shield">Invulnerable</span>');
    }
    const frost = unit.effects?.find((e) => e.type === 'frostbite');
    if (frost) {
      badges.push(
        `<span class="tp-badge frost">${frost.isUnstable ? 'Unstable Frostbite' : 'Frostbite'} (${frost.remaining.toFixed(1)}s)</span>`
      );
    }
    const toxin = unit.effects?.find((e) => e.type === 'toxin');
    if (toxin) {
      badges.push(`<span class="tp-badge toxin">Toxin x${toxin.stacks}</span>`);
    }
    const shred = unit.effects?.find((e) => e.type === 'armorShred');
    if (shred) {
      badges.push(`<span class="tp-badge shred">${formatPercent(shred.pct)} Armor reduction</span>`);
    }

    const markup = `
      <div class="tp-head">
        <span class="tp-name">${unit.name}${unit.level ? ` (Lv.${unit.level})` : ''}</span>
        <span class="tp-team team-${unit.team}">${teamLabel}</span>
      </div>
      <div class="tp-hp-bar">
        <div class="tp-hp-fill team-${unit.team}" style="width:${hpPct}%"></div>
        <span class="tp-hp-text">${Math.ceil(unit.hp)} / ${stats.maxHp}</span>
      </div>
      <div class="tp-stats">
        <span>AD <b>${Math.round(stats.attackDamage)}</b></span>
        <span>AP <b>${Math.round(stats.abilityPower)}</b></span>
        <span>ARM <b>${Math.round(stats.armor)}</b></span>
        <span>MR <b>${Math.round(stats.magicResist)}</b></span>
      </div>
      ${badges.length > 0 ? `<div class="tp-badges">${badges.join('')}</div>` : ''}
    `;
    if (markup !== this.lastMarkup) {
      this.root.innerHTML = markup;
      this.lastMarkup = markup;
    }
  }
}
