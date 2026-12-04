import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CollisionWorld, Collider, NavKind } from './Collision';
import { Tex } from './Textures';
import type { Game } from './Game';
import type { Interactable } from './Interaction';

/* ================================================================== */
/*  Light pool – many "virtual" lights, a few real ones near focus.   */
/* ================================================================== */

export interface VLight {
  pos: THREE.Vector3;
  color: THREE.Color;
  base: number;
  distance: number;
  area: number;
  flicker: number;
  on: boolean;
  fixture?: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
  fixtureBase?: number;
  // runtime
  level: number;
  phase: number;
  blackout: number;
  current: number;
}

export class LightPool {
  real: THREE.PointLight[] = [];
  virtual: VLight[] = [];
  areaPower: number[] = [1, 1, 1, 1, 1, 1, 1];
  private scored: { v: VLight; s: number }[] = [];

  constructor(private scene: THREE.Scene, count: number) { this.setCount(count); }

  setCount(count: number): void {
    for (const l of this.real) this.scene.remove(l);
    this.real = [];
    for (let i = 0; i < count; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 10, 1.6);
      l.castShadow = false;
      this.scene.add(l);
      this.real.push(l);
    }
  }

  add(v: Omit<VLight, 'level' | 'phase' | 'blackout' | 'current'>): VLight {
    const full: VLight = { ...v, level: v.on ? 1 : 0, phase: Math.random() * 100, blackout: 0, current: 0 };
    this.virtual.push(full);
    return full;
  }

  update(focus: THREE.Vector3, dt: number, t: number): void {
    this.scored.length = 0;
    for (const v of this.virtual) {
      const target = v.on ? this.areaPower[v.area] ?? 1 : 0;
      v.level += (target - v.level) * Math.min(1, dt * 8);
      let f = 1;
      if (v.flicker > 0 && v.level > 0.01) {
        v.phase += dt;
        if (v.blackout > 0) { v.blackout -= dt; f = 0.04; }
        else if (Math.random() < dt * v.flicker * 0.9) v.blackout = 0.05 + Math.random() * 0.35 * v.flicker;
        else f = 0.82 + 0.18 * Math.sin(v.phase * 23) * Math.sin(v.phase * 7.3);
      }
      v.current = v.base * v.level * f;
      if (v.fixture) {
        const fb = v.fixtureBase ?? 1;
        if ((v.fixture as THREE.MeshStandardMaterial).isMeshStandardMaterial) (v.fixture as THREE.MeshStandardMaterial).emissiveIntensity = fb * v.level * f;
        else (v.fixture as THREE.MeshBasicMaterial).color.setScalar(0.08 + 0.92 * v.level * f);
      }
      if (v.current <= 0.001) continue;
      const d = v.pos.distanceTo(focus);
      if (d > v.distance + 16) continue;
      this.scored.push({ v, s: v.current * v.distance / (1 + d * d * 0.08) });
    }
    this.scored.sort((a, b) => b.s - a.s);
    for (let i = 0; i < this.real.length; i++) {
      const l = this.real[i];
      const e = this.scored[i];
      if (e) {
        l.position.copy(e.v.pos);
        l.color.copy(e.v.color);
        l.distance = e.v.distance;
        // fade lights in/out of the pool smoothly by rank
        const rankFade = i >= this.real.length - 1 ? 0.6 : 1;
        l.intensity = e.v.current * rankFade;
      } else l.intensity = 0;
    }
  }
}

/* ================================================================== */
/*  Doors                                                              */
/* ================================================================== */

export type DoorKind = 'swing' | 'shutter' | 'slide';

export class Door {
  pivot = new THREE.Group();
  open = false;
  progress = 0;
  private speed: number;

