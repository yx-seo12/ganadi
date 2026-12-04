import * as THREE from 'three';
import { canvasTex, Tex } from './Textures';

/* ------------------------------------------------------------------ */
/*  Procedurally modelled, hierarchically rigged characters.          */
/*  All characters face +Z in local space.                            */
/* ------------------------------------------------------------------ */

function limb(len: number, r0: number, mat: THREE.Material, r1 = r0): THREE.Mesh {
  // tapered limb: lathe a capsule-ish profile, top at y=0 going down
  const pts: THREE.Vector2[] = [];
  const seg = 8;
  for (let i = 0; i <= seg; i++) { const a = -Math.PI / 2 + (i / seg) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.cos(a) * r1, -len + r1 + Math.sin(a) * r1)); }
  for (let i = 0; i <= seg; i++) { const a = (i / seg) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.cos(a) * r0, -r0 + Math.sin(a) * r0)); }
  const g = new THREE.LatheGeometry(pts, 12);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  return m;
}

function sphere(r: number, mat: THREE.Material, sx = 1, sy = 1, sz = 1, ws = 18, hs = 14): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, ws, hs), mat);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  return m;
}

function faceTexture(kind: 'girl' | 'mask' | 'rabbit' | 'child'): THREE.Texture {
  return canvasTex(512, 256, (g, w, h) => {
    const cx = w * 0.25, cy = h * 0.52;
    if (kind === 'girl') {
      g.fillStyle = '#f1c9a8'; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(230,140,130,0.35)';
      g.beginPath(); g.ellipse(cx - 34, cy + 22, 14, 8, 0, 0, 7); g.ellipse(cx + 34, cy + 22, 14, 8, 0, 0, 7); g.fill();
      g.fillStyle = '#2a1a14';
      g.beginPath(); g.ellipse(cx - 22, cy, 6, 9, 0, 0, 7); g.ellipse(cx + 22, cy, 6, 9, 0, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.fillRect(cx - 21, cy - 5, 3, 3); g.fillRect(cx + 23, cy - 5, 3, 3);
      g.strokeStyle = '#3a2418'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(cx - 32, cy - 18); g.lineTo(cx - 12, cy - 20); g.moveTo(cx + 12, cy - 20); g.lineTo(cx + 32, cy - 18); g.stroke();
      g.strokeStyle = '#a0504a'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(cx - 8, cy + 34); g.quadraticCurveTo(cx, cy + 37, cx + 8, cy + 34); g.stroke();
    } else if (kind === 'mask') {
      g.fillStyle = '#4a4440'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#e8e2d6';
      g.beginPath(); g.ellipse(cx, cy, 70, 100, 0, 0, 7); g.fill();
      g.fillStyle = '#050505';
      g.beginPath(); g.ellipse(cx - 26, cy - 12, 13, 26, 0.25, 0, 7); g.ellipse(cx + 26, cy - 12, 13, 26, -0.25, 0, 7); g.fill();
      g.strokeStyle = '#050505'; g.lineWidth = 4;
      g.beginPath(); g.moveTo(cx - 44, cy + 34); g.quadraticCurveTo(cx, cy + 66, cx + 44, cy + 34); g.stroke();
      for (let i = -4; i <= 4; i++) { g.beginPath(); g.moveTo(cx + i * 9, cy + 40 + (16 - Math.abs(i) * 3)); g.lineTo(cx + i * 9, cy + 52 + (16 - Math.abs(i) * 3)); g.stroke(); }
      g.strokeStyle = 'rgba(40,30,25,0.8)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(cx + 10, cy - 98); g.lineTo(cx + 2, cy - 60); g.lineTo(cx + 14, cy - 40); g.lineTo(cx + 6, cy - 20); g.stroke();
      g.fillStyle = 'rgba(90,10,10,0.6)'; g.fillRect(cx - 30, cy + 12, 3, 30); g.fillRect(cx + 25, cy + 14, 2, 26);
    } else if (kind === 'rabbit') {
      g.fillStyle = '#d9a3b0'; g.fillRect(0, 0, w, h);
      const fur = Tex.fur('#d9a3b0').image as HTMLCanvasElement;
      g.globalAlpha = 0.6; g.drawImage(fur, 0, 0, w, h); g.globalAlpha = 1;
      g.fillStyle = '#f2dde0'; g.beginPath(); g.ellipse(cx, cy + 30, 60, 40, 0, 0, 7); g.fill();
      // one button eye, one torn hole
      g.fillStyle = '#111'; g.beginPath(); g.arc(cx - 30, cy - 10, 16, 0, 7); g.fill();
      g.fillStyle = '#555'; g.beginPath(); g.arc(cx - 30, cy - 10, 5, 0, 7); g.fill();
      g.fillStyle = '#1a0505'; g.beginPath(); g.ellipse(cx + 30, cy - 8, 14, 18, 0.3, 0, 7); g.fill();
      g.strokeStyle = '#2a0a0a'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(cx - 55, cy + 30); g.lineTo(cx + 55, cy + 26); g.stroke();
      for (let i = -5; i <= 5; i++) { g.beginPath(); g.moveTo(cx + i * 10, cy + 20); g.lineTo(cx + i * 10 + 2, cy + 38); g.stroke(); }
      g.fillStyle = '#7a2a35'; g.beginPath(); g.arc(cx, cy + 10, 8, 0, 7); g.fill();
      g.fillStyle = 'rgba(80,20,20,0.5)'; g.fillRect(cx - 40, cy + 40, 6, 30);
    } else {
      g.fillStyle = '#0a0a0c'; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.beginPath(); g.arc(cx - 18, cy - 4, 4, 0, 7); g.arc(cx + 18, cy - 4, 4, 0, 7); g.fill();
    }
  }, 1);
}

export interface HumanoidOpts {
  scale?: number;
  legLen?: number;
  torsoLen?: number;
  armLen?: number;
  shoulder?: number;
  limbR?: number;
  headR?: number;
  skin: THREE.Material;
  top: THREE.Material;
  bottom: THREE.Material;
  shoes: THREE.Material;
  face: THREE.Material;
  hair?: THREE.Material;
  ponytail?: boolean;
}

export class HumanoidRig {
  root = new THREE.Group();
  hips = new THREE.Group();
  spine = new THREE.Group();
  neck = new THREE.Group();
  head = new THREE.Group();
  shL = new THREE.Group(); shR = new THREE.Group();
  elL = new THREE.Group(); elR = new THREE.Group();
  thL = new THREE.Group(); thR = new THREE.Group();
  knL = new THREE.Group(); knR = new THREE.Group();
  handR = new THREE.Group();
  hipHeight: number;
  phase = 0;
  private twitch = 0;

  constructor(o: HumanoidOpts) {
    const legLen = o.legLen ?? 0.88;
    const torso = o.torsoLen ?? 0.52;
    const armLen = o.armLen ?? 0.62;
    const sh = o.shoulder ?? 0.19;
    const lr = o.limbR ?? 0.055;
    const hr = o.headR ?? 0.115;
    this.hipHeight = legLen + 0.06;
    this.root.add(this.hips);
    this.hips.position.y = this.hipHeight;

    // pelvis
    const pelvis = sphere(sh * 0.78, o.bottom, 1, 0.55, 0.7);
    pelvis.position.y = 0.02;
    this.hips.add(pelvis);
    this.hips.add(this.spine);
    this.spine.position.y = 0.06;
    // torso lathe
    const prof = [
      new THREE.Vector2(0.001, 0), new THREE.Vector2(sh * 0.78, 0), new THREE.Vector2(sh * 0.82, torso * 0.3),
      new THREE.Vector2(sh * 0.95, torso * 0.7), new THREE.Vector2(sh * 0.9, torso * 0.9), new THREE.Vector2(sh * 0.45, torso), new THREE.Vector2(0.001, torso + 0.01),
    ];
    const chest = new THREE.Mesh(new THREE.LatheGeometry(prof, 16), o.top);
    chest.scale.z = 0.68;
    chest.castShadow = true;
    this.spine.add(chest);
    // hood / collar
    const collar = new THREE.Mesh(new THREE.TorusGeometry(sh * 0.42, 0.035, 8, 16), o.top);
    collar.rotation.x = Math.PI / 2; collar.position.y = torso - 0.01; collar.scale.y = 0.8;
    this.spine.add(collar);

    this.spine.add(this.neck);
    this.neck.position.y = torso;
    const neckM = limb(0.08, lr * 0.85, o.skin);
    neckM.position.y = 0.08;
    this.neck.add(neckM);
    this.neck.add(this.head);
    this.head.position.y = 0.06 + hr;
    const headM = sphere(hr, o.face, 0.92, 1.08, 1);
    headM.rotation.y = 0; // face at +z is u=0.25 already
    this.head.add(headM);
    if (o.hair) {
      const hair = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.08, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), o.hair);
      hair.scale.set(0.95, 1.08, 1.05);
      hair.position.set(0, hr * 0.06, -hr * 0.06);
      hair.rotation.x = -0.25;
      hair.castShadow = true;
      this.head.add(hair);
      const back = sphere(hr * 1.0, o.hair, 0.95, 1.0, 0.7);
      back.position.set(0, -hr * 0.05, -hr * 0.35);
      this.head.add(back);
      if (o.ponytail) {
        const pt = limb(0.26, 0.045, o.hair, 0.02);
        pt.position.set(0, hr * 0.5, -hr * 0.95);
        pt.rotation.x = 0.5;
        this.head.add(pt);
        const tie = sphere(0.03, new THREE.MeshStandardMaterial({ color: 0xe0407a, roughness: 0.6 }));
        tie.position.set(0, hr * 0.5, -hr * 0.92);
        this.head.add(tie);
      }
    }

    // arms
    const mkArm = (side: number, shoulder: THREE.Group, elbow: THREE.Group) => {
      this.spine.add(shoulder);
      shoulder.position.set(side * sh * 0.95, torso * 0.86, 0);
      const ua = limb(armLen * 0.5, lr * 1.15, o.top, lr * 0.95);
      shoulder.add(ua);
      shoulder.add(elbow);
      elbow.position.y = -armLen * 0.48;
      const fa = limb(armLen * 0.47, lr * 0.9, o.skin, lr * 0.7);
      elbow.add(fa);
      const hand = sphere(lr * 1.15, o.skin, 0.8, 1.2, 0.9, 10, 8);
      hand.position.y = -armLen * 0.5;
      elbow.add(hand);
      shoulder.rotation.z = side * 0.08;
    };
    mkArm(1, this.shL, this.elL);
    mkArm(-1, this.shR, this.elR);
    this.elR.add(this.handR);
    this.handR.position.y = -armLen * 0.5;

    // legs
    const mkLeg = (side: number, thigh: THREE.Group, knee: THREE.Group) => {
      this.hips.add(thigh);
      thigh.position.set(side * sh * 0.45, 0, 0);
      const t = limb(legLen * 0.5, lr * 1.55, o.bottom, lr * 1.2);
      thigh.add(t);
      thigh.add(knee);
      knee.position.y = -legLen * 0.5;
      const s = limb(legLen * 0.48, lr * 1.15, o.bottom, lr * 0.85);
      knee.add(s);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(lr * 2.2, lr * 1.4, lr * 4.2), o.shoes);
      foot.position.set(0, -legLen * 0.48 - lr * 0.2, lr * 0.9);
      foot.castShadow = true;
      knee.add(foot);
    };
    mkLeg(1, this.thL, this.knL);
    mkLeg(-1, this.thR, this.knR);

    if (o.scale) this.root.scale.setScalar(o.scale);
    this.root.traverse((ch) => { if ((ch as THREE.Mesh).isMesh) (ch as THREE.Mesh).receiveShadow = false; });
  }

  /**
   * Procedural locomotion.
   * @param speed horizontal speed (m/s)
   */
  animate(dt: number, p: { speed: number; run?: boolean; crouch?: number; air?: boolean; aim?: boolean; aimPitch?: number; jerky?: boolean; reach?: number; time: number }): void {
    const crouch = p.crouch ?? 0;
    const stride = p.run ? 1.65 : 2.1;
    this.phase += dt * p.speed * stride;
    let ph = this.phase;
    if (p.jerky) {
      // stop-motion style stepping
      ph = Math.floor(this.phase * 3) / 3;
      this.twitch -= dt;
      if (this.twitch < 0) { this.twitch = 0.4 + Math.random() * 1.6; this.head.rotation.z = (Math.random() - 0.5) * 0.9; this.head.rotation.y = (Math.random() - 0.5) * 0.6; }
    }
    const moving = Math.min(1, p.speed / 1.5);
    const amp = (p.run ? 0.85 : 0.5) * moving;
    const s = Math.sin(ph), c = Math.cos(ph);
    let thL = -s * amp, thR = s * amp;
    let knL = Math.max(0, Math.sin(ph + 1.2)) * amp * 1.4 + 0.05;
    let knR = Math.max(0, -Math.sin(ph + 1.2)) * amp * 1.4 + 0.05;
    let lean = p.run ? 0.28 * moving : 0.05 * moving;
    let hipY = this.hipHeight - Math.abs(c) * 0.035 * moving - (p.run ? 0.04 : 0);
    // crouch blend
    if (crouch > 0) {
      thL = thL * 0.5 - 1.25 * crouch; thR = thR * 0.5 - 1.25 * crouch;
      knL = knL * 0.5 + 1.9 * crouch; knR = knR * 0.5 + 1.9 * crouch;
      lean += 0.45 * crouch;
      hipY -= this.hipHeight * 0.42 * crouch;
    }
    if (p.air) { thL = -0.7; thR = -0.2; knL = 1.2; knR = 0.5; }
    this.thL.rotation.x = thL; this.thR.rotation.x = thR;
    this.knL.rotation.x = knL; this.knR.rotation.x = knR;
    this.hips.position.y = hipY;
    this.spine.rotation.x = lean;
    this.spine.rotation.y = s * 0.08 * moving;
    // arms
    const armAmp = (p.run ? 1.0 : 0.45) * moving;
    const breathe = Math.sin(p.time * 2) * 0.03;
    this.shL.rotation.x = s * armAmp + breathe - (p.reach ?? 0);
    this.elL.rotation.x = -(p.run ? 1.2 : 0.25) * moving - 0.1;
    if (p.aim) {
      const pitch = p.aimPitch ?? 0;
      this.shR.rotation.x = -1.35 - pitch - lean;
      this.elR.rotation.x = -0.15;
    } else {
      this.shR.rotation.x = -s * armAmp - breathe - (p.reach ?? 0);
      this.elR.rotation.x = -(p.run ? 1.2 : 0.25) * moving - 0.1;
    }
    if (!p.jerky) {
      this.head.rotation.x = -lean * 0.6;
      this.neck.rotation.y = -this.spine.rotation.y;
    }
  }
}

