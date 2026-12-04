import * as THREE from 'three';
import { CollisionWorld } from './Collision';

const NO_FLOOR = -999;

/**
 * 2.5D navigation grid built from the collision world.
 * Each cell stores a floor height; cells are blocked when an obstacle
 * intersects the agent body volume above that floor.
 */
export class NavGrid {
  readonly cell = 0.5;
  readonly w: number;
  readonly h: number;
  height: Float32Array;
  blocked: Uint8Array;
  private builtVersion = -1;

  constructor(
    private world: CollisionWorld,
    readonly minX: number,
    readonly minZ: number,
    maxX: number,
    maxZ: number,
    readonly agentRadius = 0.4,
    readonly agentHeight = 1.9,
  ) {
    this.w = Math.ceil((maxX - minX) / this.cell);
    this.h = Math.ceil((maxZ - minZ) / this.cell);
    this.height = new Float32Array(this.w * this.h);
    this.blocked = new Uint8Array(this.w * this.h);
  }

  rebuildIfNeeded(): void {
    if (this.builtVersion !== this.world.version) this.rebuild();
  }

  rebuild(): void {
    this.builtVersion = this.world.version;
    this.height.fill(NO_FLOOR);
    this.blocked.fill(0);
    const cs = this.cell;
    // pass 1: floors
    for (const c of this.world.colliders) {
      if (!c.enabled || c.nav !== 'floor') continue;
      const x0 = Math.max(0, Math.floor((c.min.x - this.minX) / cs));
      const x1 = Math.min(this.w - 1, Math.floor((c.max.x - this.minX - 0.001) / cs));
      const z0 = Math.max(0, Math.floor((c.min.z - this.minZ) / cs));
      const z1 = Math.min(this.h - 1, Math.floor((c.max.z - this.minZ - 0.001) / cs));
      for (let ix = x0; ix <= x1; ix++) {
        for (let iz = z0; iz <= z1; iz++) {
          // cell center must lie inside the floor box
          const cx = this.minX + (ix + 0.5) * cs, cz = this.minZ + (iz + 0.5) * cs;
          if (cx < c.min.x || cx > c.max.x || cz < c.min.z || cz > c.max.z) continue;
          const i = iz * this.w + ix;
          if (c.max.y > this.height[i]) this.height[i] = c.max.y;
        }
      }
    }
    // pass 2: obstacles
    const r = this.agentRadius;
    for (const c of this.world.colliders) {
      if (!c.enabled || c.nav !== 'solid') continue;
      const x0 = Math.max(0, Math.floor((c.min.x - r - this.minX) / cs));
      const x1 = Math.min(this.w - 1, Math.floor((c.max.x + r - this.minX) / cs));
      const z0 = Math.max(0, Math.floor((c.min.z - r - this.minZ) / cs));
      const z1 = Math.min(this.h - 1, Math.floor((c.max.z + r - this.minZ) / cs));
      for (let ix = x0; ix <= x1; ix++) {
        for (let iz = z0; iz <= z1; iz++) {
          const i = iz * this.w + ix;
          const fh = this.height[i];
          if (fh === NO_FLOOR) continue;
          const cx = this.minX + (ix + 0.5) * cs, cz = this.minZ + (iz + 0.5) * cs;
          const qx = Math.max(c.min.x, Math.min(cx, c.max.x));
          const qz = Math.max(c.min.z, Math.min(cz, c.max.z));
          if ((qx - cx) ** 2 + (qz - cz) ** 2 > r * r) continue;
          if (c.min.y < fh + this.agentHeight && c.max.y > fh + 0.3) this.blocked[i] = 1;
        }
      }
    }
    for (let i = 0; i < this.height.length; i++) if (this.height[i] === NO_FLOOR) this.blocked[i] = 1;
  }

  toCell(x: number, z: number): [number, number] {
    return [Math.floor((x - this.minX) / this.cell), Math.floor((z - this.minZ) / this.cell)];
  }
  cellCenter(ix: number, iz: number, out = new THREE.Vector3()): THREE.Vector3 {
    const i = iz * this.w + ix;
    return out.set(this.minX + (ix + 0.5) * this.cell, this.height[i], this.minZ + (iz + 0.5) * this.cell);
  }
  inBounds(ix: number, iz: number): boolean {
    return ix >= 0 && iz >= 0 && ix < this.w && iz < this.h;
  }
  walkable(ix: number, iz: number): boolean {
    return this.inBounds(ix, iz) && this.blocked[iz * this.w + ix] === 0;
  }
  heightAt(x: number, z: number): number {
    const [ix, iz] = this.toCell(x, z);
    if (!this.inBounds(ix, iz)) return 0;
    const h = this.height[iz * this.w + ix];
    return h === NO_FLOOR ? 0 : h;
  }
  isWalkableAt(x: number, z: number): boolean {
    const [ix, iz] = this.toCell(x, z);
    return this.walkable(ix, iz);
  }

  /** nearest walkable cell to a point (spiral search) */
  nearestWalkable(x: number, z: number, maxRing = 12, refY?: number): [number, number] | null {
    const [cx, cz] = this.toCell(x, z);
    let best: [number, number] | null = null;
    let bestD = Infinity;
    for (let ring = 0; ring <= maxRing; ring++) {
      for (let dx = -ring; dx <= ring; dx++) {
        for (let dz = -ring; dz <= ring; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
          const ix = cx + dx, iz = cz + dz;
          if (!this.walkable(ix, iz)) continue;
          let d = dx * dx + dz * dz;
          if (refY !== undefined) d += Math.abs(this.height[iz * this.w + ix] - refY) * 20;
          if (d < bestD) { bestD = d; best = [ix, iz]; }
        }
      }
      if (best) return best;
    }
    return null;
  }

