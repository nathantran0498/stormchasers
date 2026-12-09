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
export const ANNALITA_SHEET = loadImage('../art/annalita-atlas.png');
export const UNIT_SHEET = loadImage('../art/units-atlas.png');

export const visualAssetsReady = Promise.all([
  TERRAIN.ready, ANNALITA_SHEET.ready, UNIT_SHEET.ready,
]);

export function drawSheetCell(ctx, image, column, row, columns, rows, width, height) {
  const cellWidth = image.naturalWidth / columns;
  const cellHeight = image.naturalHeight / rows;
  ctx.drawImage(image, column * cellWidth, row * cellHeight, cellWidth, cellHeight,
    -width / 2, -height * 0.92, width, height);
}

export function createAnnalitaPortrait() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 240;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#10283e';
  ctx.fillRect(0, 0, 240, 240);
  const image = ANNALITA_SHEET.image;
  ctx.drawImage(image, 0, 0, image.naturalWidth / 4, image.naturalHeight / 4,
    -18, -5, 276, 276);
  return canvas.toDataURL();
}
