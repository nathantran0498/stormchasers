import * as T from '../../vendor/three/three.module.min.js';
import { WORLD_SIZE, LANE_HALF_WIDTH, BASE_PLAZA_RADIUS, MAP_CONFIG } from '../../data/map-config.js';
import { drawTerrainArt } from '../terrain-art.js';

export function groundHeight(x, z) {
  const across = Math.abs(x + z - WORLD_SIZE) / Math.SQRT2 - LANE_HALF_WIDTH;
  const plazaDistance = Math.min(
    ...Object.values(MAP_CONFIG.fountains).map((f) => Math.hypot(x - f.x, z - f.y)),
  );
  const slope = Math.min(
    1,
    Math.max(0, Math.min(across - 60, plazaDistance - BASE_PLAZA_RADIUS - 65) / 185),
  );
  return slope * slope * (42 + 18 * Math.sin(x * 0.012) + 17 * Math.cos(z * 0.016));
}
export function makeGround() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2048;
  const ctx = canvas.getContext('2d');
  ctx.scale(canvas.width / WORLD_SIZE, canvas.height / WORLD_SIZE);
  drawTerrainArt(ctx);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  const grid = new T.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, 88, 88);
  grid.rotateX(-Math.PI / 2);
  grid.translate(WORLD_SIZE / 2, 0, WORLD_SIZE / 2);
  const pos = grid.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, groundHeight(pos.getX(i), pos.getZ(i)) - 0.6);
  grid.computeVertexNormals();
  const mesh = new T.Mesh(grid, new T.MeshLambertMaterial({ map: texture, color: 0xaaaaac }));
  mesh.receiveShadow = true;
  return mesh;
}
