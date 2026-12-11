import { visibleTo } from '../engine/vision.js';
/**
 * Handles mouse and keyboard inputs:
 * - Right-click: move
 * - Left-click: select target & basic attack (or confirm clicked ability)
 * - Q/W/E/R: cast abilities (Ctrl+Q/W/E/R to level up)
 * - S: stop, Y: camera lock toggle, Space: hold to snap camera
 */

import { NEXUS_ANCHOR_Y, NEXUS_DRAW_SIZE, getChampionDrawHeight, TURRET_DRAW_HEIGHT, MINION_DRAW_HEIGHT } from '../../assets/sprites/unit-sizes.js';
import { TARGET_TYPES } from '../data/constants.js';
import { dist } from '../engine/math.js';
import { isUntargetable } from '../engine/status-effects.js';
import { canCastAbility, castAbility, rankUpAbility } from '../engine/ability-system.js';
import { canTargetUnit } from '../engine/combat.js';
import { GROUND_Y_SCALE } from '../render/projection.js';
import { WORLD_SIZE } from '../data/map-config.js';

function createGameCursor(color) {
  const canvas = document.createElement('canvas');
  canvas.width = 36;
  canvas.height = 42;
  const ctx = canvas.getContext('2d');
  ctx.shadowColor = '#000';
  ctx.shadowBlur = 4;
  ctx.fillStyle = color;
  ctx.strokeStyle = '#08111e';
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(4, 3);
  ctx.lineTo(7, 31);
  ctx.lineTo(13, 24);
  ctx.lineTo(20, 38);
  ctx.lineTo(26, 35);
  ctx.lineTo(19, 22);
  ctx.lineTo(31, 21);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#fff8e9';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  return `url("${canvas.toDataURL()}") 4 3`;
}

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

    this.mouseInside = false;
    this.drag = null;
    for (const [name, color] of Object.entries({ ground: '#eacb80', attack: '#ff6e67', cast: '#7cddff' })) {
      this.canvas.style.setProperty(`--cursor-${name}`, createGameCursor(color));
    }
    this.bindEvents();
  }

  bindEvents() {
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.minimapCanvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouseScreen.x = e.clientX - rect.left;
      this.mouseScreen.y = e.clientY - rect.top;
      this.mouseInside = true;
      this.uiState.mouseWorld = this.camera.screenToWorld(this.mouseScreen.x, this.mouseScreen.y);
    });

    this.canvas.addEventListener('mouseleave', () => {
      this.mouseInside = false;
      this.canvas.classList.remove('cursor-attack', 'cursor-cast');
    });

    this.canvas.addEventListener('mousedown', (e) => {
      const world = this.getWorld();
      if (!world) return;

      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const wp = this.camera.screenToWorld(sx, sy);

      if (e.button === 1) {
        e.preventDefault();
        if (!this.camera.locked) {
          this.drag = { x: e.clientX, y: e.clientY, button: 1, active: true };
          this.canvas.classList.add('cursor-pan');
        }
        return;
      }

      if (e.button === 2) {
        // Right-click switches to a valid enemy or issues a ground move.
        this.uiState.pendingCastSlot = null;
        const target = this.pickUnitAt(world, wp.x, wp.y, { enemiesOnly: true });
        if (target && canTargetUnit(world, world.player, target)) {
          world.issuePlayerSelectAndAttack(target);
        } else {
          world.issuePlayerMove(wp.x, wp.y);
        }
        this.onHudDirty();
        return;
      }

      if (e.button === 0) {
        if (!this.camera.locked) {
          e.preventDefault();
          this.drag = { x: e.clientX, y: e.clientY, button: 0, active: false };
        } else {
          this.handleLeftClick(world, wp);
        }
      }
    });

    // Minimap interactions
    this.minimapCanvas.addEventListener('mousedown', (e) => {
      const world = this.getWorld();
      if (!world) return;
      const rect = this.minimapCanvas.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      const wx = nx * WORLD_SIZE;
      const wy = ny * WORLD_SIZE;

      if (e.button === 2) {
        world.issuePlayerMove(wx, wy);
      } else if (e.button === 0 && !this.camera.locked) {
        this.camera.x = wx;
        this.camera.y = wy;
        this.camera.clampPosition();
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.drag) return;
      if (this.camera.locked || !this.getWorld()) {
        this.resetPointer();
        return;
      }
      const dx = e.clientX - this.drag.x;
      const dy = e.clientY - this.drag.y;
      if (!this.drag.active && Math.hypot(dx, dy) < 5) return;
      this.drag.active = true;
      this.canvas.classList.add('cursor-pan');
      this.camera.x -= dx / this.camera.zoom;
      this.camera.y -= dy / (GROUND_Y_SCALE * this.camera.zoom);
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
      this.camera.clampPosition();
    });
    window.addEventListener('mouseup', (e) => {
      if (!this.drag || e.button !== this.drag.button) return;
      const click = this.drag.button === 0 && !this.drag.active;
      this.drag = null;
      const world = this.getWorld();
      if (click && world && !this.camera.locked) {
        const rect = this.canvas.getBoundingClientRect();
        this.handleLeftClick(world, this.camera.screenToWorld(e.clientX - rect.left, e.clientY - rect.top));
      }
      this.canvas.classList.remove('cursor-pan');
    });
    window.addEventListener('blur', () => {
      this.resetPointer();
      this.panKeys = { up: false, down: false, left: false, right: false };
      this.spaceHeld = false;
    });

    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => this.onKeyUp(e));
  }

  handleLeftClick(world, point) {
    if (this.uiState.pendingCastSlot) {
      const slot = this.uiState.pendingCastSlot;
      this.uiState.pendingCastSlot = null;
      this.executeCastAtWorldPoint(world, slot, point);
      return;
    }
    world.issuePlayerSelectAndAttack(this.pickUnitAt(world, point.x, point.y));
    this.onHudDirty();
  }

  resetPointer() {
    this.mouseInside = false;
    this.drag = null;
    this.canvas.classList.remove('cursor-attack', 'cursor-cast', 'cursor-pan');
  }

  getPanInput() {
    const { x, y } = this.mouseScreen;
    const edge = 28;
    const enabled = this.mouseInside && !this.drag && !this.camera.locked;
    return {
      left: this.panKeys.left || (enabled && x < edge),
      right: this.panKeys.right || (enabled && x > this.canvas.clientWidth - edge),
      up: this.panKeys.up || (enabled && y < edge),
      down: this.panKeys.down || (enabled && y > this.canvas.clientHeight - edge),
    };
  }

  updatePointer() {
    if (!this.mouseInside) return;
    this.uiState.mouseWorld = this.camera.screenToWorld(this.mouseScreen.x, this.mouseScreen.y);
    const world = this.getWorld();
    if (!world) return;
    const point = this.uiState.mouseWorld;
    if(world.player.possession)world.player.possession.exit={x:point.x,y:point.y};
    const enemy = this.pickUnitAt(world, point.x, point.y, { enemiesOnly: true });
    this.canvas.classList.toggle('cursor-attack', Boolean(enemy && canTargetUnit(world, world.player, enemy)));
    this.canvas.classList.toggle('cursor-cast', Boolean(this.uiState.pendingCastSlot));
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
    if (ab.targetType===TARGET_TYPES.UNIT_ALLY_CHAMPION) {
      const ally=this.pickUnitAt(world,wp.x,wp.y,{alliesOnly:true,championsOnly:true});
      payload={targetId:ally?.id};
    }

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

  pickUnitAt(world, wx, wy, { enemiesOnly = false, alliesOnly = false, championsOnly = false } = {}) {
    const candidates = world.getAllUnits().filter((u) => {
      if (!visibleTo(world,world.player.team,u) || u.id===world.player.possession?.hostId || !u.alive || isUntargetable(u)) return false;
      if (alliesOnly && u.team !== world.player.team) return false;
      if (enemiesOnly && u.team === world.player.team) return false;
      if (championsOnly && u.kind !== 'champion') return false;
      const pickPad = u.kind === 'structure' ? 12 : 16;
      const spriteHeight = (u.kind === 'structure' ? (u.structureKind === 'nexus' ? NEXUS_DRAW_SIZE : TURRET_DRAW_HEIGHT)
        : u.kind === 'minion' ? MINION_DRAW_HEIGHT * 0.9 : u.kind === 'champion' ? getChampionDrawHeight(u.championId) : u.kind==='voidStone'?44:0) / GROUND_Y_SCALE;
      if (spriteHeight > 0) {
        const halfWidth = u.kind === 'structure' ? u.radius + 12 : u.radius + 4;
        const centerY = u.structureKind === 'nexus'
          ? u.y - spriteHeight * (NEXUS_ANCHOR_Y - 0.5)
          : u.y - spriteHeight / 2;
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
