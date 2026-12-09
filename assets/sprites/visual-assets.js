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

export const TERRAIN = loadImage('../art/lane.png');
export const ANNALITA_PORTRAIT = loadImage('../art/annalita-portrait.png');
export const ANNALITA_SHEET = loadImage('../art/annalita-atlas.png');
export const SLAYTHER_SHEET = loadImage('../art/slayther-actions.png');
export const REEVA_SHEET = loadImage('../art/reeva-actions.png');
export const PORTRAIT_SHEET = loadImage('../art/champion-portraits.png');
export const MINION_SHEET = loadImage('../art/minion-attacks.png');
export const VFX_SHEET = loadImage('../art/combat-vfx.png');
export const CHEMICAL_POOL_SHEET = loadImage('../art/chemical-pool.png');
export const UNIT_SHEET = loadImage('../art/units-atlas.png');

export const visualAssetsReady = Promise.all([
  TERRAIN.ready, ANNALITA_PORTRAIT.ready, ANNALITA_SHEET.ready, UNIT_SHEET.ready, SLAYTHER_SHEET.ready, REEVA_SHEET.ready, PORTRAIT_SHEET.ready, MINION_SHEET.ready, VFX_SHEET.ready, CHEMICAL_POOL_SHEET.ready,
]);

export function drawSheetCell(ctx, image, column, row, columns, rows, width, height) {
  const cellWidth = image.naturalWidth / columns;
  const cellHeight = image.naturalHeight / rows;
  ctx.drawImage(image, column * cellWidth, row * cellHeight, cellWidth, cellHeight,
    -width / 2, -height * 0.92, width, height);
}

// The two reference-based busts occupy separate square panels.
export function createChampionPortrait(column) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 240;
  const ctx = canvas.getContext('2d');
  const image = PORTRAIT_SHEET.image;
  ctx.drawImage(image, column * image.naturalWidth / 2, 0,
    image.naturalWidth / 2, image.naturalHeight, 0, 0, 240, 240);
  return canvas.toDataURL();
}
