/**
 * Application entry point: coordinates Champion Select, match lifecycle,
 * simulation loop, Canvas rendering, and HUD updates.
 */

import { GameWorld } from './engine/game-world.js';
import { castAbility } from './engine/ability-system.js';
import { FrameBudget } from './render/frame-budget.js';
import { Camera } from './render/camera.js';
import { WorldRenderer } from './render/world-renderer.js';
import { prepareMinionFrames } from './render/minion-sprite.js';
import { MinimapRenderer } from './render/minimap-renderer.js';
import { InputController } from './input/input-controller.js';
import { ChampSelectUI } from './ui/champ-select.js';
import { usePotion } from './engine/combat.js';
import { canOpenShop, swapInventorySlots } from './engine/equipment.js';
import { EquipmentShop } from './ui/equipment-shop.js';
import { HudUI } from './ui/hud.js';
import { TargetPanelUI } from './ui/target-panel.js';
import { EndScreenUI } from './ui/end-screen.js';
import { sharedAssetsReady, prepareMatchAssets, releaseMatchAssets, ANNALITA_PORTRAIT, createChampionPortrait, prepareSplashPortraits, VFX_SHEET, CHEMICAL_POOL_SHEET, UNIT_SHEET } from '../assets/sprites/visual-assets.js';
import { prepareEffectFrames } from './render/fx-textures.js';
import { prepareTurretSprite, prepareTurretDestruction } from './render/structure-sprite.js';
import { CHAMPION_ASSETS } from '../assets/sprites/champions.js';
import { writeLocalSave } from './persistence/save-game.js';

import { newSummoner, readSummoner, finishMatch } from './persistence/summoner.js';

const gameScreen = document.getElementById('game-screen');
const champSelectRoot = document.getElementById('champ-select-screen');
const hudRoot = document.getElementById('hud-root');
const targetPanelRoot = document.getElementById('target-panel');
const endScreenRoot = document.getElementById('end-screen');
const worldCanvas = document.getElementById('world-canvas');
const minimapCanvas = document.getElementById('minimap-canvas');

const camera = new Camera();
let worldRenderer = null;
const minimapRenderer = new MinimapRenderer(minimapCanvas);

let world = null;
let latestSave = null;
try { latestSave = readSummoner(window.localStorage); } catch { /* Session can still run without browser storage. */ }

let frameId = null;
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
  onSaveGame: () => downloadSave(latestSave),
});

const endScreen = new EndScreenUI(endScreenRoot, {
  onPlayAgain: () => { returnToHome(); champSelect.showPick(); },
  onChampSelect: returnToHome,
});

