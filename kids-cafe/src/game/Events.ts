import * as THREE from 'three';
import type { Game } from './Game';
import type { VLight } from './World';
import { createGhostChild, createMonsterA, createPlush, HumanoidRig } from './Characters';
import type { LoopHandle } from './AudioManager';

export interface Props {
  cars: { obj: THREE.Object3D; path: THREE.Vector3[]; area: number }[];
  musicSpots: { pos: THREE.Vector3; area: number }[];
  slides: { from: THREE.Vector3; to: THREE.Vector3; area: number; curve?: THREE.Curve<THREE.Vector3> }[];
  dolls: { obj: THREE.Object3D; area: number }[];
  rockers: THREE.Object3D[];
  balloons: THREE.Object3D[];
  pit?: { mesh: THREE.InstancedMesh; x0: number; z0: number; x1: number; z1: number };
  pitBump?: { x: number; z: number; t: number } | null;
  colorButtons: THREE.MeshStandardMaterial[];
  cctvScreens: THREE.Mesh[];
  giantLid?: THREE.Mesh;
  exitLight?: VLight;
  alarmLights: VLight[];
  monsterALight?: VLight;
}

export function emptyProps(): Props {
  return { cars: [], musicSpots: [], slides: [], dolls: [], rockers: [], balloons: [], colorButtons: [], cctvScreens: [], alarmLights: [] };
}

type Fx = (dt: number, t: number) => boolean;

interface EventDef {
  weight: number;
  areas?: number[];
  minStage?: number;
  can?: () => boolean;
  run: () => void;
}

/** Randomised scare scheduler + reusable effect primitives. */
export class HorrorDirector {
  private timer = 28;
  private recent: string[] = [];
  private fx: Fx[] = [];
  private ghost: HumanoidRig;
  private scareHead: THREE.Group;
  private lastFaceScare = -999;
  private time = 0;
  private music: LoopHandle | null = null;
  private events: Record<string, EventDef>;
  enabled = true;

  constructor(private g: Game) {
    this.ghost = createGhostChild();
    this.ghost.root.visible = false;
    g.scene.add(this.ghost.root);
    const { rig } = createMonsterA();
    this.scareHead = new THREE.Group();
    const head = rig.head;
    head.parent?.remove(head);
    head.position.set(0, 0, 0);
    head.scale.setScalar(2.2);
    this.scareHead.add(head);
    this.scareHead.visible = false;
    g.scene.add(this.scareHead);

    const area = () => g.currentArea;
    this.events = {
      shadow: { weight: 3, run: () => this.shadow() },
      car: { weight: 2, can: () => g.props.cars.some((c) => c.area === area()), run: () => this.car() },
      pit: { weight: 2, areas: [2], run: () => this.pitMove() },
      slide: { weight: 2, can: () => g.props.slides.some((s) => s.area === area()), run: () => this.slide() },
      lightsOff: { weight: 3, run: () => this.lightsOff(area(), 2.5 + Math.random() * 2.5) },
      lightsOn: { weight: 1.5, run: () => this.lightsSurge(area()) },
      rhyme: { weight: 2, can: () => !this.music && g.props.musicSpots.some((m) => m.area === area()), run: () => this.rhyme() },
      footsteps: { weight: 3, run: () => this.footstepsBehind() },
      whisper: { weight: 2, run: () => this.whisper() },
      dollFall: { weight: 1.5, run: () => this.dollFall() },
      faceScare: { weight: 0.8, minStage: 4, can: () => this.time - this.lastFaceScare > 240, run: () => this.faceScare() },
      balloon: { weight: 2, areas: [4], run: () => this.balloonPop() },
      dollsTurn: { weight: 2, can: () => g.props.dolls.filter((d) => d.area === area()).length > 1, run: () => this.dollsTurn() },
      giggle: { weight: 2, run: () => { const p = this.around(14); g.audio.play('giggle', p, 0.7); } },
      rocker: { weight: 1, areas: [2], run: () => this.rocker() },
    };
  }

  reset(): void {
    this.fx = [];
    this.timer = 30;
    this.ghost.root.visible = false;
    this.scareHead.visible = false;
    this.music?.stop(0.1);
    this.music = null;
  }

