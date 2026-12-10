import * as T from '../../vendor/three/three.module.min.js';

// Fine-scale roughness and relief give metal, leather, stone and woven cloth
// different responses as a character turns through the light.
const families = {
  metal: [
    '#97b8df',
    '#534e50',
    '#925f38',
    '#62778c',
    '#d9f3ff',
    '#dab471',
    '#bdc7c7',
    '#c49b67',
    '#806f60',
    '#b99b69',
    '#d2dfec',
  ],
  hair: ['#e9e8ff', '#474135', '#443731', '#bec9e2', '#ada084', '#674b3b'],
  leather: ['#443634', '#393a42', '#704c37', '#5b4944', '#604833', '#684e38'],
  fabric: ['#254986', '#8d3032', '#ecedf4', '#274167', '#792a29', '#e9dfcd'],
  stone: ['#707b85', '#424e61', '#515954', '#82857c', '#555e60', '#64716b', '#84867a'],
};
const lookup = new Map(
  Object.entries(families).flatMap(([family, colors]) => colors.map((color) => [color, family])),
);
export const finishFor = (color) => lookup.get(color) ?? 'plain';
export function makeFinish(family) {
  if (family === 'glass')
    return new T.MeshPhysicalMaterial({
      transparent: true,
      opacity: 0.79,
      metalness: 0.16,
      roughness: 0.16,
      clearcoat: 1,
      depthWrite: false,
    });
  if (family === 'fluid')
    return new T.MeshPhysicalMaterial({
      transparent: true,
      opacity: 0.61,
      roughness: 0.24,
      metalness: 0.18,
      clearcoat: 1,
      depthWrite: false,
    });
  if (family === 'flare')
    return new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.86,
      blending: T.AdditiveBlending,
      depthWrite: false,
    });
  if (family === 'mist') {
    return new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec3 n; varying vec3 tint; varying vec3 local;
        void main(){local=position;n=normalize(mat3(viewMatrix)*mat3(instanceMatrix)*normal);
        tint=instanceColor;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 n; varying vec3 tint; varying vec3 local;
        void main(){float grain=.72+.2*sin(local.x*17.+sin(local.y*9.))*cos(local.z*11.);
        gl_FragColor=vec4(tint,pow(max(0.,normalize(n).z),2.)*.35*grain);
        #include <colorspace_fragment>
        }`,
    });
  }
  const metal = family === 'metal';
  const mat = new T.MeshStandardMaterial({
    metalness: metal ? 0.64 : 0.07,
    roughness: metal ? 0.38 : 0.78,
  });
  if (family === 'plain') return mat;
  const size = 128,
    data = new Uint8Array(size * size * 4);
  let seed = 47;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const n = seed / 4294967296;
      const weave = (x & 3) < 2 !== (y & 3) < 2;
      let v = 0.46 + n * 0.35;
      if (family === 'fabric') v = 0.43 + 0.26 * weave + n * 0.18;
      if (family === 'hair')
        v = 0.38 + 0.34 * Math.pow(Math.cos(x * 0.45 + Math.sin(y * 0.075)), 6) + n * 0.12;
      if (metal) v = 0.45 + 0.18 * Math.sin((y * Math.PI) / 2) + 0.2 * n;
      const i = 4 * (y * size + x);
      data[i] = data[i + 1] = data[i + 2] = Math.round(v * 255);
      data[i + 3] = 255;
    }
  const tex = new T.DataTexture(data, size, size, T.RGBAFormat);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.needsUpdate = true;
  mat.bumpMap = tex;
  mat.bumpScale = family === 'stone' ? 0.75 : 0.12;
  mat.roughnessMap = tex;
  if (metal) mat.roughness = 0.72;
  return mat;
}

// A small environment map supplies cool skylight and a warm horizon to reflective
// surfaces even when their owner turns away from the directional key light.
export function skyReflection() {
  const w = 128,
    h = 64,
    pixels = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const alt = (y / h - 0.5) * Math.PI,
        az = (x / w) * Math.PI * 2;
      const horizon = Math.exp(-Math.pow((alt - 0.1) / 0.2, 2));
      const sun = Math.exp(-Math.pow((alt - 0.68) / 0.27, 2) - Math.pow((az - 2.5) / 0.55, 2));
      const sky = Math.max(0, Math.sin(alt)),
        base = alt >= 0 ? 105 : 49;
      const i = (y * w + x) * 4;
      pixels.set(
        [
          Math.min(255, base + sky * 35 + horizon * 80 + sun * 110),
          Math.min(255, base + sky * 59 + horizon * 62 + sun * 100),
          Math.min(255, base + sky * 98 + horizon * 46 + sun * 71),
          255,
        ],
        i,
      );
    }
  const texture = new T.DataTexture(pixels, w, h, T.RGBAFormat);
  texture.mapping = T.EquirectangularReflectionMapping;
  texture.colorSpace = T.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
