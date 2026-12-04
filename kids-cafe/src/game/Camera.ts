import * as THREE from 'three';
import { CollisionWorld } from './Collision';

/** Third person orbit camera with collision, smoothing, shake and chase framing. */
export class ThirdPersonCamera {
  camera: THREE.PerspectiveCamera;
  yaw = Math.PI;
  pitch = 0.28;
  distance = 3.6;
  targetDistance = 3.6;
  minDist = 1.4;
  maxDist = 6.5;
  sensitivity = 1;
  private pivot = new THREE.Vector3();
  private curDist = 3.6;
  private trauma = 0;
  private chaseBlend = 0;
  private time = 0;
  chase = false;
  /** when set, camera is driven externally (cutscenes / hiding) */
  override: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;
  private firstFrame = true;

  constructor(aspect: number, private world: CollisionWorld) {
    this.camera = new THREE.PerspectiveCamera(68, aspect, 0.05, 120);
  }

  addLook(dx: number, dy: number): void {
    const s = 0.0042 * this.sensitivity;
    this.yaw -= dx * s;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy * s, -0.45, 1.25);
  }
  addZoom(z: number): void {
    this.targetDistance = THREE.MathUtils.clamp(this.targetDistance + z * 0.45, this.minDist, this.maxDist);
  }
  shake(amount: number): void { this.trauma = Math.min(1, this.trauma + amount); }
  snap(): void { this.firstFrame = true; }

  forward(out = new THREE.Vector3()): THREE.Vector3 { return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
  right(out = new THREE.Vector3()): THREE.Vector3 { return out.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); }

  update(dt: number, target: THREE.Vector3, eyeHeight: number): void {
    this.time += dt;
    this.chaseBlend += ((this.chase ? 1 : 0) - this.chaseBlend) * Math.min(1, dt * 2.5);
    const cam = this.camera;
    const fov = 68 + this.chaseBlend * 10;
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); }

    if (this.override) {
      cam.position.lerp(this.override.pos, Math.min(1, dt * 6));
      cam.lookAt(this.override.look);
      this.applyShake(dt);
      this.firstFrame = true;
      return;
    }

    const right = this.right(_r);
    const desiredPivot = _p.copy(target);
    desiredPivot.y += eyeHeight;
    desiredPivot.addScaledVector(right, 0.42 * (1 - this.chaseBlend * 0.5));
    if (this.firstFrame) { this.pivot.copy(desiredPivot); }
    else this.pivot.lerp(desiredPivot, 1 - Math.exp(-dt * 12));

    const dist = this.targetDistance * (1 - this.chaseBlend * 0.18);
    const dir = _d.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    // camera collision (several rays to approximate a sphere sweep)
    let allowed = dist;
    const offsets = [[0, 0], [0.18, 0.12], [-0.18, 0.12], [0, -0.15]];
    for (const [ox, oy] of offsets) {
      _o.copy(this.pivot).addScaledVector(right, ox);
      _o.y += oy;
      const hit = this.world.raycast(_o, dir, dist + 0.3);
      if (hit !== Infinity) allowed = Math.min(allowed, hit - 0.3);
    }
    allowed = Math.max(0.35, allowed);
    if (allowed < this.curDist || this.firstFrame) this.curDist = allowed;
    else this.curDist += (allowed - this.curDist) * (1 - Math.exp(-dt * 3));
    this.firstFrame = false;

    cam.position.copy(this.pivot).addScaledVector(dir, this.curDist);
    cam.lookAt(_l.copy(this.pivot).addScaledVector(dir, -2));
    this.applyShake(dt);
  }

  private applyShake(dt: number): void {
    const t = this.time;
    const base = this.chaseBlend * 0.12;
    const s = this.trauma * this.trauma + base * base;
    if (s > 0.0001) {
      this.camera.rotation.z += (Math.sin(t * 37) * 0.6 + Math.sin(t * 59) * 0.4) * 0.06 * s;
      this.camera.rotateX((Math.sin(t * 43 + 1) * 0.5 + Math.sin(t * 71) * 0.5) * 0.05 * s);
      this.camera.rotateY(Math.sin(t * 29 + 2) * 0.04 * s);
    }
    this.trauma = Math.max(0, this.trauma - dt * 1.1);
  }
}
const _r = new THREE.Vector3(), _p = new THREE.Vector3(), _d = new THREE.Vector3(), _o = new THREE.Vector3(), _l = new THREE.Vector3();