  update(dt: number, t: number): void {
    this.time = t;
    this.fx = this.fx.filter((f) => f(dt, t));
    if (!this.enabled || !this.g.canScare()) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 20 + Math.random() * 25;
    const a = this.g.currentArea;
    const stage = this.g.state.stage;
    const cands = Object.entries(this.events).filter(([name, e]) =>
      !this.recent.includes(name) && (!e.areas || e.areas.includes(a)) && (e.minStage === undefined || stage >= e.minStage) && (!e.can || e.can()));
    if (!cands.length) return;
    let total = cands.reduce((s, [, e]) => s + e.weight, 0);
    let r = Math.random() * total;
    for (const [name, e] of cands) {
      r -= e.weight;
      if (r <= 0) {
        e.run();
        this.recent.push(name);
        if (this.recent.length > 4) this.recent.shift();
        break;
      }
    }
    void total;
  }

  /** trigger by name (debug / story) */
  trigger(name: string): void { this.events[name]?.run(); }

  /* -------------------- helpers -------------------- */

  private around(dist: number, behind = false): THREE.Vector3 {
    const p = this.g.player.pos;
    const f = this.g.cam.forward(new THREE.Vector3());
    const a = Math.atan2(f.x, f.z) + (behind ? Math.PI : 0) + (Math.random() - 0.5) * 1.2;
    return new THREE.Vector3(p.x + Math.sin(a) * dist, p.y + 1, p.z + Math.cos(a) * dist);
  }

  add(f: Fx): void { this.fx.push(f); }

  /* -------------------- effects -------------------- */

  shadow(at?: THREE.Vector3): void {
    const g = this.g;
    let pos = at;
    if (!pos) {
      for (let k = 0; k < 10 && !pos; k++) {
        const cand = this.around(9 + Math.random() * 6);
        cand.y = g.player.pos.y;
        if (!g.nav.isWalkableAt(cand.x, cand.z)) continue;
        if (Math.abs(g.nav.heightAt(cand.x, cand.z) - g.player.pos.y) > 0.5) continue;
        const eye = g.cam.camera.position;
        if (!g.collision.lineOfSight(eye, cand.clone().setY(cand.y + 1))) continue;
        pos = cand;
      }
    }
    if (!pos) return;
    const r = this.ghost.root;
    r.position.copy(pos);
    r.lookAt(g.player.pos.x, pos.y, g.player.pos.z);
    r.visible = true;
    const side = new THREE.Vector3(1, 0, 0).applyQuaternion(r.quaternion);
    let life = 2.2;
    g.audio.play('whisper', pos.clone().setY(pos.y + 1), 0.35);
    this.add((dt, t) => {
      life -= dt;
      r.position.addScaledVector(side, dt * 0.9);
      this.ghost.animate(dt, { speed: 0.9, time: t });
      if (life <= 0 || r.position.distanceTo(g.player.pos) < 5) { r.visible = false; return false; }
      return true;
    });
  }

  car(): void {
    const g = this.g;
    const c = g.props.cars.find((c) => c.area === g.currentArea);
    if (!c) return;
    const curve = new THREE.CatmullRomCurve3(c.path, true);
    const len = curve.getLength();
    let s = 0;
    const lightMat = c.obj.userData.lights as THREE.MeshStandardMaterial;
    lightMat.emissiveIntensity = 2;
    g.audio.play('car', c.obj.position, 0.9);
    let soundT = 1.8;
    this.add((dt) => {
      s += dt * 1.6 / len;
      const p = curve.getPointAt(s % 1);
      const tan = curve.getTangentAt(s % 1);
      c.obj.position.copy(p);
      c.obj.rotation.y = Math.atan2(tan.x, tan.z);
      soundT -= dt;
      if (soundT <= 0 && s < 0.9) { soundT = 1.8; g.audio.play('car', c.obj.position, 0.8); }
      if (s >= 1) { lightMat.emissiveIntensity = 0.2; return false; }
      return true;
    });
  }

