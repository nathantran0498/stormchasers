// Ten restrained breathing frames, all derived from one neutral silhouette.
// Only the interior of the torso moves; head, feet and weapon stay fixed.
export const IDLE_BREATH_PERIOD = 4.8;
export const IDLE_BREATH_FRAMES = 10;
const TORSOS = {
  annalita: { x: 0.46, y: 0.44, radiusX: 0.17, radiusY: 0.16 },
  slayther: { x: 0.50, y: 0.39, radiusX: 0.22, radiusY: 0.17 },
  reeva: { x: 0.40, y: 0.43, radiusX: 0.17, radiusY: 0.15 },
};

export function createIdleBreathingFrames(neutral, championId, bounds) {
  const width = neutral.width, height = neutral.height;
  const source = neutral.getContext('2d').getImageData(0, 0, width, height);
  const torso = TORSOS[championId];
  const cx = bounds.left + bounds.width * torso.x;
  const cy = bounds.top + bounds.height * torso.y;
  const rx = bounds.width * torso.radiusX;
  const ry = bounds.height * torso.radiusY;
  const frames = [];
  for (let frame = 0; frame < IDLE_BREATH_FRAMES; frame++) {
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d');
    const pixels = new ImageData(new Uint8ClampedArray(source.data), width, height);
    const phase = frame / IDLE_BREATH_FRAMES;
    const breath = phase < 0.43
      ? (1 - Math.cos(Math.PI * phase / 0.43)) * 0.5
      : (1 + Math.cos(Math.PI * (phase - 0.43) / 0.57)) * 0.5;
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x - cx) / rx, ny = (y - cy) / ry;
        const radiusSquared = nx * nx + ny * ny;
        if (radiusSquared >= 1) continue;
        const weight = (1 - radiusSquared) ** 2;
        const sx = x - nx * weight * breath * 0.7;
        const sy = y + weight * breath * 0.65;
        const x0 = Math.floor(sx), y0 = Math.floor(sy);
        const tx = sx - x0, ty = sy - y0;
        for (let channel = 0; channel < 4; channel++) {
          const at = (px, py) => source.data[(py * width + px) * 4 + channel];
          pixels.data[(y * width + x) * 4 + channel] =
            at(x0,y0) * (1-tx) * (1-ty) + at(x0+1,y0) * tx * (1-ty)
            + at(x0,y0+1) * (1-tx) * ty + at(x0+1,y0+1) * tx * ty;
        }
      }
    }
    ctx.putImageData(pixels, 0, 0);
    canvas.spriteBounds = { ...bounds };
    frames.push(canvas);
  }
  return frames;
}
