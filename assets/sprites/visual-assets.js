// Sheet cells stay in source pixels. World sizes and ground anchors live in the renderer.
function loadImage(path) {
  const image = new Image();
  const ready = new Promise((resolve, reject) => {
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Could not load ${path}`));
  });
  image.src = new URL(path, import.meta.url).href;
  return { image, ready };
}

export const GLORY_GLASS = loadImage('../art/verosa-glory-glass.webp');
export const CIARA_ORNAMENTS = loadImage('../art/ciara-ornaments.webp');
export const CIARA_BALLROOM = loadImage('../art/ciara-ballroom.webp');
export const CIARA_RUN = loadImage('../art/ciara-run.webp');
export const CIARA_THRUSTS = loadImage('../art/ciara-thrusts.webp');
export const CIARA_CASTS = loadImage('../art/ciara-casts.webp');
export const LESLEY_LOCK = loadImage('../art/lesley-lock.webp');
export const VOID_FX=loadImage('../art/azzann-void-fx.webp');
export const VOID_STONE=loadImage('../art/azzann-stone.webp');
export const FREYA_FX=loadImage('../art/freya-inferno.webp');
export const FREYA_ACTIONS=loadImage('../art/freya-actions.webp');
export const AZZANN_ACTIONS=loadImage('../art/azzann-actions.webp');
export const LESLEY_ACTIONS = loadImage('../art/lesley-actions.webp');
export const CIARA_ACTIONS = loadImage('../art/ciara-actions.webp');
export const VEROSA_ACTIONS = loadImage('../art/verosa-actions.webp');
export const RITUAL_FX = loadImage('../art/barnard-ritual-fx.webp');
export const LUCIUS_FX=loadImage('../art/lucius-fx.webp');
export const LUCIUS_ACTIONS=loadImage('../art/lucius-actions.webp');
export const LUCIUS_MOTION=loadImage('../art/lucius-motion.webp');
export const BARNARD_RUN = loadImage('../art/barnard-run.webp');
export const BARNARD_ACTIONS = loadImage('../art/barnard-actions.webp');
export const TEMPLE_FX = loadImage('../art/antares-temple-vfx.webp');
export const ANTARES_ACTIONS = loadImage('../art/antares-actions.webp');
export const ARIN_ACTIONS = loadImage('../art/arin-actions.webp');
export const TERRAIN = loadImage('../art/lane-hd.webp');
export const RAVINE = loadImage('../art/ravine.webp');
export const ANNALITA_PORTRAIT = loadImage('../art/annalita-portrait.png');
export const ANNALITA_SHEET = loadImage('../art/annalita-atlas.png');
export const SLAYTHER_ACTIONS = loadImage('../art/slayther-actions.webp');
export const ANNALITA_ACTIONS = loadImage('../art/annalita-actions.webp');
export const SLAYTHER_SHEET = loadImage('../art/slayther-actions.png');
export const CHEMICAL_ART = loadImage('../art/reeva-chemical-vfx.webp');
export const REEVA_ACTIONS = loadImage('../art/reeva-chemist.webp');
export const REEVA_SHEET = loadImage('../art/reeva-actions.png');
export const PORTRAIT_SHEET = loadImage('../art/champion-portraits.png');
export const SIEGE_ACTIONS = {
  blue: loadImage('../art/siege-blue-actions.webp'),
  red: loadImage('../art/siege-red-actions.webp'),
};
export const MELEE_MINION_SHEET = loadImage('../art/melee-minion-actions.png');
export const CASTER_MINION_SHEET = loadImage('../art/caster-minion-actions.png');
export const TURRET_DESTRUCTION_SHEET = loadImage('../art/turret-destruction.png');
export const AXE_ART = loadImage('../art/slayther-vfx.webp');
export const FROST_ART = loadImage('../art/annalita-frost-vfx.webp');
export const VFX_SHEET = loadImage('../art/combat-vfx.png');
export const CHEMICAL_POOL_SHEET = loadImage('../art/chemical-pool.png');
export const UNIT_SHEET = loadImage('../art/units-atlas.png');

export const visualAssetsReady = Promise.all([
  LUCIUS_FX.ready, LUCIUS_ACTIONS.ready, LUCIUS_MOTION.ready, GLORY_GLASS.ready, VOID_FX.ready, VOID_STONE.ready, FREYA_FX.ready, FREYA_ACTIONS.ready, AZZANN_ACTIONS.ready, LESLEY_ACTIONS.ready, LESLEY_LOCK.ready, CIARA_ACTIONS.ready, CIARA_RUN.ready, CIARA_THRUSTS.ready, CIARA_ORNAMENTS.ready, CIARA_BALLROOM.ready, CIARA_CASTS.ready, VEROSA_ACTIONS.ready, RITUAL_FX.ready, BARNARD_ACTIONS.ready, BARNARD_RUN.ready, TEMPLE_FX.ready, ANTARES_ACTIONS.ready, ARIN_ACTIONS.ready, TERRAIN.ready, RAVINE.ready, ANNALITA_PORTRAIT.ready, ANNALITA_SHEET.ready, ANNALITA_ACTIONS.ready, SLAYTHER_ACTIONS.ready, UNIT_SHEET.ready, SLAYTHER_SHEET.ready, REEVA_SHEET.ready, REEVA_ACTIONS.ready, CHEMICAL_ART.ready, PORTRAIT_SHEET.ready, SIEGE_ACTIONS.blue.ready, SIEGE_ACTIONS.red.ready, MELEE_MINION_SHEET.ready, CASTER_MINION_SHEET.ready, TURRET_DESTRUCTION_SHEET.ready, FROST_ART.ready, AXE_ART.ready, VFX_SHEET.ready, CHEMICAL_POOL_SHEET.ready,
]);

export function drawSheetCell(ctx, image, column, row, columns, rows, width, height, anchorY = 0.92) {
  const cellWidth = image.naturalWidth / columns;
  const cellHeight = image.naturalHeight / rows;
  ctx.drawImage(image, column * cellWidth, row * cellHeight, cellWidth, cellHeight,
    -width / 2, -height * anchorY, width, height);
}

// Keep each reference bust at native resolution, including on high-DPI displays.
export async function createChampionPortrait(column) {
  const image = await PORTRAIT_SHEET.ready;
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth / 2;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, column * canvas.width, 0, canvas.width, canvas.height,
    0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve, reject) => canvas.toBlob(
    value => value ? resolve(value) : reject(new Error('Could not prepare champion portrait')),
    'image/png'
  ));
  // A shared blob URL avoids copying megabytes of inline image data into every UI.
  const url = URL.createObjectURL(blob);
  const portrait = new Image();
  portrait.src = url;
  await portrait.decode();
  return url;
}