  pitMove(): void {
    const pit = this.g.props.pit;
    if (!pit) return;
    const start = new THREE.Vector2(pit.x0 + 1 + Math.random() * (pit.x1 - pit.x0 - 2), pit.z0 + 1);
    const end = new THREE.Vector2(pit.x0 + 1 + Math.random() * (pit.x1 - pit.x0 - 2), pit.z1 - 1);
    if (Math.random() < 0.5) [start.y, end.y] = [end.y, start.y];
    let k = 0;
    this.g.audio.play('rustle', new THREE.Vector3(start.x, 0.4, start.y), 1);
    let sT = 0.6;
    this.add((dt) => {
      k += dt / 5;
      const x = THREE.MathUtils.lerp(start.x, end.x, k), z = THREE.MathUtils.lerp(start.y, end.y, k);
      this.g.props.pitBump = { x, z, t: 0.6 };
      sT -= dt;
      if (sT <= 0) { sT = 0.6; this.g.audio.play('rustle', new THREE.Vector3(x, 0.4, z), 0.8); }
      return k < 1;
    });
  }

  /** called every frame by the game to animate pit balls */
  updatePit(dt: number): void {
    const pit = this.g.props.pit;
    const bump = this.g.props.pitBump;
    if (!pit) return;
    const mesh = pit.mesh;
    const base = mesh.userData.base as Float32Array;
    if (!mesh.userData.dirty && !bump) return;
    const m = new THREE.Matrix4();
    const n = mesh.count;
    if (bump) {
      bump.t -= dt;
      const R = 1.3;
      for (let i = 0; i < n; i++) {
        const dx = base[i * 3] - bump.x, dz = base[i * 3 + 2] - bump.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > (R + 0.4) ** 2) continue;
        const d = Math.sqrt(d2);
        const h = d < R ? Math.cos((d / R) * Math.PI / 2) * 0.45 : 0;
        m.makeTranslation(base[i * 3] + (d < R ? dx * 0.08 : 0), base[i * 3 + 1] + h + Math.random() * 0.03, base[i * 3 + 2] + (d < R ? dz * 0.08 : 0));
        mesh.setMatrixAt(i, m);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.userData.dirty = true;
      if (bump.t <= 0) this.g.props.pitBump = null;
    } else {
      for (let i = 0; i < n; i++) { m.makeTranslation(base[i * 3], base[i * 3 + 1], base[i * 3 + 2]); mesh.setMatrixAt(i, m); }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.userData.dirty = false;
    }
  }

  slide(): void {
    const g = this.g;
    const s = g.props.slides.find((s) => s.area === g.currentArea);
    if (!s) return;
    const doll = createPlush(Math.random() < 0.5 ? 'rabbit' : 'bear', 1.1);
    g.scene.add(doll);
    let k = 0;
    g.audio.play('slide', s.from, 1);
    this.add((dt) => {
      k = Math.min(1, k + dt / 1.5);
      const p = s.curve ? s.curve.getPoint(k) : s.from.clone().lerp(s.to, k * k);
      doll.position.copy(p);
      doll.rotation.z = k * 4;
      if (k >= 1) {
        g.audio.play('thud', p, 0.6);
        setTimeout(() => g.scene.remove(doll), 25000);
        return false;
      }
      return true;
    });
  }

  lightsOff(area: number, dur: number): void {
    const lp = this.g.lights;
    lp.areaPower[area] = 0;
    this.g.audio.play('breaker', this.around(4), 0.7);
    let t = dur;
    this.add((dt) => {
      t -= dt;
      if (t <= 0) {
        lp.areaPower[area] = 1;
        for (const v of lp.virtual) if (v.area === area) v.blackout = Math.random() * 0.4;
        return false;
      }
      return true;
    });
  }

  lightsSurge(area: number): void {
    const lp = this.g.lights;
    lp.areaPower[area] = 2.4;
    this.g.audio.play('breaker', this.around(3), 0.9);
    this.g.audio.play('static', this.around(5), 0.4);
    let t = 0.5;
    this.add((dt) => { t -= dt; if (t <= 0) { lp.areaPower[area] = 1; return false; } return true; });
  }

  rhyme(): void {
    const g = this.g;
    const spot = g.props.musicSpots.filter((m) => m.area === g.currentArea)[0];
    if (!spot) return;
    this.music = g.audio.musicBox(spot.pos, { tempo: 72 + Math.random() * 20, detune: -40 + Math.random() * 30, loop: true, vol: 0.55 });
    let t = 16;
    this.add((dt) => {
      t -= dt;
      if (t <= 0 || g.monstersChasing()) { this.music?.stop(1.5); this.music = null; return false; }
      return true;
    });
  }

