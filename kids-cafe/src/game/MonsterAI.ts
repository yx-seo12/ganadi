import * as THREE from 'three';
import { NavGrid } from './Pathfinding';
import { CollisionWorld } from './Collision';
import { createMonsterA, HumanoidRig, RabbitRig } from './Characters';
import type { AudioManager } from './AudioManager';

export type AIState = 'IDLE' | 'PATROL' | 'INVESTIGATE' | 'CHASE' | 'SEARCH' | 'RETURN';

export interface PlayerSense {
  pos: THREE.Vector3;
  hidden: boolean;
  crouching: boolean;
  flashOn: boolean;
  /** 0..1 concealment (e.g. crawl spaces / tunnels) */
  concealed: number;
}

export interface MonsterConfig {
  kind: 'A' | 'B';
  walk: number;
  run: number;
  visionRange: number;
  visionCos: number;
  hearing: number;
  catchDist: number;
  loseTime: number;
}

export const CONFIG_A: MonsterConfig = { kind: 'A', walk: 1.5, run: 4.35, visionRange: 15, visionCos: Math.cos(THREE.MathUtils.degToRad(55)), hearing: 0.9, catchDist: 1.05, loseTime: 3.5 };
export const CONFIG_B: MonsterConfig = { kind: 'B', walk: 1.25, run: 3.95, visionRange: 5, visionCos: Math.cos(THREE.MathUtils.degToRad(70)), hearing: 1.7, catchDist: 1.25, loseTime: 2.6 };

/**
 * State machine driven monster.
 * IDLE → PATROL → (noise) INVESTIGATE → (sight) CHASE → (lost) SEARCH → RETURN → PATROL
 */
export class Monster {
  root = new THREE.Group();
  rigA?: HumanoidRig;
  rigB?: RabbitRig;
  state: AIState = 'IDLE';
  active = false;
  pos = new THREE.Vector3();
  yaw = 0;
  home = new THREE.Vector3();
  patrol: THREE.Vector3[] = [];
  private patrolIdx = 0;
  private path: THREE.Vector3[] = [];
  private pathGoal = new THREE.Vector3();
  private repathTimer = 0;
  private stateTime = 0;
  private waitTime = 0;
  lastKnown = new THREE.Vector3();
  private lastSeenTime = 0;
  awareness = 0;
  canSeePlayer = false;
  private searchPoints = 0;
  private stuckTimer = 0;
  private lastProgressPos = new THREE.Vector3();
  private speed = 0;
  private stepAcc = 0;
  private time = 0;
  private soundTimer = 3;
  /** emergence animation 0..1 (1 = fully out) */
  emerge = 1;
  private emergeFrom = 0;
  forcedChase = 0;
  unreachableTimer = 0;
  /** extra positions to check while searching (e.g. hide spots) */
  searchHints: THREE.Vector3[] = [];
  onStateChange: (m: Monster, prev: AIState, next: AIState) => void = () => {};
  private eyeHeight: number;

  constructor(public cfg: MonsterConfig, scene: THREE.Scene, private nav: NavGrid, private col: CollisionWorld, private audio: AudioManager) {
    if (cfg.kind === 'A') {
      const { rig } = createMonsterA();
      this.rigA = rig;
      this.root.add(rig.root);
      this.eyeHeight = 2.55;
    } else {
      this.rigB = new RabbitRig();
      this.root.add(this.rigB.root);
      this.eyeHeight = 2.2;
    }
    this.root.visible = false;
    scene.add(this.root);
  }

  spawn(at: THREE.Vector3, home: THREE.Vector3, patrol: THREE.Vector3[], state: AIState = 'PATROL', emerge = false): void {
    this.active = true;
    this.root.visible = true;
    this.pos.copy(at);
    this.home.copy(home);
    this.patrol = patrol;
    this.patrolIdx = 0;
    this.path = [];
    this.awareness = 0;
    this.forcedChase = 0;
    this.setState(state);
    this.emerge = emerge ? 0 : 1;
    this.emergeFrom = this.cfg.kind === 'B' ? -2.6 : 0;
    this.lastProgressPos.copy(at);
    this.root.position.copy(at);
  }

  despawn(): void {
    if (this.state === 'CHASE') this.onStateChange(this, 'CHASE', 'IDLE');
    this.active = false;
    this.root.visible = false;
    this.state = 'IDLE';
  }

  setState(s: AIState): void {
    if (s === this.state && s !== 'SEARCH') return;
    const prev = this.state;
    this.state = s;
    this.stateTime = 0;
    this.path = [];
    this.repathTimer = 0;
    if (s === 'SEARCH') this.searchPoints = 0;
    if (s === 'IDLE') this.waitTime = 1.5 + Math.random() * 2.5;
    this.onStateChange(this, prev, s);
  }

