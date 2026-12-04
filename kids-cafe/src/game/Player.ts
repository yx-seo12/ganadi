import * as THREE from 'three';
import { Body, createBody, Physics } from './Physics';
import { createPlayerModel, HumanoidRig } from './Characters';
import type { Controls } from './Controls';
import type { ThirdPersonCamera } from './Camera';

export interface HideSpot {
  id: string;
  label: string;
  /** where the camera sits while hidden */
  view: THREE.Vector3;
  look: THREE.Vector3;
  /** where the player steps out */
  exit: THREE.Vector3;
}

export const WALK = 2.7;
export const RUN = 5.3;
export const CROUCH = 1.4;
const STAND_H = 1.7;
const CROUCH_H = 1.0;

/** The playable character: movement, animation, flashlight, stamina. */
export class Player {
  body: Body;
  rig: HumanoidRig;
  model = new THREE.Group();
  flashlight: THREE.SpotLight;
  flashTarget = new THREE.Object3D();
  private lensMat: THREE.MeshStandardMaterial;
  flashOn = true;
  battery = 100;
  stamina = 1;
  crouching = false;
  private wantCrouch = false;
  crouchBlend = 0;
  running = false;
  hidden: HideSpot | null = null;
  frozen = false;
  speedMul = 1;
  facing = new THREE.Vector3(0, 0, -1);
  private yaw = Math.PI;
  private stepAcc = 0;
  private exhausted = false;
  private time = 0;
  /** callback for footstep noise: (pos, radius, kind) */
  onStep: (pos: THREE.Vector3, loud: number, landing: boolean) => void = () => {};
  onFlashToggle: (on: boolean) => void = () => {};

  constructor(scene: THREE.Scene, private physics: Physics) {
    this.body = createBody(0, 0, 30, 0.33, STAND_H);
    const { rig, flashlight } = createPlayerModel();
    this.rig = rig;
    this.lensMat = (flashlight.getObjectByName('lens') as THREE.Mesh).material as THREE.MeshStandardMaterial;
    this.model.add(rig.root);
    scene.add(this.model);
    this.flashlight = new THREE.SpotLight(0xfff1d6, 60, 26, 0.48, 0.5, 1.5);
    this.flashlight.shadow.mapSize.set(1024, 1024);
    this.flashlight.shadow.camera.near = 0.3;
    this.flashlight.shadow.camera.far = 26;
    this.flashlight.shadow.bias = -0.0008;
    this.flashlight.shadow.normalBias = 0.02;
    scene.add(this.flashlight);
    scene.add(this.flashTarget);
    this.flashlight.target = this.flashTarget;
  }

  get pos(): THREE.Vector3 { return this.body.pos; }

  teleport(x: number, y: number, z: number, yaw?: number): void {
    this.body.pos.set(x, y, z);
    this.body.vel.set(0, 0, 0);
    this.wantCrouch = false;
    this.body.grounded = false;
    if (yaw !== undefined) { this.yaw = yaw; this.model.rotation.y = yaw; }
    this.model.position.copy(this.body.pos);
  }

  toggleFlash(force?: boolean): void {
    const want = force ?? !this.flashOn;
    if (want && this.battery <= 0) { this.onFlashToggle(false); return; }
    this.flashOn = want;
    this.onFlashToggle(want);
  }