  footstepsBehind(): void {
    const g = this.g;
    let n = 0, t = 0;
    const dir = g.cam.forward(new THREE.Vector3());
    this.add((dt) => {
      t -= dt;
      if (t <= 0) {
        t = 0.48;
        const p = g.player.pos.clone().addScaledVector(dir, -(3.2 - n * 0.15));
        g.audio.play('step_soft', p, 1.4);
        n++;
      }
      return n < 6;
    });
  }

  whisper(): void {
    const g = this.g;
    g.audio.play('whisper', this.around(1.5, true), 1);
    const lines = ['언니...?', '여기야...', '아직 집에 안 가도 돼?', '숨바꼭질 하자', '찾았다...'];
    g.hud.subtitle('???: ' + lines[(Math.random() * lines.length) | 0], 2.5);
  }

  dollFall(): void {
    const g = this.g;
    const f = g.cam.forward(new THREE.Vector3());
    const p = g.player.pos.clone().addScaledVector(f, 2.2);
    const ground = g.player.pos.y;
    const doll = createPlush(['rabbit', 'bear', 'cat', 'duck'][(Math.random() * 4) | 0] as 'rabbit', 1.3);
    doll.position.set(p.x, ground + 3.2, p.z);
    g.scene.add(doll);
    let vy = 0;
    this.add((dt) => {
      vy -= 18 * dt;
      doll.position.y += vy * dt;
      doll.rotation.x += dt * 5;
      if (doll.position.y <= ground) {
        doll.position.y = ground;
        doll.rotation.set(1.4, Math.random() * 6, 0);
        g.audio.play('thud', doll.position, 1);
        g.audio.play('squeak', doll.position, 0.8);
        g.cam.shake(0.45);
        setTimeout(() => g.scene.remove(doll), 30000);
        return false;
      }
      return true;
    });
  }

  faceScare(): void {
    const g = this.g;
    this.lastFaceScare = this.time;
    const cam = g.cam.camera;
    const h = this.scareHead;
    h.visible = true;
    g.audio.play('scare', undefined, 1);
    g.cam.shake(1);
    g.hud.flash('#000');
    let t = 0.42;
    this.add((dt) => {
      t -= dt;
      const f = cam.getWorldDirection(new THREE.Vector3());
      h.position.copy(cam.position).addScaledVector(f, 0.75 + Math.random() * 0.05);
      h.position.y -= 0.12;
      h.quaternion.copy(cam.quaternion);
      if (t <= 0) { h.visible = false; return false; }
      return true;
    });
  }

  balloonPop(): void {
    const g = this.g;
    const list = g.props.balloons.filter((b) => b.visible);
    if (!list.length) return;
    list.sort((a, b) => a.position.distanceTo(g.player.pos) - b.position.distanceTo(g.player.pos));
    const b = list[Math.min(list.length - 1, (Math.random() * 3) | 0)];
    b.visible = false;
    g.audio.play('pop', b.position, 1.3);
    g.cam.shake(0.25);
  }

  dollsTurn(): void {
    const g = this.g;
    const p = g.player.pos;
    let n = 0;
    for (const d of g.props.dolls) {
      if (d.area !== g.currentArea) continue;
      const wp = d.obj.getWorldPosition(new THREE.Vector3());
      d.obj.rotation.set(0, Math.atan2(p.x - wp.x, p.z - wp.z), 0);
      n++;
    }
    if (n) { g.audio.play('creak', this.around(3), 0.8); g.hud.subtitle('...인형들이 전부 이쪽을 보고 있다.', 3); }
  }

  rocker(): void {
    const r = this.g.props.rockers[0];
    if (!r) return;
    let t = 7;
    let ct = 0;
    this.add((dt, time) => {
      t -= dt; ct -= dt;
      r.rotation.z = Math.sin(time * 3) * 0.25 * Math.min(1, t / 2);
      if (ct <= 0) { ct = 1.05; this.g.audio.play('creak', r.position, 0.5); }
      if (t <= 0) { r.rotation.z = 0; return false; }
      return true;
    });
  }
}
