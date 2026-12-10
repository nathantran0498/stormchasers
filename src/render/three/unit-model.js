import * as T from '../../vendor/three/three.module.min.js';
import { GLTFLoader } from '../../vendor/three/GLTFLoader.js';
import { clone } from '../../vendor/three/utils/SkeletonUtils.js';
import { part } from './models.js';

const templates = new Map();
const redMaterials = new WeakMap();
let prepared;
export function loadUnitModels() {
  return (prepared ??= Promise.all(
    ['annalita', 'slayther', 'reeva', 'melee', 'caster'].map(async (id) => {
      const url = new URL('../../../assets/models/' + id + '.glb', import.meta.url);
      const { scene } = await new GLTFLoader().loadAsync(url.href);
      scene.traverse((n) => {
        if (n.isMesh) n.material.envMapIntensity = 0.55;
      });
      templates.set(id, scene);
    }),
  ));
}
function equip(hand, id) {
  const weapon = new T.Group();
  hand.add(weapon);
  weapon.rotation.z = 0.12;
  const brass = '#dab471',
    silver = '#bdc7c7';
  if (id === 'melee') {
    part(weapon, 'sword', silver, 0, 14, 3, 16, 30, 26);
    part(weapon, 'box', brass, 0, 1, 2, 12, 2, 5);
  } else if (id === 'slayther') {
    part(weapon, 'column', '#704c37', 0, 7, 0, 2.8, 59, 2.8);
    for (let i = 0; i < 7; i++)
      part(weapon, 'column', i % 2 ? brass : '#443634', 0, 1.8 * i - 9, 0, 3.3, 1.3, 3.3);
    const blade = part(weapon, 'axe', silver, 0, 33, 8, 16, 27, 33);
    blade.rotation.y = 0.53;
    part(weapon, 'gem', brass, 0, 33, 0, 6, 10, 7);
    weapon.rotation.z = -0.32;
  } else if (id === 'reeva') {
    part(weapon, 'bust', '#604833', 0, -1, -2, 4, 9, 5).rotation.x = -0.5;
    part(weapon, 'box', '#534e50', 0, 3, 7, 5, 5, 18);
    part(weapon, 'column', '#806f60', 0, 3, 20, 4, 17, 4).rotation.x = Math.PI / 2;
    part(weapon, 'column', brass, 0, 3, 28, 4.8, 2, 4.8).rotation.x = Math.PI / 2;
    part(weapon, 'column', '#242c31', 0, 3, 29.1, 2.9, 0.32, 2.9).rotation.x = Math.PI / 2;
    part(weapon, 'ring', '#806f60', 0, -0.3, 3.7, 1.5, 6, 8).rotation.y = Math.PI / 2;
    part(weapon, 'box', '#604833', 0, 0.3, 11, 4.7, 2.2, 10);
    part(weapon, 'column', '#637841', 0, 6, 9, 3.5, 8, 3.5).rotation.x = Math.PI / 2;
    for (const z of [5, 13]) part(weapon, 'column', brass, 0, 6, z, 4, 1.4, 4).rotation.x = Math.PI / 2;
  } else {
    part(weapon, 'column', silver, 0, 5, 0, 1.9, 71, 1.9);
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 0.4;
      part(weapon, 'gem', '#97b8df', Math.sin(a) * 2.8, 39, Math.cos(a) * 2.8, 2.7, 10, 2.7);
    }
    part(weapon, 'gem', '#82d9ff', 0, 44, 0, 8, 17, 8);
  }
  const muzzle = new T.Object3D();
  weapon.add(muzzle);
  if (id === 'reeva') muzzle.position.set(0, 3, 28);
  else muzzle.position.set(0, 44, 0);
  return muzzle;
}
export function unitModel(unit) {
  const id = unit.championId ?? unit.minionType;
  const root = clone(templates.get(id));
  const bone = (name) => root.getObjectByName(name);
  const hips = bone('Hips'),
    chest = bone('Chest'),
    head = bone('Head');
  const limbs = [-1, 1].map((side) => {
    const tag = side === 1 ? 'R' : 'L';
    return {
      side,
      leg: bone('Leg' + tag),
      knee: bone('Knee' + tag),
      arm: bone('Arm' + tag),
      elbow: bone('Elbow' + tag),
    };
  });
  const hand = bone('HandR'),
    muzzle = equip(hand, id);
  if (id === 'melee') {
    const shield = part(bone('HandL'), 'gem', '#62778c', -1, 4, 2, 4, 26, 16);
    shield.rotation.y = -0.4;
    part(bone('HandL'), 'gem', unit.team === 'blue' ? '#315d87' : '#913e49', -2, 4, 2, 4, 19, 12);
  }
  root.traverse((n) => {
    if (n.isSkinnedMesh) {
      if (unit.kind === 'minion' && unit.team === 'red') {
        if (!redMaterials.has(n.material)) {
          const m = n.material.clone();
          m.onBeforeCompile = (shader) => {
            shader.fragmentShader = shader.fragmentShader.replace(
              '#include <map_fragment>',
              `#include <map_fragment>
            vec3 c=diffuseColor.rgb;
            float cloth=smoothstep(.002,.045,min(c.b-c.r,c.b-c.g))*smoothstep(.14,.30,(c.b-c.r)/max(.015,c.b));
            diffuseColor.rgb=mix(c,vec3(c.b*1.4,c.r*.73,c.g*.65),cloth);`,
            );
          };
          redMaterials.set(n.material, m);
        }
        n.material = redMaterials.get(n.material);
      }
      n.castShadow = true;
      n.receiveShadow = true;
      n.frustumCulled = false;
    }
  });
  return {
    root,
    hips,
    chest,
    head,
    limbs,
    hand,
    muzzle,
    restHip: hips.position.y,
    restChest: chest.position.y,
    modelHeight: 100,
  };
}