/* ---------------- player ---------------- */

export function createPlayerModel(): { rig: HumanoidRig; flashlight: THREE.Group } {
  const std = (color: number, rough = 0.8, map?: THREE.Texture) => new THREE.MeshStandardMaterial({ color, roughness: rough, map: map ?? null });
  const rig = new HumanoidRig({
    skin: std(0xf1c9a8, 0.7),
    top: std(0x2a8f8a, 0.85, Tex.fabric('#ffffff', 41)),
    bottom: std(0x2b3346, 0.9, Tex.fabric('#ffffff', 42)),
    shoes: std(0xeeeeee, 0.6),
    face: new THREE.MeshStandardMaterial({ map: faceTexture('girl'), roughness: 0.7 }),
    hair: std(0x2b1d16, 0.55),
    ponytail: true,
  });
  // backpack
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.3, 0.12), std(0xd9604a, 0.8));
  pack.position.set(0, 0.3, -0.13);
  pack.castShadow = true;
  rig.spine.add(pack);
  const strapMat = std(0x5a2a20, 0.8);
  for (const sx of [-0.08, 0.08]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.4, 0.02), strapMat);
    strap.position.set(sx, 0.3, 0.12);
    rig.spine.add(strap);
  }
  // flashlight in right hand
  const flashlight = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.2, 10), std(0x222222, 0.4));
  body.rotation.x = Math.PI / 2;
  flashlight.add(body);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.03, 0.04, 12), new THREE.MeshStandardMaterial({ color: 0xffffee, emissive: 0xfff3c0, emissiveIntensity: 1 }));
  lens.rotation.x = Math.PI / 2; lens.position.z = 0.11;
  lens.name = 'lens';
  flashlight.add(lens);
  flashlight.position.set(0, -0.02, 0.06);
  flashlight.rotation.x = -Math.PI / 2;
  rig.handR.add(flashlight);
  return { rig, flashlight };
}