  /** a sound happened somewhere */
  hear(at: THREE.Vector3, radius: number): void {
    if (!this.active || this.emerge < 1) return;
    const d = this.pos.distanceTo(at);
    if (d > radius * this.cfg.hearing) return;
    if (Math.abs(at.y - this.pos.y) > 3) return;
    if (this.state === 'CHASE') {
      this.lastKnown.copy(at);
      // B hunts by ear: a close noise keeps the chase alive. A only updates where to look.
      if (this.cfg.kind === 'B' && d < radius) this.lastSeenTime = Math.max(this.lastSeenTime, this.time - this.cfg.loseTime * 0.5);
      return;
    }
    this.lastKnown.copy(at);
    // B lunges at loud nearby noises
    if (this.cfg.kind === 'B' && radius >= 7 && d < radius * 0.75) { this.startChase(); return; }
    if (this.state !== 'INVESTIGATE' || this.pathGoal.distanceTo(at) > 2) this.setState('INVESTIGATE');
  }

  startChase(seconds = 0): void {
    this.forcedChase = Math.max(this.forcedChase, seconds);
    this.lastSeenTime = this.time;
    this.awareness = 1;
    if (this.state !== 'CHASE') {
      this.setState('CHASE');
      this.audio.play(this.cfg.kind === 'A' ? 'roar' : 'giggle', this.headPos(), 1.2);
      if (this.cfg.kind === 'B') setTimeout(() => this.active && this.audio.play('growl', this.headPos(), 1), 500);
    }
  }

  headPos(out = new THREE.Vector3()): THREE.Vector3 { return out.set(this.pos.x, this.pos.y + this.eyeHeight, this.pos.z); }

  /** perception: returns true when the player is visible this frame */
  private perceive(dt: number, p: PlayerSense): boolean {
    this.canSeePlayer = false;
    if (p.hidden) { this.awareness = Math.max(0, this.awareness - dt * 0.5); return false; }
    const dy = Math.abs(p.pos.y - this.pos.y);
    if (dy > 2.6) return false;
    _d.set(p.pos.x - this.pos.x, 0, p.pos.z - this.pos.z);
    const dist = _d.length();
    let range = this.cfg.visionRange;
    if (!p.flashOn) range *= 0.55;
    if (p.crouching) range *= 0.6;
    range *= 1 - p.concealed * 0.75;
    const close = dist < (p.crouching ? 1.6 : 2.4) * (1 - p.concealed * 0.6);
    if (dist > range && !close) { this.awareness = Math.max(0, this.awareness - dt * 0.25); return false; }
    _d.divideScalar(Math.max(dist, 0.001));
    const fwd = _f.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const inCone = _d.dot(fwd) > this.cfg.visionCos;
    if (!inCone && !close) { this.awareness = Math.max(0, this.awareness - dt * 0.2); return false; }
    // line of sight from eye to player chest
    const eye = this.headPos(_e);
    eye.y = Math.min(eye.y, this.pos.y + 2.0);
    const chest = _c.set(p.pos.x, p.pos.y + (p.crouching ? 0.6 : 1.2), p.pos.z);
    if (!this.col.lineOfSight(eye, chest)) {
      // try head height too
      chest.y = p.pos.y + 0.4;
      if (!this.col.lineOfSight(eye, chest)) { this.awareness = Math.max(0, this.awareness - dt * 0.25); return false; }
    }
    this.canSeePlayer = true;
    const gain = close ? 6 : (2.2 / Math.max(1, dist * 0.35)) * (p.flashOn ? 1.4 : 0.8);
    this.awareness = Math.min(1, this.awareness + dt * gain);
    return true;
  }