const champSelect = new ChampSelectUI(champSelectRoot, {
  onStartMatch: startMatch,
  prepareMatchAssets: ids => Promise.all([prepareMatchAssets(ids), warmup]),
  getSave: () => latestSave,
  onLogin: profile => persistSave(latestSave?.profile.name===profile.name ? { ...latestSave, profile } : newSummoner(profile)),
  onImportSave: save => persistSave(save),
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
const inventoryGrid = hudRoot.querySelector('.hud-slots');
let draggedSlot = null;
inventoryGrid.addEventListener('dragstart', event => {
  const button = event.target.closest('[data-item-slot]');
  if (!button?.draggable) return;
  draggedSlot = Number(button.dataset.itemSlot);
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', String(draggedSlot + 1));
});
inventoryGrid.addEventListener('dragover', event => {
  if (draggedSlot !== null && event.target.closest('[data-item-slot]')) event.preventDefault();
});
inventoryGrid.addEventListener('drop', event => {
  const button = event.target.closest('[data-item-slot]');
  if (draggedSlot === null || !button) return;
  event.preventDefault();
  swapInventorySlots(world?.player, draggedSlot, Number(button.dataset.itemSlot));
  draggedSlot = null;
});
inventoryGrid.addEventListener('dragend', () => { draggedSlot = null; });
inventoryGrid.addEventListener('click', event => {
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

let budget = new FrameBudget();
let lastMinimap = -Infinity;
function resizeCanvas() {
  if (!worldRenderer) return;
  const {innerWidth:w,innerHeight:h} = window;
  worldRenderer.renderScale = budget.scale;
  worldCanvas.width = Math.max(1,Math.round(w*budget.scale));
  worldCanvas.height = Math.max(1,Math.round(h*budget.scale));
  camera.resize(w,h);
  lastMinimap = -Infinity;
}
window.addEventListener('resize', resizeCanvas);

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
  link.href = url; link.download = 'Stormchasers-Summoner.json';
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function startMatch(config) {
  if (config.lanes) {
    const frame=document.createElement('iframe');
    frame.title='Fallen Relics · 5v5 playtest';
    frame.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:none;z-index:9999';
    frame.matchConfig=config;
    frame.addEventListener('leave-match',()=>{frame.remove();returnToHome()},{once:true});
    frame.src=new URL('./fallen-relics/index.html',import.meta.url);
    champSelect.hide();
    document.body.append(frame);
    frame.focus();
    return;
  }
  activateWorld(new GameWorld(config));
}

function activateWorld(nextWorld) {
  world = nextWorld;
  worldRenderer = new WorldRenderer(worldCanvas);
  budget = new FrameBudget();
  resizeCanvas();
  input.resetPointer();
  uiState.pendingCastSlot = null;
  uiState.hoveredAbilitySlot = null;
  camera.locked = true;
  camera.snapTo(world.player);

  champSelect.hide();
  gameScreen.classList.remove('hidden');
  hud.show();
  endScreen.reset();
  hud.update(world);
  targetPanel.update(world);
  lastTime = performance.now();
  frameId = requestAnimationFrame(frame);
}

// Dispose before the next roster starts decoding. A sprite's cached pose
// holds its sheet even if the global sheet handle has already been released.
function releaseBattle() {
  if (frameId !== null) cancelAnimationFrame(frameId);
  frameId = null;
  if (shop.dialog.open) shop.dialog.close();
  world = null;
  worldRenderer?.terrain.dispose();
  worldRenderer = null;
  releaseMatchAssets();
  draggedSlot = null;
  input.resetPointer();
}

function returnToHome() {
  if (world) releaseBattle();
  endScreen.reset();
  hud.hide();
  gameScreen.classList.add('hidden');
  worldCanvas.width = worldCanvas.height = 0;
  champSelect.showHome();
}

let lastTime;
function frame(now) {
  frameId = null;
  const interval = now - lastTime;
  const dt = Math.max(0, Math.min(0.05, interval / 1000));
  lastTime = now;

  if (world.phase==='playing' && !document.hidden && budget.sample(interval)) resizeCanvas();
  world.step(dt);
  if (shop.dialog.open && !canOpenShop(world)) shop.dialog.close();
  if (shop.dialog.open && shop.lastGold !== Math.floor(world.player.gold)) shop.updateGold();
  camera.update(dt, world.player, input.getPanInput(), input.spaceHeld);
  input.updatePointer();
  worldRenderer.render(world, camera, uiState);
  if (now-lastMinimap >= 1000/20 - .5) {
    minimapRenderer.render(world, camera);
    lastMinimap = now;
  }
  hud.update(world);
  targetPanel.update(world);

  if (world.phase === 'ended') {
    persistSave(finishMatch(latestSave,world));
    endScreen.show(world);
    // Leave the final canvas frame behind the results without simulating
    // or redrawing it for as long as the player stays on this screen.
    releaseBattle();
    return;
  }
  frameId = requestAnimationFrame(frame);
}

// Split the CPU-heavy frame extraction into separate tasks. The lobby can
// appear immediately and the match waits for all shared graphics to be ready.
const warmup = sharedAssetsReady.then(async () => {
  const tasks = [];
  for (const team of ['blue','red']) {
    tasks.push(() => prepareTurretSprite(UNIT_SHEET.image, team),
      () => prepareMinionFrames('melee', team),
      () => prepareMinionFrames('caster', team),
      () => prepareTurretDestruction(team));
  }
  tasks.push(() => prepareEffectFrames(VFX_SHEET.image, 6, 4),
    () => prepareEffectFrames(CHEMICAL_POOL_SHEET.image, 5, 2));
  for (const task of tasks) {
    await new Promise(resolve=>setTimeout(resolve, 0));
    task();
  }
});

champSelectRoot.innerHTML = '<div class="sc-boot"><img src="assets/art/stormchasers-emblem.png" alt="" /><h1>STORMCHASERS</h1><p>Preparing your journey…</p></div>';
champSelectRoot.setAttribute('role', 'status');
Promise.all([
  sharedAssetsReady,
  ...Object.entries(CHAMPION_ASSETS).filter(([, asset]) => asset.crops).map(([id, asset]) =>
    prepareSplashPortraits(asset).catch(error => console.warn('Using fallback portraits', id, error))),
  document.fonts.load('400 14px "Be Vietnam Pro"', 'Stormchasers'),
  document.fonts.load('700 14px "Be Vietnam Pro"', 'Stormchasers'),
]).then(async () => {
  CHAMPION_ASSETS.annalita.portrait = ANNALITA_PORTRAIT.image.src;
  [CHAMPION_ASSETS.slayther.portrait, CHAMPION_ASSETS.reeva.portrait] = await Promise.all([
    createChampionPortrait(0), createChampionPortrait(1),
  ]);
  champSelectRoot.removeAttribute('role');
  if (latestSave) champSelect.showHome(latestSave.profile);
  else champSelect.showLogin();
}).catch((error) => {
  console.error(error);
  champSelectRoot.textContent = 'Game resources could not load. Refresh to try again.';
});