/* ---------------- monster A : the tall man ---------------- */

export function createMonsterA(): { rig: HumanoidRig; eyes: THREE.Mesh[] } {
  const std = (color: number, rough = 0.9, map?: THREE.Texture) => new THREE.MeshStandardMaterial({ color, roughness: rough, map: map ?? null });
  const skin = std(0x8f8a84, 0.6);
  const rig = new HumanoidRig({
    legLen: 1.32,
    torsoLen: 0.78,
    armLen: 1.25,
    shoulder: 0.2,
    limbR: 0.045,
    headR: 0.15,
    skin,
    top: std(0x34363a, 0.95, Tex.fabric('#bbbbbb', 51)),
    bottom: std(0x1f2024, 0.95, Tex.fabric('#999999', 52)),
    shoes: std(0x111111, 0.7),
    face: new THREE.MeshStandardMaterial({ map: faceTexture('mask'), roughness: 0.35 }),
    hair: std(0x0b0b0b, 0.9),
  });
  // tattered staff vest with name tag
  const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.05), new THREE.MeshStandardMaterial({ map: Tex.sign(['STAFF'], { w: 128, h: 64, font: 30, bg: '#ddd' }) }));
  tag.position.set(0.09, 0.62, 0.15);
  rig.spine.add(tag);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2a1a });
  const eyes: THREE.Mesh[] = [];
  for (const sx of [-0.045, 0.045]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), eyeMat);
    e.position.set(sx, 0.02, 0.135);
    rig.head.add(e);
    eyes.push(e);
  }
  // long fingers
  for (const el of [rig.elL, rig.elR]) {
    for (let f = -1; f <= 1; f++) {
      const finger = limb(0.18, 0.012, skin, 0.008);
      finger.position.set(f * 0.02, -0.66, 0);
      finger.rotation.x = 0.2;
      el.add(finger);
    }
  }
  rig.spine.rotation.x = 0.3;
  return { rig, eyes };
}