  update(dt: number, t: number, p: PlayerSense): boolean {
    if (!this.active) return false;
    this.time = t;
    this.stateTime += dt;
    // emergence animation
    if (this.emerge < 1) {
      this.emerge = Math.min(1, this.emerge + dt / 1.6);
      const e = 1 - Math.pow(1 - this.emerge, 3);
      this.root.position.set(this.pos.x, this.pos.y + this.emergeFrom * (1 - e), this.pos.z);
      this.faceTowards(p.pos, dt * 3);
      this.root.rotation.y = this.yaw;
      if (this.cfg.kind === 'A') this.root.scale.setScalar(1 + (Math.random() - 0.5) * 0.08 * (1 - e));
      this.animate(dt, 0, true);
      return false;
    }
    this.root.scale.setScalar(1);

    const sees = this.perceive(dt, p);
    if (sees) { this.lastKnown.copy(p.pos); this.lastSeenTime = t; }
    if (this.forcedChase > 0) { this.forcedChase -= dt; this.lastKnown.copy(p.pos); this.lastSeenTime = t; }

    // state transitions from perception
    if (this.state !== 'CHASE' && this.awareness >= 1) this.startChase();

    let moveSpeed = 0;
    switch (this.state) {
      case 'IDLE': {
        this.waitTime -= dt;
        this.yaw += Math.sin(t * 0.7) * dt * 0.6;
        if (this.waitTime <= 0) this.setState(this.patrol.length ? 'PATROL' : 'IDLE');
        break;
      }
      case 'PATROL': {
        if (!this.patrol.length) { this.setState('IDLE'); break; }
        const wp = this.patrol[this.patrolIdx % this.patrol.length];
        if (this.moveTo(wp, dt, this.cfg.walk)) {
          this.patrolIdx = (this.patrolIdx + 1 + (Math.random() < 0.25 ? 1 : 0)) % this.patrol.length;
          this.setState('IDLE');
        }
        moveSpeed = this.speed;
        break;
      }
      case 'INVESTIGATE': {
        if (this.moveTo(this.lastKnown, dt, this.cfg.walk * 1.6)) {
          if (this.stateTime > 0.5) this.setState('SEARCH');
        }
        moveSpeed = this.speed;
        if (this.stateTime > 20) this.setState('SEARCH');
        break;
      }
      case 'CHASE': {
        const lost = t - this.lastSeenTime;
        // B keeps tracking by sound when close
        if (this.cfg.kind === 'B' && !p.hidden && this.pos.distanceTo(p.pos) < 6 && !p.crouching) { this.lastKnown.copy(p.pos); this.lastSeenTime = t; }
        if (lost > this.cfg.loseTime || (p.hidden && lost > 0.3)) {
          this.setState('SEARCH');
          break;
        }
        const reached = this.moveTo(this.lastKnown, dt, this.cfg.run, 0.25);
        moveSpeed = this.speed;
        if (reached && lost > 0.5) this.setState('SEARCH');
        // unreachable player (on a platform)
        if (this.speed < 0.2 && this.forcedChase <= 0) {
          this.unreachableTimer += dt;
          this.faceTowards(p.pos, dt * 4);
          if (this.unreachableTimer > (p.pos.y - this.pos.y > 1.2 ? 5 : 3)) { this.unreachableTimer = 0; this.awareness = 0.3; this.setState('SEARCH'); }
        } else this.unreachableTimer = 0;
        break;
      }
      case 'SEARCH': {
        if (this.path.length === 0 || this.stateTime > 4 + this.searchPoints * 4) {
          if (this.searchPoints >= 4 || this.stateTime > 18) { this.awareness = 0; this.setState('RETURN'); break; }
          // check a hiding spot hint sometimes
          let target: THREE.Vector3 | null = null;
          const hints = this.searchHints.filter((h) => h.distanceTo(this.lastKnown) < 9);
          if (hints.length && Math.random() < 0.45) target = hints[(Math.random() * hints.length) | 0].clone();
          else target = this.nav.randomPointNear(this.lastKnown.x, this.lastKnown.z, 6, this.lastKnown.y);
          this.searchPoints++;
          if (target) this.planPath(target);
          this.waitTime = 0.6 + Math.random();
        }
        if (this.path.length) {
          this.followPath(dt, this.cfg.walk * 1.4);
          moveSpeed = this.speed;
        } else {
          this.waitTime -= dt;
          this.yaw += dt * 1.6;
        }
        break;
      }
      case 'RETURN': {
        if (this.moveTo(this.home, dt, this.cfg.walk * 1.1)) this.setState('IDLE');
        moveSpeed = this.speed;
        if (this.stateTime > 40) { this.pos.copy(this.home); this.setState('IDLE'); }
        break;
      }
    }

    this.speed = moveSpeed;
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    this.animate(dt, moveSpeed, this.state === 'CHASE');

    // footsteps & vocal sounds
    if (moveSpeed > 0.3) {
      this.stepAcc += moveSpeed * dt;
      const stride = this.cfg.kind === 'A' ? 1.5 : 1.1;
      if (this.stepAcc > stride) { this.stepAcc = 0; this.audio.play(this.cfg.kind === 'A' ? 'mstep_a' : 'mstep_b', this.pos, this.state === 'CHASE' ? 1.0 : 0.6); }
    }
    this.soundTimer -= dt;
    if (this.soundTimer <= 0) {
      this.soundTimer = this.state === 'CHASE' ? 3 + Math.random() * 2 : 7 + Math.random() * 8;
      const s = this.cfg.kind === 'A' ? 'growl' : (Math.random() < 0.6 ? 'giggle' : 'growl');
      this.audio.play(s, this.headPos(), this.state === 'CHASE' ? 1 : 0.55);
    }

    // catch check
    if (!p.hidden && this.emerge >= 1) {
      const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z;
      if (dx * dx + dz * dz < this.cfg.catchDist ** 2 && Math.abs(p.pos.y - this.pos.y) < 1.3) return true;
    }
    return false;
  }

