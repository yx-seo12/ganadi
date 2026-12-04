import * as THREE from 'three';

/**
 * nav:
 *  - 'floor'  : walkable surface for monster navigation (floor slabs, stairs)
 *  - 'solid'  : obstacle (blocks the nav grid if it intersects body height)
 *  - 'none'   : collides with the player but is ignored by navigation
 */
export type NavKind = 'floor' | 'solid' | 'none';

export interface Collider {
  min: THREE.Vector3;
  max: THREE.Vector3;
  nav: NavKind;
  enabled: boolean;
  tag?: string;
  /** used to dedupe queries */
  _stamp: number;
}

const CELL = 4;

/** Static axis aligned box world with a uniform spatial hash. */
export class CollisionWorld {
  colliders: Collider[] = [];
  private grid = new Map<number, Collider[]>();
  private stamp = 1;
  version = 0;

  private key(ix: number, iz: number): number {
    return (ix + 2048) * 4096 + (iz + 2048);
  }

  add(min: THREE.Vector3, max: THREE.Vector3, nav: NavKind = 'solid', tag?: string): Collider {
    const c: Collider = {
      min: min.clone(),
      max: max.clone(),
      nav,
      enabled: true,
      tag,
      _stamp: 0,
    };
    this.colliders.push(c);
    const x0 = Math.floor(c.min.x / CELL), x1 = Math.floor(c.max.x / CELL);
    const z0 = Math.floor(c.min.z / CELL), z1 = Math.floor(c.max.z / CELL);
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const k = this.key(ix, iz);
        let arr = this.grid.get(k);
        if (!arr) { arr = []; this.grid.set(k, arr); }
        arr.push(c);
      }
    }
    this.version++;
    return c;
  }

  /** add box by center + size */
  addBox(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, nav: NavKind = 'solid', tag?: string): Collider {
    return this.add(
      new THREE.Vector3(cx - sx / 2, cy - sy / 2, cz - sz / 2),
      new THREE.Vector3(cx + sx / 2, cy + sy / 2, cz + sz / 2),
      nav, tag,
    );
  }

  setEnabled(c: Collider, on: boolean): void {
    if (c.enabled !== on) { c.enabled = on; this.version++; }
  }

  query(minX: number, minZ: number, maxX: number, maxZ: number, out: Collider[] = []): Collider[] {
    out.length = 0;
    const s = ++this.stamp;
    const x0 = Math.floor(minX / CELL), x1 = Math.floor(maxX / CELL);
    const z0 = Math.floor(minZ / CELL), z1 = Math.floor(maxZ / CELL);
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const arr = this.grid.get(this.key(ix, iz));
        if (!arr) continue;
        for (const c of arr) {
          if (c._stamp === s || !c.enabled) continue;
          c._stamp = s;
          if (c.max.x < minX || c.min.x > maxX || c.max.z < minZ || c.min.z > maxZ) continue;
          out.push(c);
        }
      }
    }
    return out;
  }

  private tmp: Collider[] = [];

  /**
   * Ray cast against all enabled colliders. Returns hit distance or Infinity.
   * `skip` optionally ignores colliders by predicate.
   */
  raycast(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number, skip?: (c: Collider) => boolean): number {
    const ex = origin.x + dir.x * maxDist;
    const ez = origin.z + dir.z * maxDist;
    const list = this.query(Math.min(origin.x, ex), Math.min(origin.z, ez), Math.max(origin.x, ex), Math.max(origin.z, ez), this.tmp);
    let best = maxDist;
    let hit = false;
    for (const c of list) {
      if (skip && skip(c)) continue;
      const t = rayAABB(origin, dir, c.min, c.max);
      if (t >= 0 && t < best) { best = t; hit = true; }
    }
    return hit ? best : Infinity;
  }

  /** true if line segment a->b is unobstructed */
  lineOfSight(a: THREE.Vector3, b: THREE.Vector3): boolean {
    const d = _v.subVectors(b, a);
    const len = d.length();
    if (len < 1e-4) return true;
    d.divideScalar(len);
    return this.raycast(a, d, len - 0.05) === Infinity;
  }
}

const _v = new THREE.Vector3();

/** slab test. returns entry distance (0 if inside) or -1 */
export function rayAABB(o: THREE.Vector3, d: THREE.Vector3, mn: THREE.Vector3, mx: THREE.Vector3): number {
  let tmin = -Infinity, tmax = Infinity;
  for (let i = 0; i < 3; i++) {
    const oi = i === 0 ? o.x : i === 1 ? o.y : o.z;
    const di = i === 0 ? d.x : i === 1 ? d.y : d.z;
    const lo = i === 0 ? mn.x : i === 1 ? mn.y : mn.z;
    const hi = i === 0 ? mx.x : i === 1 ? mx.y : mx.z;
    if (Math.abs(di) < 1e-9) {
      if (oi < lo || oi > hi) return -1;
    } else {
      let t1 = (lo - oi) / di, t2 = (hi - oi) / di;
      if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return -1;
    }
  }
  if (tmax < 0) return -1;
  return Math.max(0, tmin);
}
