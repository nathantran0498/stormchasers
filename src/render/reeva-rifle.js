// Barrel tips traced on the registered pose at half resolution, relative to the
// 240px art tile. Stagger and stun use the legacy 320px frame coordinates.
const walk = [[89,46],[89,45],[88,45],[88,44],[88,44],[91,45],[89,45],[88,45],[88,45],[90,45]];
const fire = [[87,63],[88,54],[91,38],[90,33],[91,30],[92,27],[91,30],[91,33],[91,34],[91,34]];
const throwTips = [[40,91],[39,92],[37,95],[41,91],[42,98],[37,93],[38,93],[38,92],[38,93],[39,93]];
const raise = [[41,92],[41,92],[41,92],[40,93],[40,93],[42,93],[41,93],[41,93],[40,93],[41,93]];
const stagger = [[96,114],[106,115],[112,113],[118,112],[125,110],[123,110],[125,107],[128,111],[130,112],[126,110]];
const stun = [[117,117],[119,117],[122,112],[124,112],[125,117],[118,117],[117,117],[122,117],[126,120],[125,120]];
const tips = [Array(10).fill([42,92]), walk, fire, fire, throwTips, fire, raise, stagger, stun];
const cache = new WeakMap();

export function chargedRifleFrames(frames) {
  if (cache.has(frames)) return cache.get(frames);
  const charged = frames.map((pose, index) => {
    const row = Math.floor(index / 10);
    if (!tips[row]) return pose;
    const col = index % 10;
    const [tipX, tipY] = tips[row][col];
    const lowered = row === 0 || row === 4 || row === 6;
    const legacy = row >= 7;
    const angle = lowered ? 1.86 : legacy ? .58 : row === 1 ? -.12 : [.29,.14,-.1,-.1,-.12,-.12,-.12,-.12,-.12,-.12][col];
    const canvas = document.createElement('canvas');
    canvas.width = pose.width;
    canvas.height = pose.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(pose, 0, 0);
    ctx.translate(tipX * 2 + (legacy ? 0 : 40), tipY * 2 + (legacy ? 0 : 72));
    ctx.rotate(angle);
    ctx.globalCompositeOperation = 'source-atop';
    const charge = ctx.createLinearGradient(-22, 0, -1, 0);
    charge.addColorStop(0, 'rgba(104,200,52,0)');
    charge.addColorStop(.35, '#89d443');
    charge.addColorStop(.8, '#e6ffa4');
    charge.addColorStop(1, '#96e851');
    ctx.strokeStyle = charge;
    ctx.lineCap = 'round';
    ctx.lineWidth = 4.5;
    ctx.shadowColor = '#a1ec4f';
    ctx.shadowBlur = 3;
    ctx.beginPath();
    ctx.moveTo(-22, 0);
    ctx.lineTo(-2, 0);
    ctx.stroke();
    canvas.spriteBounds = pose.spriteBounds;
    return canvas;
  });
  cache.set(frames, charged);
  return charged;
}
