import * as THREE from 'three';
import { CollisionWorld, Collider } from './Collision';

export const GRAVITY = 22;
export const STEP_HEIGHT = 0.45;

export interface Body {
  /** feet position */
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  radius: number;
  height: number;
  grounded: boolean;
  /** visual offset that smooths step-ups (decays to 0) */
  stepOffset: number;
  /** last landing impact speed (for sounds) */
  landImpact: number;
}

export function createBody(x: number, y: number, z: number, radius = 0.33, height = 1.7): Body {
  return {
    pos: new THREE.Vector3(x, y, z),
    vel: new THREE.Vector3(),
    radius,
    height,
    grounded: false,
    stepOffset: 0,
    landImpact: 0,
  };
}

/** Simple capsule-vs-AABB character physics. */
export class Physics {
  private list: Collider[] = [];
  constructor(public world: CollisionWorld) {}

  private resolveHorizontal(b: Body): void {
    const r = b.radius;
    const stepTop = b.pos.y + (b.grounded ? STEP_HEIGHT : 0.08);
    for (let iter = 0; iter < 3; iter++) {
      const list = this.world.query(b.pos.x - r, b.pos.z - r, b.pos.x + r, b.pos.z + r, this.list);
      let moved = false;
      for (const c of list) {
        if (c.max.y <= stepTop) continue; // can step on it / below feet
        if (c.min.y >= b.pos.y + b.height) continue; // above head
        // closest point
        const cx = Math.max(c.min.x, Math.min(b.pos.x, c.max.x));
        const cz = Math.max(c.min.z, Math.min(b.pos.z, c.max.z));
        let dx = b.pos.x - cx, dz = b.pos.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          const push = r - d;
          b.pos.x += (dx / d) * push;
          b.pos.z += (dz / d) * push;
          // remove velocity into the wall
          const nx = dx / d, nz = dz / d;
          const vn = b.vel.x * nx + b.vel.z * nz;
          if (vn < 0) { b.vel.x -= vn * nx; b.vel.z -= vn * nz; }
        } else {
          // center inside box: push out along smallest axis
          const pl = b.pos.x - c.min.x, pr = c.max.x - b.pos.x;
          const pb = b.pos.z - c.min.z, pf = c.max.z - b.pos.z;
          const m = Math.min(pl, pr, pb, pf);
          if (m === pl) b.pos.x = c.min.x - r;
          else if (m === pr) b.pos.x = c.max.x + r;
          else if (m === pb) b.pos.z = c.min.z - r;
          else b.pos.z = c.max.z + r;
          dx = dz = 0;
        }
        moved = true;
      }
      if (!moved) break;
    }
  }

  /** highest surface under the body whose top is <= maxTop */
  groundHeight(x: number, z: number, r: number, maxTop: number): number {
    const rr = r * 0.75;
    const list = this.world.query(x - rr, z - rr, x + rr, z + rr, this.list);
    let best = -1000;
    for (const c of list) {
      if (c.max.y > maxTop) continue;
      if (c.max.x < x - rr || c.min.x > x + rr || c.max.z < z - rr || c.min.z > z + rr) continue;
      if (c.max.y > best) best = c.max.y;
    }
    return best;
  }

  /** lowest ceiling above y within the body circle */
  ceilingHeight(x: number, z: number, r: number, fromY: number): number {
    const rr = r * 0.8;
    const list = this.world.query(x - rr, z - rr, x + rr, z + rr, this.list);
    let best = 1000;
    for (const c of list) {
      if (c.min.y < fromY) continue;
      if (c.max.x < x - rr || c.min.x > x + rr || c.max.z < z - rr || c.min.z > z + rr) continue;
      if (c.min.y < best) best = c.min.y;
    }
    return best;
  }

  canStand(b: Body, height: number): boolean {
    const ceil = this.ceilingHeight(b.pos.x, b.pos.z, b.radius, b.pos.y + 0.3);
    return ceil >= b.pos.y + height;
  }

  step(b: Body, dt: number): void {
    // ---- horizontal (sub-stepped)
    const dist = Math.hypot(b.vel.x, b.vel.z) * dt;
    const n = Math.max(1, Math.ceil(dist / (b.radius * 0.5)));
    const sdt = dt / n;
    for (let i = 0; i < n; i++) {
      b.pos.x += b.vel.x * sdt;
      b.pos.z += b.vel.z * sdt;
      this.resolveHorizontal(b);
    }

    // ---- vertical
    const wasGrounded = b.grounded;
    b.vel.y -= GRAVITY * dt;
    if (b.vel.y < -30) b.vel.y = -30;
    let newY = b.pos.y + b.vel.y * dt;

    if (b.vel.y > 0) {
      const ceil = this.ceilingHeight(b.pos.x, b.pos.z, b.radius, b.pos.y + b.height - 0.25);
      if (newY + b.height > ceil) { newY = ceil - b.height; b.vel.y = 0; }
    }

    const maxTop = b.pos.y + (wasGrounded ? STEP_HEIGHT : 0.12);
    const ground = this.groundHeight(b.pos.x, b.pos.z, b.radius, Math.max(maxTop, newY + 0.01));
    b.landImpact = 0;
    if (b.vel.y <= 0 && newY <= ground) {
      if (!wasGrounded) b.landImpact = -b.vel.y;
      if (wasGrounded && ground > b.pos.y + 0.02) b.stepOffset -= ground - b.pos.y;
      b.pos.y = ground;
      b.vel.y = 0;
      b.grounded = true;
    } else if (wasGrounded && b.vel.y <= 0 && ground > -999 && b.pos.y - ground <= STEP_HEIGHT + 0.05) {
      // walking down stairs: stick to ground
      b.stepOffset += b.pos.y - ground;
      b.pos.y = ground;
      b.vel.y = 0;
      b.grounded = true;
    } else {
      b.pos.y = newY;
      b.grounded = false;
    }
    if (b.pos.y < -40) { b.pos.y = 2; b.vel.y = 0; }
    b.stepOffset *= Math.exp(-dt * 14);
    if (Math.abs(b.stepOffset) < 0.001) b.stepOffset = 0;
  }
}
