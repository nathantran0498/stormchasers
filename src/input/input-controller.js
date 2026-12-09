/**
 * Handles mouse and keyboard inputs:
 * - Right-click: move
 * - Left-click: select target & basic attack (or confirm clicked ability)
 * - Q/W/E/R: cast abilities (Ctrl+Q/W/E/R to level up)
 * - S: stop, Y: camera lock toggle, Space: hold to snap camera
 */

import { TARGET_TYPES } from '../data/constants.js';
import { dist } from '../engine/math.js';
import { isUntargetable } from '../engine/status-effects.js';
import { canCastAbility, castAbility, rankUpAbility } from '../engine/ability-system.js';
import { GROUND_Y_SCALE } from '../render/projection.js';

export class InputController {
  constructor({ canvas, minimapCanvas, camera, getWorld, uiState, onHudDirty }) {
    this.canvas = canvas;
    this.minimapCanvas = minimapCanvas;
    this.camera = camera;
    this.getWorld = getWorld;
    this.uiState = uiState;
    this.onHudDirty = onHudDirty;

    this.panKeys = { up: false, down: false, left: false, right: false };
    this.spaceHeld = false;
    this.mouseScreen = { x: 0, y: 0 };

    this.bindEvents();
  }

  bindEvents() {
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.minimapCanvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouseScreen.x = e.clientX - rect.left;
      this.mouseScreen.y = e.clientY - rect.top;
      this.uiState.mouseWorld = this.camera.screenToWorld(this.mouseScreen.x, this.mouseScreen.y);
    });

    this.canvas.addEventListener('mousedown', (e) => {
      const world = this.getWorld();
      if (!world) return;

      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const wp = this.camera.screenToWorld(sx, sy);

      if (e.button === 2) {
        // Right-click: cancel pending cast and move
        this.uiState.pendingCastSlot = null;
        world.issuePlayerMove(wp.x, wp.y);
        return;
      }

      if (e.button === 0) {
        // Left-click: execute pending cast OR select & attack target
        if (this.uiState.pendingCastSlot) {
          const slot = this.uiState.pendingCastSlot;
          this.uiState.pendingCastSlot = null;
          this.executeCastAtWorldPoint(world, slot, wp);
          return;
        }

        const unit = this.pickUnitAt(world, wp.x, wp.y);
        world.issuePlayerSelectAndAttack(unit);
        this.onHudDirty();
      }
    });

    // Minimap interactions
    this.minimapCanvas.addEventListener('mousedown', (e) => {
      const world = this.getWorld();
      if (!world) return;
      const rect = this.minimapCanvas.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      const wx = nx * 2800;
      const wy = ny * 2800;

      if (e.button === 2) {
        world.issuePlayerMove(wx, wy);
      } else if (e.button === 0 && !this.camera.locked) {
        this.camera.x = wx;
        this.camera.y = wy;
        this.camera.clampPosition();
      }
    });

    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => this.onKeyUp(e));
  }

  onKeyDown(e) {
    const world = this.getWorld();
    if (!world || world.phase !== 'playing') return;

    const key = e.key.toUpperCase();

    if (key === ' ') {
      this.spaceHeld = true;
      return;
    }
    if (key === 'Y') {
      this.camera.locked = !this.camera.locked;
      this.onHudDirty();
      return;
    }
    if (key === 'S') {
      world.stopPlayerActions();
      return;
    }
    if (e.key === 'ArrowUp') this.panKeys.up = true;
    if (e.key === 'ArrowDown') this.panKeys.down = true;
    if (e.key === 'ArrowLeft') this.panKeys.left = true;
    if (e.key === 'ArrowRight') this.panKeys.right = true;

    if (['Q', 'W', 'E', 'R'].includes(key)) {
      e.preventDefault();
      if (e.ctrlKey) {
        rankUpAbility(world.player, key);
        this.onHudDirty();
        return;
      }
      const wp =
        this.uiState.mouseWorld ||
        this.camera.screenToWorld(this.mouseScreen.x, this.mouseScreen.y);
      this.uiState.pendingCastSlot = null;
      this.executeCastAtWorldPoint(world, key, wp);
    }
  }

  onKeyUp(e) {
    if (e.key === ' ') this.spaceHeld = false;
    if (e.key === 'ArrowUp') this.panKeys.up = false;
    if (e.key === 'ArrowDown') this.panKeys.down = false;
    if (e.key === 'ArrowLeft') this.panKeys.left = false;
    if (e.key === 'ArrowRight') this.panKeys.right = false;
  }

  executeCastAtWorldPoint(world, slot, wp) {
    const player = world.player;
    const ab = player.def.abilities[slot];
    if (!ab) return;

    let payload = { x: wp.x, y: wp.y };

    if (
      ab.targetType === TARGET_TYPES.UNIT_ENEMY ||
      ab.targetType === TARGET_TYPES.UNIT_ENEMY_CHAMPION
    ) {
      let picked = this.pickUnitAt(world, wp.x, wp.y, {
        enemiesOnly: true,
        championsOnly: ab.targetType === TARGET_TYPES.UNIT_ENEMY_CHAMPION,
      });

      // Fallback to selected target if valid
      if (!picked && world.selectedTargetId) {
        const sel = world.findUnitById(world.selectedTargetId);
        if (sel && sel.alive && sel.team !== player.team) {
          if (ab.targetType !== TARGET_TYPES.UNIT_ENEMY_CHAMPION || sel.kind === 'champion') {
            picked = sel;
          }
        }
      }

      // Convenience fallback: nearest enemy champion if within range for R
      if (!picked && ab.targetType === TARGET_TYPES.UNIT_ENEMY_CHAMPION) {
        const enemyChamp = world.champions.find(
          (c) => c.alive && c.team !== player.team && !isUntargetable(c)
        );
        if (enemyChamp && dist(player, enemyChamp) <= ab.range + 40) {
          picked = enemyChamp;
        }
      }

      payload = { targetId: picked ? picked.id : null };
    }

    const res = castAbility(world, player, slot, payload);
    if (!res.ok && res.reason === 'out_of_range') {
      world.pushVfx({
        type: 'floatingText',
        x: player.x,
        y: player.y - 36,
        text: 'OUT OF RANGE',
        color: '#ffb07a',
        duration: 0.7,
      });
    } else if (!res.ok && res.reason === 'mana') {
      world.pushVfx({
        type: 'floatingText',
        x: player.x,
        y: player.y - 36,
        text: 'NOT ENOUGH MANA',
        color: '#7abaff',
        duration: 0.7,
      });
    }
    this.onHudDirty();
  }

  pickUnitAt(world, wx, wy, { enemiesOnly = false, championsOnly = false } = {}) {
    const candidates = world.getAllUnits().filter((u) => {
      if (!u.alive || isUntargetable(u)) return false;
      if (enemiesOnly && u.team === world.player.team) return false;
      if (championsOnly && u.kind !== 'champion') return false;
      const pickPad = u.kind === 'structure' ? 12 : 16;
      const spriteHeight = (u.kind === 'structure' ? (u.structureKind === 'nexus' ? 160 : 188)
        : u.kind === 'minion' ? 55 : u.championId === 'annalita' ? 100 : 0) / GROUND_Y_SCALE;
      if (spriteHeight > 0) {
        const halfWidth = u.kind === 'structure' ? u.radius + 12 : u.radius + 4;
        const centerY = u.y - spriteHeight / 2;
        const insideSprite = ((wx - u.x) / halfWidth) ** 2 + ((wy - centerY) / (spriteHeight / 2)) ** 2 <= 1;
        if (insideSprite) return true;
      }
      return Math.hypot(u.x - wx, u.y - wy) <= u.radius + pickPad;
    });

    if (candidates.length === 0) return null;

    // Prioritize enemy champions > enemy minions > enemy structures > allies
    candidates.sort((a, b) => {
      const score = (u) => {
        const enemyBonus = u.team !== world.player.team ? 10 : 0;
        const kindBonus = u.kind === 'champion' ? 5 : u.kind === 'minion' ? 3 : 1;
        return enemyBonus + kindBonus;
      };
      return score(b) - score(a);
    });
    return candidates[0];
  }
}