  constructor(
    public id: string,
    public kind: DoorKind,
    private world: CollisionWorld,
    public collider: Collider,
    /** the object that moves (hinge for swing doors) */
    private moving: THREE.Object3D,
    public width: number,
    public height: number,
    private openAngle = -1.75,
  ) {
    this.speed = kind === 'shutter' ? 0.35 : kind === 'slide' ? 0.22 : 1.4;
  }

  setOpen(open: boolean, instant = false): void {
    this.open = open;
    if (instant) { this.progress = open ? 1 : 0; this.apply(); }
    this.world.setEnabled(this.collider, !open);
  }

  update(dt: number): void {
    const target = this.open ? 1 : 0;
    if (this.progress === target) return;
    const d = Math.sign(target - this.progress) * this.speed * dt;
    this.progress = Math.abs(target - this.progress) <= Math.abs(d) ? target : this.progress + d;
    this.apply();
  }

  private apply(): void {
    const p = this.progress;
    const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    if (this.kind === 'swing') this.moving.rotation.y = this.openAngle * e;
    else if (this.kind === 'shutter') { this.moving.position.y = this.height * 0.92 * e; this.moving.scale.y = 1 - 0.88 * e; }
    else this.moving.position.x = this.width * 0.98 * e;
  }
}

/* ================================================================== */
/*  Pickups                                                            */
/* ================================================================== */

export interface Pickup {
  id: string;
  item: string;
  count: number;
  obj: THREE.Object3D;
  sparkle: THREE.Sprite;
  taken: boolean;
  interact: Interactable;
}

/* ================================================================== */
/*  Area & build context                                               */
/* ================================================================== */

export interface Area {
  id: number;
  name: string;
  en: string;
  zones: THREE.Box3[];
  group: THREE.Group;
  neighbors: number[];
  update?: (dt: number, t: number) => void;
}

interface BoxOpts {
  collide?: boolean | NavKind;
  cast?: boolean;
  receive?: boolean;
  dynamic?: boolean;
  uv?: number;
  parent?: THREE.Object3D;
  rotY?: number;
}

export function boxGeo(w: number, h: number, d: number, uvScale = 0): THREE.BoxGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  if (uvScale > 0) {
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) {
      for (let k = 0; k < 4; k++) {
        const i = f * 4 + k;
        uv.setXY(i, uv.getX(i) * dims[f][0] * uvScale, uv.getY(i) * dims[f][1] * uvScale);
      }
    }
    uv.needsUpdate = true;
  }
  return g;
}

export type MatKey = string;

export class BuildCtx {
  area!: Area;
  private statics = new Map<THREE.Material, THREE.Mesh[]>();
  mats = new Map<string, THREE.Material>();
  pickups: Pickup[] = [];
  doors = new Map<string, Door>();

  constructor(
    public game: Game,
    public scene: THREE.Scene,
    public col: CollisionWorld,
    public lights: LightPool,
  ) {}

  get group(): THREE.Group { return this.area.group; }

  mat(key: string, make: () => THREE.Material): THREE.Material {
    let m = this.mats.get(key);
    if (!m) { m = make(); this.mats.set(key, m); }
    return m;
  }

  std(key: string, color: number | string, rough = 0.85, map?: THREE.Texture | null, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
    return this.mat(key, () => new THREE.MeshStandardMaterial({ color, roughness: rough, map: map ?? null, ...extra })) as THREE.MeshStandardMaterial;
  }

  /** box with bottom at y */
  box(x: number, y: number, z: number, w: number, h: number, d: number, mat: THREE.Material, o: BoxOpts = {}): THREE.Mesh {
    const m = new THREE.Mesh(boxGeo(w, h, d, o.uv ?? 0), mat);
    m.position.set(x, y + h / 2, z);
    if (o.rotY) m.rotation.y = o.rotY;
    m.castShadow = o.cast ?? true;
    m.receiveShadow = o.receive ?? true;
    (o.parent ?? this.group).add(m);
    const collide = o.collide ?? false;
    if (collide) {
      const nav: NavKind = collide === true ? 'solid' : collide;
      if (o.rotY && Math.abs(Math.sin(o.rotY)) > 0.5) this.col.addBox(x, y + h / 2, z, d, h, w, nav);
      else this.col.addBox(x, y + h / 2, z, w, h, d, nav);
    }
    if (!o.dynamic && !o.parent) this.markStatic(m);
    return m;
  }

