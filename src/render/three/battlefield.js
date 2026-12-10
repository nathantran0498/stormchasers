import * as T from '../../vendor/three/three.module.min.js';
import { LANE_HALF_WIDTH, MAP_CONFIG, lanePoint, WORLD_SIZE } from '../../data/map-config.js';
import { GROUND_Y_SCALE } from '../projection.js';
import { MINION_DRAW_HEIGHT, getChampionDrawHeight } from '../../../assets/sprites/unit-sizes.js';
import { geometry, fort, pose, poseFort, part, teamColor } from './models.js';
import { makeGround, groundHeight } from './terrain.js';
import { unitModel } from './unit-model.js';
import { makeFinish, finishFor, skyReflection } from './finishes.js';
import { battleEffects } from './battle-fx.js';

const elevation = Math.asin(GROUND_Y_SCALE);
const surfaces = new Map();
function pigment(hex) {
  if (!surfaces.has(hex)) surfaces.set(hex, new T.Color(hex));
  return surfaces.get(hex);
}

// Lane-edge ruins, lanterns, outcrops and firs share the ground coordinates of the map.
function scenery() {
  const nodes = [];
  for (let i = 0; i < 58; i++) {
    const p = lanePoint(i / 57),
      side = i % 2 ? 1 : -1;
    const d = ((LANE_HALF_WIDTH + 42 + ((i * 73) % 215)) * side) / Math.SQRT2;
    const root = new T.Group();
    root.position.set(p.x + d, groundHeight(p.x + d, p.y + d), p.y + d);
    if (i % 6 === 0) {
      part(root, 'skirt', '#515954', 0, 9, 0, 68, 18, 64);
      part(root, 'column', '#82857c', 0, 42, 0, 42, 55, 42);
      part(root, 'skirt', '#555e60', 0, 73, 0, 54, 10, 54);
      part(root, 'gem', '#e6b970', 0, 86, 0, 18, 25, 18);
    } else if (i % 3 === 0) {
      for (let k = 0; k < 4; k++) {
        const rock = part(
          root,
          'stone',
          k % 2 ? '#64716b' : '#84867a',
          k * 10,
          9 + k * 2,
          (k % 2) * 14,
          48 - k * 4,
          42 - k * 4,
          38,
        );
        rock.rotation.set(0.2 * k, k, 0.18 * k);
      }
    } else {
      const h = 65 + ((i * 37) % 75);
      part(root, 'column', '#4e493c', 0, h * 0.2, 0, 10, h * 0.4, 10);
      for (let k = 0; k < 3; k++)
        part(
          root,
          'bough',
          ['#29483e', '#355a49', '#496b51'][k],
          0,
          h * (0.35 + 0.21 * k),
          0,
          h * (0.62 - 0.12 * k),
          h * 0.58,
          h * (0.62 - 0.12 * k),
        );
    }
    root.updateMatrixWorld(true);
    nodes.push(root);
  }
  return nodes;
}