  private canStep(a: number, b: number): boolean {
    return Math.abs(this.height[a] - this.height[b]) <= 0.6;
  }

  /** straight walkable line in grid space (for smoothing / direct chase) */
  lineWalkable(ax: number, az: number, bx: number, bz: number): boolean {
    const [x0, z0] = this.toCell(ax, az);
    const [x1, z1] = this.toCell(bx, bz);
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0)) * 2;
    let prev = -1;
    for (let s = 0; s <= steps; s++) {
      const t = steps === 0 ? 0 : s / steps;
      const fx = ax + (bx - ax) * t, fz = az + (bz - az) * t;
      const [ix, iz] = this.toCell(fx, fz);
      if (!this.walkable(ix, iz)) return false;
      const i = iz * this.w + ix;
      if (prev >= 0 && prev !== i && !this.canStep(prev, i)) return false;
      prev = i;
    }
    return true;
  }

  /** A* search. Returns world space waypoints (excluding start) or null. */
  findPath(from: THREE.Vector3, to: THREE.Vector3, maxNodes = 12000): THREE.Vector3[] | null {
    this.rebuildIfNeeded();
    const s = this.nearestWalkable(from.x, from.z, 6, from.y);
    const g = this.nearestWalkable(to.x, to.z, 10, to.y);
    if (!s || !g) return null;
    const W = this.w;
    const start = s[1] * W + s[0];
    const goal = g[1] * W + g[0];
    if (start === goal) return [this.cellCenter(g[0], g[1])];

    const gScore = new Map<number, number>();
    const came = new Map<number, number>();
    const closed = new Set<number>();
    const heap = new MinHeap();
    const hfn = (i: number) => {
      const ix = i % W, iz = (i / W) | 0;
      const dx = Math.abs(ix - g[0]), dz = Math.abs(iz - g[1]);
      return (dx + dz) + (Math.SQRT2 - 2) * Math.min(dx, dz);
    };
    gScore.set(start, 0);
    heap.push(start, hfn(start));
    let expanded = 0;
    const dirs = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
    let found = false;
    let bestNode = start, bestH = hfn(start);
    while (heap.size > 0) {
      const cur = heap.pop();
      if (cur === goal) { found = true; break; }
      if (closed.has(cur)) continue;
      closed.add(cur);
      if (++expanded > maxNodes) break;
      const cx = cur % W, cz = (cur / W) | 0;
      const cg = gScore.get(cur)!;
      for (const [dx, dz, cost] of dirs) {
        const nx = cx + dx, nz = cz + dz;
        if (!this.walkable(nx, nz)) continue;
        if (dx !== 0 && dz !== 0 && (!this.walkable(cx + dx, cz) || !this.walkable(cx, cz + dz))) continue;
        const ni = nz * W + nx;
        if (closed.has(ni) || !this.canStep(cur, ni)) continue;
        const ng = cg + cost;
        if (ng < (gScore.get(ni) ?? Infinity)) {
          gScore.set(ni, ng);
          came.set(ni, cur);
          const hh = hfn(ni);
          if (hh < bestH) { bestH = hh; bestNode = ni; }
          heap.push(ni, ng + hh * 1.05);
        }
      }
    }
    const end = found ? goal : bestNode;
    if (end === start) return null;
    const cells: number[] = [];
    let c: number | undefined = end;
    while (c !== undefined && c !== start) { cells.push(c); c = came.get(c); }
    cells.reverse();
    // smoothing via line of sight (string pulling)
    const pts = cells.map((i) => this.cellCenter(i % W, (i / W) | 0));
    const out: THREE.Vector3[] = [];
    let anchor = from.clone();
    let i = 0;
    while (i < pts.length) {
      let j = pts.length - 1;
      while (j > i && !this.lineWalkable(anchor.x, anchor.z, pts[j].x, pts[j].z)) j--;
      out.push(pts[j]);
      anchor = pts[j];
      i = j + 1;
    }
    return out;
  }

  /** random walkable point near (x,z) within radius, same floor level */
  randomPointNear(x: number, z: number, radius: number, refY: number): THREE.Vector3 | null {
    for (let k = 0; k < 30; k++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * radius;
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      const [ix, iz] = this.toCell(px, pz);
      if (!this.walkable(ix, iz)) continue;
      if (Math.abs(this.height[iz * this.w + ix] - refY) > 1) continue;
      return this.cellCenter(ix, iz);
    }
    return null;
  }
}

class MinHeap {
  private items: number[] = [];
  private pri: number[] = [];
  get size(): number { return this.items.length; }
  push(item: number, p: number): void {
    this.items.push(item); this.pri.push(p);
    let i = this.items.length - 1;
    while (i > 0) {
      const par = (i - 1) >> 1;
      if (this.pri[par] <= this.pri[i]) break;
      this.swap(i, par); i = par;
    }
  }
  pop(): number {
    const top = this.items[0];
    const lastI = this.items.pop()!, lastP = this.pri.pop()!;
    if (this.items.length > 0) {
      this.items[0] = lastI; this.pri[0] = lastP;
      let i = 0;
      const n = this.items.length;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < n && this.pri[l] < this.pri[m]) m = l;
        if (r < n && this.pri[r] < this.pri[m]) m = r;
        if (m === i) break;
        this.swap(i, m); i = m;
      }
    }
    return top;
  }
  private swap(a: number, b: number): void {
    [this.items[a], this.items[b]] = [this.items[b], this.items[a]];
    [this.pri[a], this.pri[b]] = [this.pri[b], this.pri[a]];
  }
}
