import * as THREE from 'three';
import type { BuildCtx } from '../game/World';
import type { HideSpot } from '../game/Player';
import { Tex } from '../game/Textures';

export const KID_COLORS = [0xe94b5a, 0xf2c14e, 0x3cb4e5, 0x6ccf6a, 0xf28fc0, 0x9a6ee8];

export function hideSpot(ctx: BuildCtx, spot: HideSpot, at: THREE.Vector3, radius = 1.6): void {
  ctx.interact({
    id: 'hide:' + spot.id,
    pos: at,
    radius,
    label: () => spot.label,
    enabled: () => !ctx.game.player.hidden,
    use: () => ctx.game.hide(spot),
  });
  ctx.game.hideSpots.push(spot);
}

/** simple text sign plane */
export function signPlane(ctx: BuildCtx, lines: string[], x: number, y: number, z: number, w: number, h: number, rotY: number, opts: Parameters<typeof Tex.sign>[1] = {}, emissive = 0): THREE.Mesh {
  const tex = Tex.sign(lines, { w: Math.round(256 * w), h: Math.round(256 * h), ...opts });
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, emissive: emissive ? 0xffffff : 0x000000, emissiveMap: emissive ? tex : null, emissiveIntensity: emissive });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  m.rotation.y = rotY;
  ctx.group.add(m);
  return m;
}

export function itemMesh(kind: 'key' | 'battery' | 'part' | 'card' | 'paper' | 'photo' | 'diary', color = 0xf2c14e): THREE.Object3D {
  const g = new THREE.Group();
  const std = (c: number, r = 0.5, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  switch (kind) {
    case 'key': {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 8, 16), std(color, 0.3, 0.8));
      ring.position.x = -0.06; g.add(ring);
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.018, 0.012), std(color, 0.3, 0.8));
      shaft.position.x = 0.03; g.add(shaft);
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 0.012), std(color, 0.3, 0.8));
      tooth.position.set(0.075, -0.02, 0); g.add(tooth);
      g.rotation.x = -Math.PI / 2;
      g.position.y = 0.02;
      break;
    }
    case 'battery': {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 12), std(0x2a2a2a, 0.4));
      b.rotation.z = Math.PI / 2; b.position.y = 0.035; g.add(b);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.04, 12), std(0xd9a020, 0.3, 0.6));
      cap.rotation.z = Math.PI / 2; cap.position.set(0.05, 0.035, 0); g.add(cap);
      break;
    }
    case 'part': {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.18, 10), std(color, 0.5, 0.5));
      b.rotation.z = Math.PI / 2; b.position.y = 0.07; g.add(b);
      const e1 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.24, 8), std(0x999999, 0.3, 0.9));
      e1.rotation.z = Math.PI / 2; e1.position.y = 0.07; g.add(e1);
      break;
    }
    case 'card': {
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.005, 0.1), new THREE.MeshStandardMaterial({ map: Tex.sign(['STAFF', 'HAPPY LAND'], { w: 256, h: 160, font: 34, bg: '#3cb4e5', fg: '#fff' }), roughness: 0.4 }));
      c.position.y = 0.005; g.add(c);
      break;
    }
    case 'paper': {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.004, 0.28), std(0xe8e0c8, 0.9));
      p.position.y = 0.003; p.rotation.y = 0.3; g.add(p);
      break;
    }
    case 'photo': {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.004, 0.14), std(0xf4f0e6, 0.8));
      p.position.y = 0.003; g.add(p);
      const im = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.005, 0.1), std(0x2a2430, 0.5));
      im.position.set(0, 0.004, -0.01); g.add(im);
      g.rotation.y = -0.4;
      break;
    }
    case 'diary': {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.2), std(0xe86a9a, 0.8));
      p.position.y = 0.01; p.rotation.y = 0.5; g.add(p);
      const pg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.022, 0.19), std(0xf6f0e0, 0.9));
      pg.position.y = 0.012; pg.position.x = 0.004; pg.rotation.y = 0.5; g.add(pg);
      break;
    }
  }
  return g;
}

/** toy building block pile */
export function blockPile(ctx: BuildCtx, x: number, z: number, n: number, y = 0): void {
  for (let i = 0; i < n; i++) {
    const s = 0.25 + Math.random() * 0.35;
    const col = KID_COLORS[i % KID_COLORS.length];
    const m = ctx.std('block' + col, col, 0.6);
    const b = ctx.box(x + (Math.random() - 0.5) * 1.6, y + (i > n / 2 ? s : 0), z + (Math.random() - 0.5) * 1.6, s, s, s, m, { collide: i <= n / 2 && s > 0.45 });
    b.rotation.y = Math.random() * 3;
  }
}

/** soft foam play shapes (big) */
export function foamShape(ctx: BuildCtx, kind: 'cyl' | 'wedge' | 'cube', x: number, z: number, s: number, color: number, y = 0): void {
  const mat = ctx.std('foam' + color, color, 0.95, Tex.fabric('#ffffff', 90 + (color % 7)));
  let geo: THREE.BufferGeometry;
  if (kind === 'cyl') { geo = new THREE.CylinderGeometry(s / 2, s / 2, s * 1.4, 18); geo.rotateZ(Math.PI / 2); geo.translate(0, s / 2, 0); }
  else if (kind === 'wedge') {
    const shape = new THREE.Shape(); shape.moveTo(-s / 2, 0); shape.lineTo(s / 2, 0); shape.lineTo(-s / 2, s * 0.7); shape.closePath();
    geo = new THREE.ExtrudeGeometry(shape, { depth: s, bevelEnabled: false }); geo.translate(0, 0, -s / 2);
  } else { geo = new THREE.BoxGeometry(s, s, s); geo.translate(0, s / 2, 0); }
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true; m.receiveShadow = true;
  ctx.add(m, x, y, z, Math.random() * 0.6);
  ctx.collider(x, y, z, s * 0.9, kind === 'wedge' ? s * 0.6 : s, s * 0.9);
}

/** ride-on toy car (dynamic) */
export function toyCar(color: number): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.1 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.8 });
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.35, 1.1), body); b.position.y = 0.32; g.add(b);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.3, 0.5), body); cab.position.set(0, 0.6, -0.1); g.add(cab);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 0.35), dark); seat.position.set(0, 0.52, -0.25); g.add(seat);
  const wheelGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.1, 14); wheelGeo.rotateZ(Math.PI / 2);
  for (const [x, z] of [[-0.36, 0.35], [0.36, 0.35], [-0.36, -0.35], [0.36, -0.35]]) {
    const w = new THREE.Mesh(wheelGeo, dark); w.position.set(x, 0.14, z); g.add(w);
  }
  const lightMat = new THREE.MeshStandardMaterial({ color: 0xffffcc, emissive: 0xffeeaa, emissiveIntensity: 0.2 });
  for (const x of [-0.22, 0.22]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), lightMat); l.position.set(x, 0.4, 0.56); g.add(l); }
  g.userData.lights = lightMat;
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.02, 6, 14), dark); wheel.position.set(0, 0.72, 0.1); wheel.rotation.x = -0.6; g.add(wheel);
  g.traverse((c) => { if ((c as THREE.Mesh).isMesh) (c as THREE.Mesh).castShadow = true; });
  return g;
}
