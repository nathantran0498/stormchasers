// Y runs from -0.5 to +0.5. Section radii describe the silhouette and are revolved
// around the bone, then fitted independently across the width and depth of the body.
import * as T from '../../vendor/three/three.module.min.js';

function profile(sections, segments = 20) {
  return new T.LatheGeometry(
    sections.map(([y, r]) => new T.Vector2(r, y)),
    segments,
  );
}
function blade(outline) {
  const shape = new T.Shape();
  outline.forEach(([z, y], i) => (i ? shape.lineTo(z, y) : shape.moveTo(z, y)));
  shape.closePath();
  const g = new T.ExtrudeGeometry(shape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.038,
    bevelThickness: 0.065,
  });
  g.center();
  g.rotateY(-Math.PI / 2);
  return g;
}
function pineBoughs() {
  const p = [],
    idx = [];
  const levels = [
    [0, 0.1],
    [0.08, 0.46],
    [0.18, 0.31],
    [0.42, 0.24],
    [0.62, 0.1],
    [1, 0],
  ];
  for (let j = 0; j < levels.length; j++)
    for (let i = 0; i < 36; i++) {
      const a = (i * Math.PI) / 18,
        edge = (i % 3 === 0 ? 1 : 0.77) + 0.08 * Math.sin(i * 4.7);
      const [y, r] = levels[j];
      p.push(
        Math.cos(a) * r * edge,
        y - 0.5 + (j === 1 ? 0.07 * Math.sin(i * 3.1) : 0),
        Math.sin(a) * r * edge,
      );
      if (j) {
        const k = j * 36 + i,
          n = j * 36 + ((i + 1) % 36);
        idx.push(k - 36, k, n, n, n - 36, k - 36);
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
export const sculpt = {
  bough: pineBoughs(),
  bust: profile([
    [-0.5, 0.24],
    [-0.46, 0.36],
    [-0.28, 0.34],
    [-0.05, 0.39],
    [0.17, 0.48],
    [0.31, 0.5],
    [0.4, 0.42],
    [0.46, 0.27],
    [0.5, 0.2],
  ]),
  plate: profile([
    [-0.5, 0.44],
    [-0.43, 0.5],
    [-0.32, 0.48],
    [0.06, 0.45],
    [0.31, 0.37],
    [0.46, 0.22],
    [0.5, 0.05],
  ]),
  axe: blade([
    [-0.37, 0.31],
    [-0.1, 0.26],
    [0.17, 0.39],
    [0.44, 0.53],
    [0.48, 0.14],
    [0.4, -0.15],
    [0.19, -0.4],
    [-0.02, -0.54],
    [0.07, -0.24],
    [-0.11, -0.08],
    [-0.37, -0.04],
  ]),
  sword: blade([
    [-0.13, -0.5],
    [0.13, -0.5],
    [0.16, 0.26],
    [0.02, 0.5],
    [-0.11, 0.29],
  ]),
};