/* ---------------- monster B : Toto the rabbit mascot ---------------- */

export class RabbitRig {
  root = new THREE.Group();
  body = new THREE.Group();
  head = new THREE.Group();
  armL = new THREE.Group(); armR = new THREE.Group();
  legL = new THREE.Group(); legR = new THREE.Group();
  earL = new THREE.Group(); earR = new THREE.Group();
  eye: THREE.Mesh;
  phase = 0;

  constructor() {
    const fur = new THREE.MeshStandardMaterial({ color: 0xd9a3b0, roughness: 1, map: Tex.fur('#ffffff', 61) });
    const belly = new THREE.MeshStandardMaterial({ color: 0xeedcd6, roughness: 1, map: Tex.fur('#ffffff', 62) });
    const face = new THREE.MeshStandardMaterial({ map: faceTexture('rabbit'), roughness: 1 });
    this.root.add(this.body);
    this.body.position.y = 1.05;
    const torso = sphere(0.62, fur, 1, 1.08, 0.85);
    torso.position.y = 0.1;
    this.body.add(torso);
    const bel = sphere(0.45, belly, 1, 1.1, 0.6);
    bel.position.set(0, 0.05, 0.28);
    this.body.add(bel);
    // bow tie (dirty red)
    const bow = new THREE.Mesh(new THREE.TorusKnotGeometry(0.08, 0.04, 30, 6, 2, 3), new THREE.MeshStandardMaterial({ color: 0x7a1020, roughness: 0.7 }));
    bow.position.set(0, 0.62, 0.36);
    bow.scale.set(1.6, 0.8, 0.6);
    this.body.add(bow);

    this.body.add(this.head);
    this.head.position.y = 1.0;
    const hd = sphere(0.5, face, 1, 0.95, 0.95);
    this.head.add(hd);
    const muzzle = sphere(0.2, belly, 1.3, 0.8, 0.8);
    muzzle.position.set(0, -0.12, 0.42);
    this.head.add(muzzle);
    // teeth
    const toothMat = new THREE.MeshStandardMaterial({ color: 0xe8e0c8, roughness: 0.4 });
    for (let i = -2; i <= 2; i++) {
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.09, 5), toothMat);
      t.position.set(i * 0.05, -0.26, 0.5);
      t.rotation.x = Math.PI;
      this.head.add(t);
    }
    // glowing eye in torn socket
    this.eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff3030 }));
    this.eye.position.set(0.155, 0.04, 0.44);
    this.head.add(this.eye);
    // ears
    const mkEar = (g: THREE.Group, side: number, torn: boolean) => {
      this.head.add(g);
      g.position.set(side * 0.2, 0.38, -0.05);
      const e1 = limb(0.5, 0.09, fur, 0.07);
      e1.rotation.x = Math.PI; // point up
      g.add(e1);
      if (torn) {
        const tip = new THREE.Group();
        tip.position.y = 0.48;
        tip.rotation.x = 2.2;
        const e2 = limb(0.3, 0.07, fur, 0.04);
        e2.rotation.x = Math.PI;
        tip.add(e2);
        g.add(tip);
      } else {
        const e2 = limb(0.35, 0.07, fur, 0.04);
        e2.rotation.x = Math.PI; e2.position.y = 0.48;
        g.add(e2);
      }
      g.rotation.z = -side * 0.25;
    };
    mkEar(this.earL, 1, false);
    mkEar(this.earR, -1, true);
    // arms
    const mkArm = (g: THREE.Group, side: number) => {
      this.body.add(g);
      g.position.set(side * 0.55, 0.45, 0.05);
      const a = limb(0.85, 0.15, fur, 0.13);
      g.add(a);
      const paw = sphere(0.15, belly, 1, 0.8, 1.1);
      paw.position.y = -0.85;
      g.add(paw);
      for (let k = -1; k <= 1; k++) {
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.12, 5), toothMat);
        claw.position.set(k * 0.05, -0.98, 0.08);
        claw.rotation.x = Math.PI * 0.85;
        g.add(claw);
      }
      g.rotation.z = side * 0.25;
    };
    mkArm(this.armL, 1); mkArm(this.armR, -1);
    const mkLeg = (g: THREE.Group, side: number) => {
      this.root.add(g);
      g.position.set(side * 0.3, 0.65, 0);
      const l = limb(0.6, 0.2, fur, 0.17);
      g.add(l);
      const foot = sphere(0.2, belly, 0.9, 0.5, 1.5);
      foot.position.set(0, -0.6, 0.12);
      g.add(foot);
    };
    mkLeg(this.legL, 1); mkLeg(this.legR, -1);
    const tail = sphere(0.16, belly);
    tail.position.set(0, -0.2, -0.55);
    this.body.add(tail);
    this.root.traverse((ch) => { if ((ch as THREE.Mesh).isMesh) (ch as THREE.Mesh).castShadow = true; });
  }

  animate(dt: number, speed: number, time: number, agitated: boolean): void {
    this.phase += dt * (speed * 2.4 + 0.3);
    const s = Math.sin(this.phase);
    const mv = Math.min(1, speed / 1.2);
    this.legL.rotation.x = -s * 0.6 * mv;
    this.legR.rotation.x = s * 0.6 * mv;
    this.body.rotation.z = s * 0.12 * mv + Math.sin(time * 0.7) * 0.03;
    this.body.position.y = 1.05 - Math.abs(Math.cos(this.phase)) * 0.08 * mv;
    this.body.rotation.x = agitated ? 0.35 : 0.1;
    this.armL.rotation.x = agitated ? -1.1 + s * 0.4 : s * 0.4 * mv;
    this.armR.rotation.x = agitated ? -1.1 - s * 0.4 : -s * 0.4 * mv;
    this.head.rotation.z = Math.sin(time * 1.3) * 0.25 + (agitated ? Math.sin(time * 17) * 0.08 : 0);
    this.head.rotation.x = agitated ? -0.25 : 0.15;
    this.earL.rotation.x = Math.sin(time * 2 + 1) * 0.15;
    this.earR.rotation.x = Math.sin(time * 2.3) * 0.2;
    (this.eye.material as THREE.MeshBasicMaterial).color.setHSL(0, 1, agitated ? 0.55 + Math.sin(time * 20) * 0.1 : 0.4);
  }
}

