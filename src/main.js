/**
 * Application entry point: coordinates Champion Select, match lifecycle,
 * simulation loop, Canvas rendering, and HUD updates.
 */

import { GameWorld } from './engine/game-world.js';
import { castAbility } from './engine/ability-system.js';
import { Camera } from './render/camera.js';
import { WorldRenderer } from './render/world-renderer.js';
import { prepareMinionFrames } from './render/minion-sprite.js';
import { MinimapRenderer } from './render/minimap-renderer.js';
import { InputController } from './input/input-controller.js';
import { ChampSelectUI } from './ui/champ-select.js';
import { usePotion } from './engine/combat.js';
import { canOpenShop } from './engine/equipment.js';
import { EquipmentShop } from './ui/equipment-shop.js';
import { HudUI } from './ui/hud.js';
import { TargetPanelUI } from './ui/target-panel.js';
import { EndScreenUI } from './ui/end-screen.js';
import { visualAssetsReady, ANNALITA_PORTRAIT, createChampionPortrait, ANNALITA_SHEET, SLAYTHER_SHEET, REEVA_SHEET, VFX_SHEET, CHEMICAL_POOL_SHEET, UNIT_SHEET } from '../assets/sprites/visual-assets.js';
import { prepareChampionFrames } from './render/champion-frames.js';
import { prepareEffectFrames } from './render/fx-textures.js';
import { prepareTurretSprite, prepareTurretDestruction } from './render/structure-sprite.js';
import { CHAMPION_ASSETS } from '../assets/sprites/champions.js';
import { createSave, restoreWorld, readLocalSave, writeLocalSave } from './persistence/save-game.js';

const gameScreen = document.getElementById('game-screen');
const champSelectRoot = document.getElementById('champ-select-screen');
const hudRoot = document.getElementById('hud-root');
const targetPanelRoot = document.getElementById('target-panel');
const endScreenRoot = document.getElementById('end-screen');
const worldCanvas = document.getElementById('world-canvas');
const minimapCanvas = document.getElementById('minimap-canvas');

const camera = new Camera();
const worldRenderer = new WorldRenderer(worldCanvas);
const minimapRenderer = new MinimapRenderer(minimapCanvas);

let world = null;
let latestSave = null;
try { latestSave = readLocalSave(window.localStorage); } catch { /* Session can still run without browser storage. */ }
let nextAutosaveTime = 20;
let endSaved = false;
let toastTimer;

const uiState = {
  pendingCastSlot: null,
  hoveredAbilitySlot: null,
  mouseWorld: null,
  onSelfCast: (slot) => {
    if (world && world.player) {
      castAbility(world, world.player, slot, {});
    }
  },
};

const targetPanel = new TargetPanelUI(targetPanelRoot);

const hud = new HudUI(hudRoot, {
  camera,
  uiState,
  onSelectChampScreen: returnToHome,
  onSaveGame: () => saveCurrentMatch({ download: true }),
});

const endScreen = new EndScreenUI(endScreenRoot, {
  onPlayAgain: () => { returnToHome(); champSelect.showPick(); },
  onChampSelect: returnToHome,
});

const champSelect = new ChampSelectUI(champSelectRoot, {
  onStartMatch: startMatch,
  getSave: () => latestSave,
  onLogin: profile => persistSave(latestSave ? { ...latestSave, profile } : createSave(profile)),
  onImportSave: save => persistSave(save),
  onResume: save => {
    try { activateWorld(restoreWorld(save.match)); }
    catch { showToast('Unable to resume this match. Please import a valid save.'); }
  },
  onExportSave: () => { if (latestSave) downloadSave(latestSave); },
});

const input = new InputController({
  canvas: worldCanvas,
  minimapCanvas,
  camera,
  getWorld: () => world,
  uiState,
  onHudDirty: () => {
    if (world) hud.update(world);
  },
});

const shop = new EquipmentShop(document.getElementById('equipment-shop'));
window.addEventListener('keydown', event => {
  if (event.ctrlKey || event.altKey || event.metaKey || event.key.toLowerCase() !== 'p' || !world) return;
  event.preventDefault();
  if (event.repeat) return;
  if (!canOpenShop(world)) {
    if (world.phase === 'playing') showToast('Visit your fountain to open the equipment shop.');
    return;
  }
  input.resetPointer();
  uiState.pendingCastSlot = null;
  hud.toggleScoreboard(false);
  shop.open(world);
});
shop.dialog.addEventListener('keydown', event => {
  if (!shop.dialog.open) return;
  event.stopPropagation();
  if ((event.key === 'Escape' || event.key.toLowerCase() === 'p') && !event.repeat) {
    event.preventDefault();
    shop.dialog.close();
  }
});

window.addEventListener('keydown', event => {
  if (event.key !== 'Tab' || event.ctrlKey || event.metaKey || event.altKey ||
      !world || world.phase !== 'playing' || shop.dialog.open) return;
  event.preventDefault();
  hud.toggleScoreboard(true);
});
window.addEventListener('keyup', event => {
  if (event.key === 'Tab') hud.toggleScoreboard(false);
});
window.addEventListener('blur', () => hud.toggleScoreboard(false));
shop.dialog.addEventListener('close', () => hud.toggleScoreboard(false));