export class Battlefield {
  constructor() {
    this.gl = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = T.PCFShadowMap;
    this.gl.setClearColor(0, 0);
    this.scene = new T.Scene();
    this.scene.environment = skyReflection();
    this.view = new T.OrthographicCamera(-1, 1, 1, -1, 1, WORLD_SIZE * 4);
    this.scene.add(new T.HemisphereLight(0xfff6df, 0x8996ae, 1.65));
    const key = new T.DirectionalLight(0xffedce, 2.15);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { near: 1, far: 4800 });
    key.shadow.bias = -0.00045;
    this.key = key;
    this.scene.add(key, key.target);
    const rim = new T.DirectionalLight(0xa7d7ff, 1.15);
    rim.position.set(4, 5, -6);
    this.scene.add(rim);
    this.materials = new Map();
    this.batches = new Map();
    this.rigs = new Map();
    this.launchPoints = new WeakMap();
    this.props = scenery();
    this.tmp = new T.Object3D();
    this.emit = this.emit.bind(this);
  }

  // Batch all visible instances by geometry, including articulated mesh parts.
  append(shape, color, matrix) {
    const family = ['mist', 'glass', 'fluid', 'flare'].includes(shape) ? shape : finishFor(color);
    const batchKey = shape + '/' + family;
    if (!this.materials.has(family)) this.materials.set(family, makeFinish(family));
    let b = this.batches.get(batchKey);
    if (!b || b.used === b.mesh.instanceMatrix.count) {
      const capacity = b ? b.used * 2 : 128;
      const mesh = new T.InstancedMesh(
        geometry[shape] ?? geometry[{ mist: 'oval', fluid: 'oval', glass: 'gem', flare: 'gem' }[shape]],
        this.materials.get(family),
        capacity,
      );
      mesh.frustumCulled = false;
      mesh.castShadow = !this.materials.get(family).transparent;
      mesh.receiveShadow = true;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      if (b) {
        mesh.instanceMatrix.array.set(b.mesh.instanceMatrix.array);
        mesh.setColorAt(0, pigment(color));
        mesh.instanceColor.array.set(b.mesh.instanceColor.array);
        this.scene.remove(b.mesh);
        b.mesh.dispose();
      }
      this.scene.add(mesh);
      b = { used: b?.used ?? 0, mesh };
      this.batches.set(batchKey, b);
    }
    b.mesh.setMatrixAt(b.used, matrix);
    b.mesh.setColorAt(b.used++, pigment(color));
  }
  emit(shape, color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    const o = this.tmp;
    o.position.set(x, y, z);
    o.scale.set(w, h, d);
    o.rotation.set(rx, ry, rz);
    o.updateMatrix();
    this.append(shape, color, o.matrix);
  }
  collect(root) {
    root.traverse((n) => {
      const s = n.userData.surface;
      if (s) this.append(s.shape, s.color, n.matrixWorld);
    });
  }
  render(ctx, world, camera, units, uiState) {
    const w = ctx.canvas.width,
      h = ctx.canvas.height;
    if (this.gl.domElement.width !== w || this.gl.domElement.height !== h) this.gl.setSize(w, h, false);
    Object.assign(this.view, {
      left: -camera.width / (2 * camera.zoom),
      right: camera.width / (2 * camera.zoom),
      top: camera.height / (2 * camera.zoom),
      bottom: -camera.height / (2 * camera.zoom),
    });
    this.view.position.set(camera.x, 4000 * Math.sin(elevation), camera.y + 4000 * Math.cos(elevation));
    this.view.lookAt(camera.x, 0, camera.y);
    this.view.updateProjectionMatrix();
    if (!this.ground) {
      this.ground = makeGround();
      this.scene.add(this.ground);
    }
    const light = this.key;
    light.target.position.set(camera.x, 0, camera.y);
    light.position.set(camera.x - 700, 1700, camera.y + 800);
    const span = Math.max(700, this.view.right + 225, this.view.top / GROUND_Y_SCALE + 200);
    Object.assign(light.shadow.camera, { left: -span, right: span, top: span, bottom: -span });
    light.shadow.camera.updateProjectionMatrix();
    this.batches.forEach((b) => {
      b.used = 0;
    });
    const ring = (x, y, r, color) =>
      this.emit(r > 80 ? 'thinRing' : 'ring', color, x, 1.3, y, 2 * r, 2 * r, 22, -Math.PI / 2);
    for (const [team, f] of Object.entries(MAP_CONFIG.fountains))
      ring(f.x, f.y, f.radius, teamColor(team));
    const player = world.player;
    if (player?.alive) {
      for (const tower of world.structures) {
        if (
          tower.structureKind === 'turret' &&
          tower.alive &&
          tower.team !== player.team &&
          Math.hypot(player.x - tower.x, player.y - tower.y) < tower.attackRange + 260
        )
          ring(
            tower.x,
            tower.y,
            tower.attackRange,
            tower.attackTargetId === player.id ? '#f44b62' : '#b47a79',
          );
      }
      const ab = player.def.abilities[uiState.pendingCastSlot || uiState.hoveredAbilitySlot];
      if (ab) {
        const range = ab.range || ab.radius;
        if (range) ring(player.x, player.y, range, '#79afd0');
        if (uiState.pendingCastSlot && uiState.mouseWorld && ab.radius && ab.targetType === 'point')
          ring(uiState.mouseWorld.x, uiState.mouseWorld.y, ab.radius, '#a4edff');
      }
    }
    const visible = (x, y) =>
      Math.abs(x - camera.x) < this.view.right + 180 &&
      Math.abs(y - camera.y) < (this.view.top + 225) / GROUND_Y_SCALE;
    for (const prop of this.props) if (visible(prop.position.x, prop.position.z)) this.collect(prop);
    const visibleUnits = new Set(units);
    for (const [unit, rig] of this.rigs) {
      if (visibleUnits.has(unit)) continue;
      rig.root.traverse((n) => {
        if (n.isSkinnedMesh) n.skeleton.dispose();
      });
      this.rigs.delete(unit);
    }
    const unitRoots = [];
    for (const u of units) {
      if (!visible(u.x, u.y)) continue;
      let rig = this.rigs.get(u);
      const structure = u.kind === 'structure';
      if (!rig) {
        rig = structure ? fort(u) : unitModel(u);
        this.rigs.set(u, rig);
      }
      if (structure) poseFort(rig, u, world);
      else
        pose(
          rig,
          u,
          world.elapsedTime,
          u.kind === 'minion' ? MINION_DRAW_HEIGHT : getChampionDrawHeight(u.championId),
        );
      if (!structure && u.kind === 'champion' && u.alive)
        this.emit(
          'ring',
          teamColor(u.team),
          u.x,
          1,
          u.y,
          2 * u.radius + 8,
          2 * u.radius + 8,
          22,
          -Math.PI / 2,
        );
      if (u.id === world.selectedTargetId) ring(u.x, u.y, u.radius + 9, '#ffe197');
      rig.root.updateMatrixWorld(true);
      this.collect(rig.root);
      if (!structure) {
        this.scene.add(rig.root);
        unitRoots.push(rig.root);
      }
    }
    battleEffects(world, this.emit, (p, owner) => {
      let start = this.launchPoints.get(p);
      const rig = this.rigs.get(owner);
      if (!start && rig?.muzzle) {
        start = rig.muzzle.getWorldPosition(new T.Vector3());
        this.launchPoints.set(p, start);
      }
      return start;
    });
    this.batches.forEach(({ mesh, used }) => {
      mesh.count = used;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    });
    this.gl.render(this.scene, this.view);
    for (const root of unitRoots) this.scene.remove(root);
    ctx.save();
    ctx.resetTransform();
    ctx.drawImage(this.gl.domElement, 0, 0);
    ctx.restore();
  }
}
