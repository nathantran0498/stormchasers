/**
 * Application entry point: coordinates Champion Select, match lifecycle,
 * simulation loop, Canvas rendering, and HUD updates.
 */

import { GameWorld } from './engine/game-world.js';
import { castAbility } from './engine/ability-system.js';
import { Camera } from './render/camera.js';
import { WorldRenderer } from './render/world-renderer.js';
import { MinimapRenderer } from './render/minimap-renderer.js';
import { InputController } from './input/input-controller.js';
import { ChampSelectUI } from './ui/champ-select.js';
import { HudUI } from './ui/hud.js';
import { TargetPanelUI } from './ui/target-panel.js';
import { EndScreenUI } from './ui/end-screen.js';
import { visualAssetsReady, ANNALITA_PORTRAIT, createChampionPortrait, ANNALITA_SHEET, SLAYTHER_SHEET, REEVA_SHEET, VFX_SHEET, CHEMICAL_POOL_SHEET } from '../assets/sprites/visual-assets.js';
import { prepareChampionFrames } from './render/champion-frames.js';
import { prepareEffectFrames } from './render/fx-textures.js';
import { CHAMPION_ASSETS } from '../assets/sprites/champions.js';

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
let lastMatchConfig = { playerChampionId: 'annalita', enemyChampionId: 'slayther' };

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
  onSelectChampScreen: returnToChampSelect,
});

const endScreen = new EndScreenUI(endScreenRoot, {
  onPlayAgain: () => startMatch(lastMatchConfig),
  onChampSelect: returnToChampSelect,
});

const champSelect = new ChampSelectUI(champSelectRoot, {
  onStartMatch: startMatch,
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

function resizeCanvas() {
  worldCanvas.width = window.innerWidth;
  worldCanvas.height = window.innerHeight;
  camera.resize(worldCanvas.width, worldCanvas.height);
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function startMatch(config) {
  lastMatchConfig = config;
  world = new GameWorld(config);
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
}

function returnToChampSelect() {
  world = null;
  input.resetPointer();
  endScreen.reset();
  hud.hide();
  gameScreen.classList.add('hidden');
  champSelect.show();
}

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (world) {
    world.step(dt);
    camera.update(dt, world.player, input.getPanInput(), input.spaceHeld);
    input.updatePointer();
    worldRenderer.render(world, camera, uiState);
    minimapRenderer.render(world, camera);
    hud.update(world);
    targetPanel.update(world);

    if (world.phase === 'ended') {
      endScreen.show(world);
    }
  }

  requestAnimationFrame(frame);
}

champSelectRoot.textContent = 'Loading Stormchasers…';
champSelectRoot.setAttribute('role', 'status');
Promise.all([
  visualAssetsReady,
  document.fonts.load('400 14px "Be Vietnam Pro"', 'Stormchasers Đấu trường'),
  document.fonts.load('700 14px "Be Vietnam Pro"', 'Stormchasers Đấu trường'),
]).then(() => {
  for (const [id, sheet] of Object.entries({ annalita: ANNALITA_SHEET, slayther: SLAYTHER_SHEET, reeva: REEVA_SHEET })) {
    prepareChampionFrames(sheet.image, id);
  }
  prepareEffectFrames(VFX_SHEET.image, 6, 4);
  prepareEffectFrames(CHEMICAL_POOL_SHEET.image, 5, 2);
  CHAMPION_ASSETS.annalita.portrait = ANNALITA_PORTRAIT.image.src;
  CHAMPION_ASSETS.slayther.portrait = createChampionPortrait(0);
  CHAMPION_ASSETS.reeva.portrait = createChampionPortrait(1);
  champSelectRoot.removeAttribute('role');
  champSelect.show();
  lastTime = performance.now();
  requestAnimationFrame(frame);
}).catch((error) => {
  console.error(error);
  champSelectRoot.textContent = 'Game resources could not load. Refresh to try again.';
});