  private animate(dt: number, speed: number, agitated: boolean): void {
    if (this.rigA) {
      this.rigA.animate(dt, { speed, run: speed > 2.5, time: this.time, jerky: true, reach: agitated ? 0.9 : 0 });
      this.rigA.spine.rotation.x = 0.3 + (agitated ? 0.2 : 0);
    }
    if (this.rigB) this.rigB.animate(dt, speed, this.time, agitated);
  }

  private faceTowards(target: THREE.Vector3, k: number): void {
    const want = Math.atan2(target.x - this.pos.x, target.z - this.pos.z);
    let d = want - this.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.yaw += d * Math.min(1, k);
  }

  private planPath(goal: THREE.Vector3): void {
    this.pathGoal.copy(goal);
    const p = this.nav.findPath(this.pos, goal);
    this.path = p ?? [];
  }

  /** moves along a path to goal; returns true when arrived */
  private moveTo(goal: THREE.Vector3, dt: number, speed: number, repathInterval = 1.2): boolean {
    this.repathTimer -= dt;
    const flatDist = Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z);
    if (flatDist < 0.6) { this.speed = 0; this.path = []; return true; }
    // direct movement if clear line
    if (flatDist < 6 && Math.abs(goal.y - this.pos.y) < 0.6 && this.nav.lineWalkable(this.pos.x, this.pos.z, goal.x, goal.z)) {
      this.path = [goal.clone()];
    } else if (this.repathTimer <= 0 || this.path.length === 0 || this.pathGoal.distanceTo(goal) > 1.5) {
      this.repathTimer = repathInterval;
      this.planPath(goal);
      if (!this.path.length) { this.speed = 0; return this.state !== 'CHASE'; }
    }
    this.followPath(dt, speed);
    return false;
  }

  private followPath(dt: number, speed: number): void {
    if (!this.path.length) { this.speed = 0; return; }
    const wp = this.path[0];
    _d.set(wp.x - this.pos.x, 0, wp.z - this.pos.z);
    const d = _d.length();
    if (d < 0.35) { this.path.shift(); return; }
    _d.divideScalar(d);
    // turn
    const want = Math.atan2(_d.x, _d.z);
    let dy = want - this.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    this.yaw += dy * Math.min(1, dt * 8);
    const turnSlow = Math.abs(dy) > 1.2 ? 0.35 : 1;
    const step = Math.min(d, speed * turnSlow * dt);
    const nx = this.pos.x + _d.x * step, nz = this.pos.z + _d.z * step;
    if (this.nav.isWalkableAt(nx, nz) || !this.nav.isWalkableAt(this.pos.x, this.pos.z)) {
      this.pos.x = nx; this.pos.z = nz;
    } else {
      this.path = [];
    }
    const gh = this.nav.heightAt(this.pos.x, this.pos.z);
    this.pos.y += (gh - this.pos.y) * Math.min(1, dt * 10);
    this.speed = speed * turnSlow;

    // stuck detection
    this.stuckTimer += dt;
    if (this.stuckTimer > 1.5) {
      if (this.pos.distanceTo(this.lastProgressPos) < 0.3) {
        const n = this.nav.nearestWalkable(this.pos.x, this.pos.z, 6, this.pos.y);
        if (n) { const c = this.nav.cellCenter(n[0], n[1]); this.pos.x = c.x; this.pos.z = c.z; }
        this.path = [];
        this.repathTimer = 0;
      }
      this.stuckTimer = 0;
      this.lastProgressPos.copy(this.pos);
    }
  }

  /** instantly place somewhere (used for territory changes) */
  warp(at: THREE.Vector3, home: THREE.Vector3, patrol: THREE.Vector3[]): void {
    this.pos.copy(at);
    this.home.copy(home);
    this.patrol = patrol;
    this.patrolIdx = 0;
    this.path = [];
    this.root.position.copy(at);
    this.setState('IDLE');
  }
}

const _d = new THREE.Vector3(), _f = new THREE.Vector3(), _e = new THREE.Vector3(), _c = new THREE.Vector3();