  /** player volume is ~0 when crouching, loud when running */
  update(dt: number, ctl: Controls, cam: ThirdPersonCamera, slowZone: number): void {
    this.time += dt;
    const b = this.body;
    if (this.hidden || this.frozen) {
      b.vel.set(0, 0, 0);
      this.model.visible = !this.hidden;
      this.updateFlash(dt, cam);
      if (!this.hidden) {
        this.rig.animate(dt, { speed: 0, time: this.time, aim: this.flashOn, crouch: this.crouchBlend });
        this.model.position.copy(b.pos);
      }
      return;
    }
    this.model.visible = true;

    // crouch: C toggles the intent; a low ceiling forces it; we stand back up
    // automatically once there is headroom (so a toggle inside a tunnel is never lost)
    if (ctl.consume('crouch')) this.wantCrouch = !this.crouching;
    if (this.wantCrouch && ctl.running() && Math.hypot(ctl.move().x, ctl.move().y) > 0.3) this.wantCrouch = false;
    this.crouching = this.wantCrouch || !this.physics.canStand(b, STAND_H);
    this.crouchBlend += ((this.crouching ? 1 : 0) - this.crouchBlend) * Math.min(1, dt * 10);
    b.height = this.crouching ? CROUCH_H : STAND_H;

    const mv = ctl.move();
    const fwd = cam.forward(_f), right = cam.right(_r);
    const wish = _w.set(0, 0, 0).addScaledVector(fwd, mv.y).addScaledVector(right, mv.x);
    const mag = Math.min(1, wish.length());
    if (mag > 0.01) wish.normalize();

    const wantRun = ctl.running() && mag > 0.3 && !this.crouching && !this.exhausted;
    this.running = wantRun;
    if (wantRun) { this.stamina -= dt / 6.5; if (this.stamina <= 0) { this.stamina = 0; this.exhausted = true; } }
    else { this.stamina = Math.min(1, this.stamina + dt / (this.exhausted ? 5 : 3.5)); if (this.stamina > 0.35) this.exhausted = false; }

    let speed = this.crouching ? CROUCH : wantRun ? RUN : WALK;
    speed *= mag * slowZone * this.speedMul;
    const accel = b.grounded ? 14 : 3;
    b.vel.x += (wish.x * speed - b.vel.x) * Math.min(1, dt * accel);
    b.vel.z += (wish.z * speed - b.vel.z) * Math.min(1, dt * accel);

    if (ctl.consume('jump') && b.grounded) {
      if (this.crouching) this.wantCrouch = false;
      else { b.vel.y = 6.6; b.grounded = false; }
    }

    this.physics.step(b, dt);
    if (b.landImpact > 6) this.onStep(b.pos, Math.min(1, b.landImpact / 12) * 8, true);

    // facing
    const hs = Math.hypot(b.vel.x, b.vel.z);
    if (hs > 0.2) {
      const target = Math.atan2(b.vel.x, b.vel.z);
      let d = target - this.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.yaw += d * Math.min(1, dt * 12);
    } else if (this.flashOn) {
      // idle: slowly face camera direction when aiming
      const target = Math.atan2(fwd.x, fwd.z);
      let d = target - this.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      if (Math.abs(d) > 0.9) this.yaw += d * Math.min(1, dt * 4);
    }
    this.facing.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));

    // footsteps
    if (b.grounded && hs > 0.5) {
      this.stepAcc += hs * dt;
      const strideLen = this.running ? 1.5 : this.crouching ? 0.9 : 1.15;
      if (this.stepAcc > strideLen) {
        this.stepAcc = 0;
        const loud = this.crouching ? 0.6 : this.running ? 11 : 3.5;
        this.onStep(b.pos, loud, false);
      }
    }

    // battery
    if (this.flashOn) {
      this.battery -= dt * (100 / 400);
      if (this.battery <= 0) { this.battery = 0; this.toggleFlash(false); }
    }

    this.model.position.set(b.pos.x, b.pos.y + b.stepOffset, b.pos.z);
    this.model.rotation.y = this.yaw;
    this.rig.animate(dt, {
      speed: b.grounded ? hs : 0,
      run: this.running,
      crouch: this.crouchBlend,
      air: !b.grounded && Math.abs(b.vel.y) > 1.5,
      aim: this.flashOn,
      aimPitch: -cam.pitch * 0.6,
      time: this.time,
    });
    this.updateFlash(dt, cam);
  }

  private updateFlash(dt: number, cam: ThirdPersonCamera): void {
    const fl = this.flashlight;
    let k = this.flashOn ? 1 : 0;
    if (this.flashOn && this.battery < 15) {
      // dying battery flicker
      const f = Math.sin(this.time * 31) * Math.sin(this.time * 7.7);
      k *= (this.battery / 15) * 0.6 + 0.4 + (f > 0.6 ? -0.5 : 0);
    }
    fl.intensity += (60 * k - fl.intensity) * Math.min(1, dt * 20);
    this.lensMat.emissiveIntensity = k * 2;
    if (this.hidden) { fl.intensity = 0; return; }
    // light originates near the hand, aims where the camera looks
    const b = this.body;
    const camDir = cam.camera.getWorldDirection(_d);
    _h.set(b.pos.x, b.pos.y + (this.crouching ? 0.75 : 1.25), b.pos.z).addScaledVector(cam.right(_r), 0.25).addScaledVector(camDir, 0.35);
    fl.position.copy(_h);
    // aim point: what the camera center looks at
    this.flashTarget.position.copy(cam.camera.position).addScaledVector(camDir, 12);
    this.flashTarget.updateMatrixWorld();
  }
}

const _f = new THREE.Vector3(), _r = new THREE.Vector3(), _w = new THREE.Vector3(), _d = new THREE.Vector3(), _h = new THREE.Vector3();