  /** register a mesh (already in this.group) for static merging */
  markStatic(m: THREE.Mesh): void {
    const arr = this.statics.get(m.material as THREE.Material) ?? [];
    arr.push(m);
    this.statics.set(m.material as THREE.Material, arr);
  }

  /** add an arbitrary mesh; static by default */
  add(obj: THREE.Object3D, x: number, y: number, z: number, rotY = 0, isStatic = true): THREE.Object3D {
    obj.position.set(x, y, z);
    obj.rotation.y = rotY;
    this.group.add(obj);
    if (isStatic) {
      obj.updateMatrixWorld(true);
      obj.traverse((c) => { if ((c as THREE.Mesh).isMesh && !(c as THREE.InstancedMesh).isInstancedMesh) this.staticsDeep.push(c as THREE.Mesh); });
    }
    return obj;
  }
  private staticsDeep: THREE.Mesh[] = [];

  collider(x: number, y: number, z: number, w: number, h: number, d: number, nav: NavKind = 'solid'): Collider {
    return this.col.addBox(x, y + h / 2, z, w, h, d, nav);
  }

  light(x: number, y: number, z: number, color: number, intensity: number, distance: number, flicker = 0, fixture = true, on = true): VLight {
    let fixtureMat: THREE.MeshStandardMaterial | undefined;
    if (fixture) {
      fixtureMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: color, emissiveIntensity: 1.5, roughness: 0.5 });
      const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 0.12, 14), fixtureMat);
      bulb.position.set(x, y + 0.1, z);
      this.group.add(bulb);
    }
    return this.lights.add({ pos: new THREE.Vector3(x, y, z), color: new THREE.Color(color), base: intensity, distance, area: this.area.id, flicker, on, fixture: fixtureMat, fixtureBase: 1.5 });
  }

  /**
   * Room shell: floor, ceiling and four walls (inside the bounds) with openings.
   * openings: side -> [{c: center along wall, w: width, h: height}]
   */
  room(x0: number, z0: number, x1: number, z1: number, y: number, height: number,
    m: { floor: THREE.Material; wall: THREE.Material; ceil: THREE.Material; uvFloor?: number; uvWall?: number },
    openings: Partial<Record<'N' | 'S' | 'E' | 'W', { c: number; w: number; h: number }[]>> = {}): void {
    const t = 0.3;
    const w = x1 - x0, d = z1 - z0;
    // floor slab (walkable) – top at y
    this.box((x0 + x1) / 2, y - 0.3, (z0 + z1) / 2, w, 0.3, d, m.floor, { collide: 'floor', uv: m.uvFloor ?? 0.5, cast: false });
    // ceiling
    this.box((x0 + x1) / 2, y + height, (z0 + z1) / 2, w, 0.3, d, m.ceil, { collide: 'none', uv: 0.3, cast: false });
    const wall = (side: 'N' | 'S' | 'E' | 'W') => {
      const along = side === 'N' || side === 'S';
      const a0 = along ? x0 : z0, a1 = along ? x1 : z1;
      const fixed = side === 'N' ? z0 + t / 2 : side === 'S' ? z1 - t / 2 : side === 'W' ? x0 + t / 2 : x1 - t / 2;
      const ops = (openings[side] ?? []).slice().sort((p, q) => p.c - q.c);
      let cur = a0;
      const seg = (s: number, e: number, yb: number, hh: number) => {
        if (e - s < 0.01 || hh < 0.01) return;
        const c = (s + e) / 2;
        if (along) this.box(c, yb, fixed, e - s, hh, t, m.wall, { collide: true, uv: m.uvWall ?? 0.4, cast: false });
        else this.box(fixed, yb, c, t, hh, e - s, m.wall, { collide: true, uv: m.uvWall ?? 0.4, cast: false });
      };
      for (const o of ops) {
        seg(cur, o.c - o.w / 2, y, height);
        seg(o.c - o.w / 2, o.c + o.w / 2, y + o.h, height - o.h);
        cur = o.c + o.w / 2;
      }
      seg(cur, a1, y, height);
    };
    wall('N'); wall('S'); wall('E'); wall('W');
    // skirting board strip for detail
    const skirt = this.std('skirt', 0x3a3a40, 0.6);
    this.box((x0 + x1) / 2, y, z0 + t + 0.02, w - 2 * t, 0.15, 0.04, skirt, { cast: false });
    this.box((x0 + x1) / 2, y, z1 - t - 0.02, w - 2 * t, 0.15, 0.04, skirt, { cast: false });
  }

  /** doorway frame trim */
  frame(x: number, y: number, z: number, w: number, h: number, axis: 'x' | 'z', color = 0xf2c14e): void {
    const m = this.std('frame' + color, color, 0.5);
    if (axis === 'x') {
      this.box(x - w / 2 - 0.1, y, z, 0.2, h + 0.15, 0.7, m);
      this.box(x + w / 2 + 0.1, y, z, 0.2, h + 0.15, 0.7, m);
      this.box(x, y + h, z, w + 0.4, 0.2, 0.7, m);
    } else {
      this.box(x, y, z - w / 2 - 0.1, 0.7, h + 0.15, 0.2, m);
      this.box(x, y, z + w / 2 + 0.1, 0.7, h + 0.15, 0.2, m);
      this.box(x, y + h, z, 0.7, 0.2, w + 0.4, m);
    }
  }

  door(id: string, kind: DoorKind, x: number, y: number, z: number, w: number, h: number, axis: 'x' | 'z', mat: THREE.Material, openAngle?: number): Door {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    if (axis === 'z') pivot.rotation.y = Math.PI / 2;
    let moving: THREE.Object3D;
    if (kind === 'swing') {
      const hinge = new THREE.Group();
      hinge.position.x = -w / 2;
      pivot.add(hinge);
      const p = new THREE.Mesh(boxGeo(w - 0.05, h - 0.05, 0.08), mat);
      p.position.set(w / 2, h / 2, 0);
      p.castShadow = true;
      hinge.add(p);
      const knobMat = this.std('knob', 0xc9b070, 0.3, null, { metalness: 0.8 });
      for (const zz of [0.08, -0.08]) {
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), knobMat);
        knob.position.set(w - 0.25, 1.0, zz);
        hinge.add(knob);
      }
      const winMat = this.std('doorwin', 0x0c1616, 0.1, null, { metalness: 0.6 });
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 0.1), winMat);
      win.position.set(w / 2, 1.5, 0);
      hinge.add(win);
      moving = hinge;
    } else if (kind === 'shutter') {
      const inner = new THREE.Group();
      const p = new THREE.Mesh(boxGeo(w, h, 0.12), mat);
      p.position.y = h / 2;
      p.castShadow = true;
      inner.add(p);
      pivot.add(inner);
      moving = inner;
    } else {
      const p = new THREE.Mesh(boxGeo(w, h, 0.25), mat);
      p.position.y = h / 2;
      p.castShadow = true;
      const inner = new THREE.Group();
      inner.add(p);
      pivot.add(inner);
      moving = inner;
    }
    const col = this.col.addBox(x, y + h / 2, z, axis === 'x' ? w : 0.4, h, axis === 'x' ? 0.4 : w, 'solid', 'door:' + id);
    const door = new Door(id, kind, this.col, col, moving, w, h, openAngle);
    door.pivot = pivot;
    this.group.add(pivot);
    this.doors.set(id, door);
    return door;
  }

  /** item pickup with sparkle */
  pickup(id: string, item: string, x: number, y: number, z: number, obj: THREE.Object3D, opts: { count?: number; label?: string; onTake?: () => void; radius?: number } = {}): Pickup {
    obj.position.set(x, y, z);
    this.group.add(obj);
    obj.traverse((c) => { if ((c as THREE.Mesh).isMesh) (c as THREE.Mesh).castShadow = true; });
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: Tex.glow(), color: 0x9ff7ea, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
    sp.scale.setScalar(0.5);
    sp.position.set(x, y + 0.15, z);
    this.group.add(sp);
    const p: Pickup = {
      id, item, count: opts.count ?? 1, obj, sparkle: sp, taken: false,
      interact: {
        id: 'pickup:' + id,
        pos: new THREE.Vector3(x, y, z),
        radius: opts.radius ?? 1.7,
        label: () => opts.label ?? '줍기',
        enabled: () => !p.taken,
        use: () => {
          p.taken = true;
          obj.visible = false; sp.visible = false;
          this.game.state.flags.add('took:' + id);
          this.game.giveItem(item, p.count);
          opts.onTake?.();
        },
      },
    };
    this.game.interaction.add(p.interact);
    this.pickups.push(p);
    return p;
  }

  /** generic interactable */
  interact(i: Interactable): Interactable {
    this.game.interaction.add(i);
    return i;
  }

  /** merge all static meshes of the current area per material */
  finalizeArea(): void {
    this.group.updateMatrixWorld(true);
    for (const m of this.staticsDeep) this.markStatic(m);
    this.staticsDeep = [];
    for (const [mat, meshes] of this.statics) {
      if (meshes.length < 2) continue;
      const geos: THREE.BufferGeometry[] = [];
      let anyNonIndexed = false;
      for (const m of meshes) {
        if (!m.geometry.index) anyNonIndexed = true;
      }
      for (const m of meshes) {
        m.updateMatrixWorld(true);
        let g = m.geometry.clone().applyMatrix4(m.matrixWorld);
        if (anyNonIndexed && g.index) g = g.toNonIndexed();
        for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
        if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
        g.morphAttributes = {};
        g.clearGroups();
        geos.push(g);
      }
      const merged = mergeGeometries(geos, false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const cast = meshes.some((m) => m.castShadow);
      const recv = meshes.some((m) => m.receiveShadow);
      for (const m of meshes) { m.parent?.remove(m); m.geometry.dispose(); }
      for (const g of geos) g.dispose();
      const mm = new THREE.Mesh(merged, mat);
      mm.castShadow = cast;
      mm.receiveShadow = recv;
      mm.matrixAutoUpdate = false;
      this.group.add(mm);
    }
    this.statics.clear();
  }
}

/** Build an instanced field of balls in a rectangle */
export function ballField(x0: number, z0: number, x1: number, z1: number, y: number, count: number, radius = 0.11): THREE.InstancedMesh {
  const geo = new THREE.SphereGeometry(radius, 10, 7);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.0 });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const cols = [0xe94b5a, 0xf2c14e, 0x3cb4e5, 0x6ccf6a, 0xf28fc0, 0xffffff, 0x9a6ee8];
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  const base: Float32Array = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const x = x0 + Math.random() * (x1 - x0);
    const z = z0 + Math.random() * (z1 - z0);
    const yy = y + Math.random() * radius * 2.2;
    base[i * 3] = x; base[i * 3 + 1] = yy; base[i * 3 + 2] = z;
    m.makeTranslation(x, yy, z);
    mesh.setMatrixAt(i, m);
    c.setHex(cols[(Math.random() * cols.length) | 0]).multiplyScalar(0.55 + Math.random() * 0.35);
    mesh.setColorAt(i, c);
  }
  mesh.userData.base = base;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}
