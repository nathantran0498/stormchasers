// Keep a stable sheet handle for renderers without retaining every roster image.
const shared = [];
const byChampion = new Map();

function loadImage(path, champion) {
  const url = new URL(path, import.meta.url).href;
  let image, ready;
  const sheet = {
    density: 1,
    // Source rectangles always use original sprite coordinates. Only the
    // sampled texture changes, never the draw size, pivot or effect anchors.
    draw(ctx,x,y,w,h,dx,dy,dw,dh) {
      const r = this.density;
      ctx.drawImage(image,x*r,y*r,w*r,h*r,dx,dy,dw,dh);
    },
    async prepare(density) {
      if (this.density!==density) this.release();
      // Decode directly from compressed bytes for team matches. Avoid first
      // pinning a full HTML image in the browser's decoded-image cache.
      if (density < 1 && !ready && typeof createImageBitmap === 'function') {
        const pending = fetch(url).then(response => {
          if (!response.ok) throw new Error('Could not load '+url);
          return response.blob();
        }).then(blob => createImageBitmap(blob, {
          resizeWidth: 3200 * density, // ten 320px cells, preserve aspect ratio
          resizeQuality: 'high',
        }));
        ready = pending;
        try {
          const bitmap = await pending;
          if (ready !== pending) { bitmap.close(); return; }
          if (bitmap.width === 3200 * density) {
            image = bitmap;
            this.density = density;
            return;
          }
          bitmap.close();
        } catch {
          if (ready !== pending) return;
          // Some browsers lack bitmap resizing or WebP blob decoding.
        }
        ready = null;
      }
      const source = await this.ready;
      if (density===1 || this.density===density || source!==image) return;
      // All action cells are divisible by four, so 3/4 retains exact cell edges.
      try {
        const bitmap = await createImageBitmap(source,{
          resizeWidth:source.naturalWidth*density, resizeHeight:source.naturalHeight*density,
          resizeQuality:'high'
        });
        if (source!==image) { bitmap.close(); return; }
        this.density=density;
        image=bitmap;
        ready=Promise.resolve(bitmap);
      } catch {
        // Keep the decoded source if resized bitmaps are unsupported.
      }
    },
    get image() { return image; },
    get ready() {
      if (!ready) {
        image = new Image();
        const current = image;
        const loaded = new Promise((resolve,reject)=>{
          current.onload = () => resolve();
          current.onerror = () => reject(new Error('Could not load '+url));
          current.src = url;
        });
        ready = loaded.finally(() => {
          current.onload = current.onerror = null;
        }).then(() => champion ? current.decode() : current).then(() => current, error => {
          if (current === image) sheet.release();
          throw error;
        });
      }
      return ready;
    },
    release() {
      image?.close?.();
      this.density=1;
      image = ready = null;
    }
  };
  if (champion) {
    if (!byChampion.has(champion)) byChampion.set(champion, []);
    byChampion.get(champion).push(sheet);
  } else shared.push(sheet);
  return sheet;
}