function recallPlayer() {
  if (world?.startRecall()) uiState.pendingCastSlot = null;
}
hudRoot.querySelector('.hud-slots').addEventListener('click', event => {
  const button = event.target.closest('[data-item-slot]');
  if (button) usePotion(world, Number(button.dataset.itemSlot));
});
hudRoot.querySelector('#hud-recall').addEventListener('click', recallPlayer);
window.addEventListener('keydown', event => {
  if (!world || shop.dialog.open || event.repeat || event.ctrlKey || event.metaKey || event.altKey ||
      event.target.closest?.('input, textarea, [contenteditable="true"]')) return;
  if (event.key.toLowerCase() === 'b') recallPlayer();
  else if (/^[1-6]$/.test(event.key)) usePotion(world, Number(event.key) - 1);
});

function resizeCanvas() {
  worldCanvas.width = window.innerWidth;
  worldCanvas.height = window.innerHeight;
  camera.resize(worldCanvas.width, worldCanvas.height);
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function showToast(message) {
  let toast = document.getElementById('save-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'save-toast'; toast.className = 'sc-toast';
    toast.setAttribute('role', 'status'); toast.setAttribute('aria-live', 'polite');
    document.body.append(toast);
  }
  toast.textContent = message;
  toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add('hidden'), 4500);
}

function persistSave(save, quiet = false) {
  latestSave = save;
  try { writeLocalSave(window.localStorage, save); return true; }
  catch {
    if (!quiet) showToast('Browser storage is unavailable. Download a save file to keep your progress.');
    return false;
  }
}

function downloadSave(save) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url; link.download = 'Stormchasers-save.json';
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function saveCurrentMatch({ download = false, quiet = false } = {}) {
  if (!world || !champSelect.profile) return;
  const save = createSave(champSelect.profile, world);
  const stored = persistSave(save, quiet || download);
  if (download) {
    downloadSave(save);
    showToast(stored ? 'Match saved. Save file downloaded.' : 'Save file downloaded. Browser storage is unavailable.');
  }
}

function startMatch(config) {
  activateWorld(new GameWorld(config));
  saveCurrentMatch({ quiet: true });
}

function activateWorld(nextWorld) {
  world = nextWorld;
  input.resetPointer();
  uiState.pendingCastSlot = null;
  uiState.hoveredAbilitySlot = null;
  camera.locked = true;
  camera.snapTo(world.player);
  nextAutosaveTime = world.elapsedTime + 20;
  endSaved = false;
  champSelect.hide();
  gameScreen.classList.remove('hidden');
  hud.lastBoundChampId = null;
  hud.show();
  endScreen.reset();
  hud.update(world);
  targetPanel.update(world);
}

function returnToHome() {
  saveCurrentMatch();
  if (shop.dialog.open) shop.dialog.close();
  world = null;
  input.resetPointer();
  endScreen.reset();
  hud.hide();
  gameScreen.classList.add('hidden');
  champSelect.showHome();
}

window.addEventListener('beforeunload', () => saveCurrentMatch({ quiet: true }));

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (world) {
    world.step(dt);
    if (shop.dialog.open && !canOpenShop(world)) shop.dialog.close();
    if (shop.dialog.open && shop.lastGold !== Math.floor(world.player.gold)) shop.updateGold();
    camera.update(dt, world.player, input.getPanInput(), input.spaceHeld);
    input.updatePointer();
    worldRenderer.render(world, camera, uiState);
    minimapRenderer.render(world, camera);
    hud.update(world);
    targetPanel.update(world);

    if (world.phase === 'playing' && world.elapsedTime >= nextAutosaveTime) {
      saveCurrentMatch({ quiet: true });
      nextAutosaveTime = world.elapsedTime + 20;
    }
    if (world.phase === 'ended') {
      if (!endSaved) { saveCurrentMatch({ quiet: true }); endSaved = true; }
      endScreen.show(world);
    }
  }

  requestAnimationFrame(frame);
}

champSelectRoot.innerHTML = '<div class="sc-boot"><img src="assets/art/stormchasers-emblem.png" alt="" /><h1>STORMCHASERS</h1><p>Preparing your journey…</p></div>';
champSelectRoot.setAttribute('role', 'status');
Promise.all([
  visualAssetsReady,
  document.fonts.load('400 14px "Be Vietnam Pro"', 'Stormchasers'),
  document.fonts.load('700 14px "Be Vietnam Pro"', 'Stormchasers'),
]).then(async () => {
  for (const [id, sheet] of Object.entries({ annalita: ANNALITA_SHEET, slayther: SLAYTHER_SHEET, reeva: REEVA_SHEET })) {
    prepareChampionFrames(sheet.image, id);
  }
  prepareTurretSprite(UNIT_SHEET.image, 'blue');
  prepareTurretSprite(UNIT_SHEET.image, 'red');
  for (const team of ['blue', 'red']) {
    prepareMinionFrames('melee', team); prepareMinionFrames('caster', team);
    prepareTurretDestruction(team);
  }
  prepareEffectFrames(VFX_SHEET.image, 6, 4);
  prepareEffectFrames(CHEMICAL_POOL_SHEET.image, 5, 2);
  CHAMPION_ASSETS.annalita.portrait = ANNALITA_PORTRAIT.image.src;
  [CHAMPION_ASSETS.slayther.portrait, CHAMPION_ASSETS.reeva.portrait] = await Promise.all([
    createChampionPortrait(0), createChampionPortrait(1),
  ]);
  champSelectRoot.removeAttribute('role');
  champSelect.showLogin(latestSave);
  lastTime = performance.now();
  requestAnimationFrame(frame);
}).catch((error) => {
  console.error(error);
  champSelectRoot.textContent = 'Game resources could not load. Refresh to try again.';
});