/* ---------------- ghost child (silhouette) ---------------- */

export function createGhostChild(): HumanoidRig {
  const dark = new THREE.MeshBasicMaterial({ color: 0x050507 });
  const rig = new HumanoidRig({
    scale: 0.72,
    skin: dark, top: dark, bottom: dark, shoes: dark,
    face: new THREE.MeshBasicMaterial({ map: faceTexture('child') }),
    hair: dark,
    ponytail: true,
  });
  rig.root.traverse((c) => { if ((c as THREE.Mesh).isMesh) (c as THREE.Mesh).castShadow = false; });
  rig.animate(0, { speed: 0, time: 0 });
  return rig;
}

/* ---------------- plush toys for decoration / puzzles ---------------- */

export type PlushKind = 'rabbit' | 'bear' | 'cat' | 'duck';
const plushColors: Record<PlushKind, number> = { rabbit: 0xf0b8c8, bear: 0xa8784e, cat: 0x9aa0a8, duck: 0xf2d24a };

export function createPlush(kind: PlushKind, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: plushColors[kind], roughness: 1, map: Tex.fur('#ffffff', 70 + kind.length) });
  const dark = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4 });
  const body = sphere(0.16, mat, 1, 1.1, 0.9, 12, 10);
  body.position.y = 0.16;
  g.add(body);
  const head = sphere(0.13, mat, 1, 1, 1, 12, 10);
  head.position.y = 0.4;
  g.add(head);
  for (const sx of [-0.045, 0.045]) {
    const e = sphere(0.018, dark, 1, 1, 1, 6, 5);
    e.position.set(sx, 0.42, 0.115);
    g.add(e);
  }
  if (kind === 'rabbit') {
    for (const sx of [-0.05, 0.05]) { const ear = sphere(0.04, mat, 1, 3.2, 0.7, 8, 6); ear.position.set(sx, 0.6, 0); g.add(ear); }
  } else if (kind === 'bear') {
    for (const sx of [-0.09, 0.09]) { const ear = sphere(0.045, mat, 1, 1, 0.6, 8, 6); ear.position.set(sx, 0.51, 0); g.add(ear); }
    const snout = sphere(0.05, new THREE.MeshStandardMaterial({ color: 0xe8d0b0, roughness: 1 }), 1.2, 0.8, 0.8, 8, 6);
    snout.position.set(0, 0.38, 0.12); g.add(snout);
  } else if (kind === 'cat') {
    for (const sx of [-0.07, 0.07]) { const ear = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.09, 4), mat); ear.position.set(sx, 0.54, 0); g.add(ear); }
  } else {
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.1, 6), new THREE.MeshStandardMaterial({ color: 0xff8a20 }));
    beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.38, 0.15); g.add(beak);
  }
  for (const sx of [-0.14, 0.14]) { const arm = sphere(0.05, mat, 1, 1.6, 1, 8, 6); arm.position.set(sx, 0.2, 0.03); arm.rotation.z = sx * 3; g.add(arm); }
  for (const sx of [-0.08, 0.08]) { const leg = sphere(0.055, mat, 1, 0.8, 1.4, 8, 6); leg.position.set(sx, 0.04, 0.08); g.add(leg); }
  g.scale.setScalar(scale);
  g.traverse((c) => { if ((c as THREE.Mesh).isMesh) (c as THREE.Mesh).castShadow = true; });
  return g;
}