export const GLORY_GLASS = loadImage('../art/verosa-glory-glass.webp');
export const CIARA_ORNAMENTS = loadImage('../art/ciara-ornaments.webp');
export const CIARA_BALLROOM = loadImage('../art/ciara-ballroom.webp');
export const VOID_FX=loadImage('../art/azzann-void-fx.webp');
export const VOID_STONE=loadImage('../art/azzann-stone.webp');
export const FREYA_FX=loadImage('../art/freya-inferno.webp');
export const FREYA_ACTIONS=loadImage('../art/freya-actions.webp', 'freya');
export const AZZANN_ACTIONS=loadImage('../art/azzann-actions.webp', 'azzann');
export const LESLEY_ACTIONS = loadImage('../art/lesley-actions.webp', 'lesley');
export const CIARA_ACTIONS = loadImage('../art/ciara-actions.webp', 'ciara');
export const VEROSA_ACTIONS = loadImage('../art/verosa-actions.webp', 'verosa');
export const RITUAL_FX = loadImage('../art/barnard-ritual-fx.webp');
export const LUCIUS_FX=loadImage('../art/lucius-fx.webp');
export const BUTCH_AXE = loadImage('../art/butch-axe.webp');
export const BUTCH_ACTIONS = loadImage('../art/butch-actions.webp', 'butch');
export const MEIKO_ACTIONS = loadImage('../art/meiko-actions.webp', 'meiko');
export const LUCIUS_ACTIONS=loadImage('../art/lucius-actions.webp', 'lucius');
export const LUCIUS_POLYMORPH=loadImage('../art/lucius-polymorph.webp');
export const BARNARD_ACTIONS = loadImage('../art/barnard-actions.webp', 'barnard');
export const TEMPLE_FX = loadImage('../art/antares-temple-vfx.webp');
export const ANTARES_ACTIONS = loadImage('../art/antares-actions.webp', 'antares');
export const ARIN_ACTIONS = loadImage('../art/arin-actions.webp', 'arin');
export const TERRAIN = loadImage('../art/lane-hd.webp');
export const RAVINE = loadImage('../art/ravine.webp');
export const ANNALITA_PORTRAIT = loadImage('../art/annalita-portrait.png');
export const ANNALITA_SHEET = loadImage('../art/annalita-atlas.png', 'legacy');
export const SLAYTHER_ACTIONS = loadImage('../art/slayther-actions.webp', 'slayther');
export const ANNALITA_ACTIONS = loadImage('../art/annalita-actions.webp', 'annalita');
export const CHEMICAL_ART = loadImage('../art/reeva-chemical-vfx.webp');
export const REEVA_ACTIONS = loadImage('../art/reeva-chemist.webp', 'reeva');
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

export const sharedAssetsReady = Promise.all(shared.map(sheet=>sheet.ready));

export async function prepareMatchAssets(ids, {fullResolution=false}={}) {
  const picks = new Set(ids);
  for (const [id,sheets] of byChampion) {
    if (!picks.has(id)) for (const sheet of sheets) sheet.release();
  }
  // Limit simultaneous decodes of large atlases during the loading screen.
  // Budget decoded pixels by unique roster. Half-size cells are still
  // 160px across at the normal game zoom. Keep original pose coordinates.
  const density = fullResolution || picks.size <= 2 ? 1 : picks.size <= 6 ? .75 : .5;
  const queue = [...picks].flatMap(id=>byChampion.get(id) ?? []);
  async function decodeNext() {
    while (queue.length) await queue.pop().prepare(density);
  }
  await Promise.all([sharedAssetsReady,decodeNext(),decodeNext()]);
}

export function releaseMatchAssets() {
  for (const sheets of byChampion.values()) for (const sheet of sheets) sheet.release();
}

// Standalone animation viewers and regression pages request the entire roster.
export async function loadAllVisualAssets() {
  await prepareMatchAssets(byChampion.keys(), {fullResolution:true});
}

export function drawSheetCell(ctx, image, column, row, columns, rows, width, height, anchorY = 0.92) {
  const cellWidth = image.naturalWidth / columns;
  const cellHeight = image.naturalHeight / rows;
  ctx.drawImage(image, column * cellWidth, row * cellHeight, cellWidth, cellHeight,
    -width / 2, -height * anchorY, width, height);
}

// Keep each reference bust at native resolution, including on high-DPI displays.
export async function createChampionPortrait(column) {
  const image = await PORTRAIT_SHEET.ready;
  const width = image.naturalWidth / 2;
  return portraitRegion(image, column * width, 0, width, image.naturalHeight);
}

// Share one native crop per use across the lobby, match HUD and announcer.
export async function prepareSplashPortraits(asset) {
  const splash = new Image();
  splash.src = asset.splash;
  await splash.decode();
  const entries = await Promise.all(Object.entries(asset.crops).map(async ([key, rect]) =>
    [key, await portraitRegion(splash, ...rect)]));
  // Keep the same framing on dense displays. Rasterize the big pick panel
  // directly from the splash instead of stretching the small HUD avatar.
  if (asset.crops.card && asset.densePick && window.devicePixelRatio > 1) {
    const [x,y,w,h] = asset.crops.card;
    entries.push(['pick', await portraitRegion(splash,x,y,w,h,Math.min(2,window.devicePixelRatio))]);
  }
  Object.assign(asset, Object.fromEntries(entries));
}

async function portraitRegion(image, x, y, width, height, density = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width*density);
  canvas.height = Math.round(height*density);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, x, y, width, height,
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
