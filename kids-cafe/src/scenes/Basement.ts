import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import type { Area, BuildCtx } from '../game/World';
import { Tex } from '../game/Textures';
import { createPlush, type PlushKind } from '../game/Characters';
import { hideSpot, itemMesh, signPlane, KID_COLORS } from './common';

/**
 * AREA 05 — 지하 창고 (Basement storage) + stairwell + exit tunnel
 * stairwell x[-31,-28] z[-44,-36] (y 0 → -4)
 * basement  x[-40,-10] z[-64,-44] floor y=-4, height 3.5
 * tunnel    x[-10,8]   z[-55.5,-52.5]
 */
export function buildBasement(ctx: BuildCtx): Area {
  const area: Area = {
    id: 5, name: '지하 창고', en: 'AREA 05 · BASEMENT',
    zones: [
      new THREE.Box3(new THREE.Vector3(-31, -5, -44), new THREE.Vector3(-28, 4, -36.4)),
      new THREE.Box3(new THREE.Vector3(-40, -5, -64), new THREE.Vector3(-10, 0, -44)),
      new THREE.Box3(new THREE.Vector3(-10, -5, -56), new THREE.Vector3(9, 0, -52)),
    ],
    group: new THREE.Group(), neighbors: [4],
  };
  ctx.area = area;
  ctx.scene.add(area.group);
  const g = ctx.game;
  const Y = -4;

  const conc = ctx.std('conc', 0xffffff, 0.9, Tex.concrete(50, 105));
  const concFloor = ctx.std('concfloor', 0xffffff, 0.35, Tex.concrete(51, 80), { metalness: 0.15 });
  const concCeil = ctx.std('concceil', 0x555555, 0.95, Tex.concrete(52, 90));

  /* ---------------- stairwell ---------------- */
  ctx.box(-29.5, -0.3, -36.3, 3, 0.3, 0.6, conc, { collide: 'floor', uv: 0.5, cast: false });
  const run = 7.4 / 16;
  const stepMat = ctx.std('stairs', 0xffffff, 0.8, Tex.concrete(53, 120));
  for (let i = 1; i <= 16; i++) {
    const top = -0.25 * i;
    ctx.box(-29.5, Y - 0.3, -36.6 - run * (i - 0.5), 3, top - (Y - 0.3), run, stepMat, { collide: 'floor', uv: 0.5, cast: false });
    // yellow safety edge
    ctx.box(-29.5, top - 0.02, -36.6 - run * (i - 1) - 0.04, 3, 0.025, 0.08, ctx.std('edge', 0xf2c14e, 0.6), { cast: false });
  }
  ctx.box(-31.15, Y - 0.3, -40.15, 0.3, 8.8, 8.3, conc, { collide: true, uv: 0.4, cast: false });
  ctx.box(-27.85, Y - 0.3, -40.15, 0.3, 8.8, 8.3, conc, { collide: true, uv: 0.4, cast: false });
  ctx.box(-29.5, 3.0, -40.2, 3.6, 0.3, 8.4, concCeil, { collide: 'none', cast: false });
  ctx.box(-29.5, -0.5, -44.15, 3.0, 3.5, 0.3, conc, { collide: true, cast: false });
  // handrail
  const rail = ctx.std('rail', 0x888888, 0.4, null, { metalness: 0.7 });
  const railM = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 8.4, 6), rail);
  railM.rotation.x = Math.PI / 2 - Math.atan2(4, 7.4);
  ctx.add(railM, -30.85, -1.1, -40.3);
  signPlane(ctx, ['B1 지하 창고', '↓'], -27.72, 1.6, -37.5, 1.0, 0.6, -Math.PI / 2, { bg: '#333', fg: '#f2c14e', font: 44 });
  ctx.light(-29.5, 2.6, -38, 0xff2a2a, 3, 7, 0.4);
  ctx.light(-29.5, -1.2, -42.6, 0xff4030, 2.5, 6, 0.6);

  /* ---------------- basement shell ---------------- */
  ctx.room(-40, -64, -10, -44, Y, 3.5, { floor: concFloor, wall: conc, ceil: concCeil, uvFloor: 0.35, uvWall: 0.35 }, {
    S: [{ c: -29.5, w: 3, h: 3 }],
    E: [{ c: -54, w: 3, h: 2.8 }],
  });
  // pipes on the ceiling
  const pipe = ctx.std('pipe2', 0x4a5258, 0.4, null, { metalness: 0.7 });
  for (const z of [-46, -57, -62]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 29.4, 8), pipe);
    p.rotation.z = Math.PI / 2;
    ctx.add(p, -25, -0.85, z);
  }
  const p2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 19.4, 8), ctx.std('pipered', 0x7a2020, 0.5, null, { metalness: 0.5 }));
  p2.rotation.x = Math.PI / 2;
  ctx.add(p2, -11, -0.8, -54);

  /* ---------------- shelving maze ---------------- */
  const shelfMat = ctx.std('shelf', 0xffffff, 0.5, Tex.metal(54, '#6a7076'), { metalness: 0.5 });
  const boxMat = (n: number) => { const i = ((n % 3) + 3) % 3; return ctx.std('cbox' + i, [0xa88a5a, 0x96784a, 0xb89a6a][i], 0.9, Tex.wood(55 + i, '#a88a5a')); };
  const toyKinds: PlushKind[] = ['rabbit', 'bear', 'cat', 'duck'];
  const shelf = (x0: number, x1: number, z: number) => {
    const len = x1 - x0, cx = (x0 + x1) / 2;
    for (let x = x0; x <= x1 + 0.01; x += len / Math.max(1, Math.round(len / 2))) {
      for (const dz of [-0.33, 0.33]) ctx.box(x, Y, z + dz, 0.06, 2.3, 0.06, shelfMat);
    }
    for (let k = 0; k < 4; k++) ctx.box(cx, Y + 0.15 + k * 0.7, z, len, 0.05, 0.72, shelfMat, { cast: false });
    ctx.collider(cx, Y, z, len, 2.3, 0.75);
    // contents
    for (let k = 0; k < 4; k++) {
      for (let x = x0 + 0.4; x < x1 - 0.3; x += 0.55 + Math.random() * 0.6) {
        const r = Math.random();
        const yy = Y + 0.2 + k * 0.7;
        if (r < 0.55) {
          const s = 0.3 + Math.random() * 0.25;
          const b = ctx.box(x, yy, z + (Math.random() - 0.5) * 0.2, s * 1.2, s, s, boxMat(k + Math.round(x)));
          b.rotation.y = (Math.random() - 0.5) * 0.3;
        } else if (r < 0.7 && k < 3) {
          const d = createPlush(toyKinds[Math.floor(Math.random() * 4)], 0.8);
          d.rotation.z = Math.random() < 0.4 ? 1.4 : 0;
          ctx.add(d, x, yy + 0.02, z, Math.random() * 6);
        } else if (r < 0.8) {
          const b = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), ctx.std('oldball' + (k % 6), KID_COLORS[k % 6], 0.5));
          ctx.add(b, x, yy + 0.12, z);
        }
      }
    }
  };
  shelf(-38, -32, -49); shelf(-27, -16, -49);
  shelf(-34, -22, -54); shelf(-18, -12.5, -54);
  shelf(-36, -26, -59); shelf(-22, -12, -59);
  // old mascot head on a shelf
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), ctx.std('mhead', 0xc7909c, 1, Tex.fur('#c7909c', 57)));
  ctx.add(head, -24, Y + 2.38, -54);
  for (const sx of [-0.15, 0.15]) {
    const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.5, 4, 8), ctx.std('mhead', 0xc7909c, 1));
    ear.rotation.z = sx * 2;
    ctx.add(ear, -24 + sx, Y + 2.95, -54);
  }

  /* ---------------- toy pile (monster B nest) ---------------- */
  for (let i = 0; i < 14; i++) {
    const d = createPlush(toyKinds[i % 4], 0.9 + Math.random() * 0.6);
    d.rotation.set((Math.random() - 0.5) * 2, Math.random() * 6, (Math.random() - 0.5) * 2);
    ctx.add(d, -20 + (Math.random() - 0.5) * 2.4, Y + Math.random() * 0.3, -56.6 + (Math.random() - 0.5) * 1.6, d.rotation.y);
  }
  ctx.box(-21.6, Y, -56.5, 0.8, 0.6, 0.8, boxMat(1), { collide: true });

  /* ---------------- CCTV station ---------------- */
  const desk = ctx.std('cdesk', 0x3a3a3e, 0.6);
  ctx.box(-39.0, Y, -61, 1.1, 0.78, 4, desk, { collide: true });
  const chair = ctx.std('cchair', 0x222222, 0.7);
  ctx.box(-37.6, Y, -61, 0.5, 0.45, 0.5, chair, { collide: true });
  ctx.box(-37.35, Y + 0.45, -61, 0.06, 0.6, 0.5, chair);
  const screens: THREE.Mesh[] = [];
  const slots = [[-62.2, Y + 1.15], [-60.9, Y + 1.15], [-62.2, Y + 1.85], [-60.9, Y + 1.85]];
  slots.forEach(([z, y], i) => {
    ctx.box(-39.25, y - 0.32, z, 0.4, 0.64, 1.1, ctx.std('monitor', 0x1a1a1a, 0.5));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.55), new THREE.MeshBasicMaterial({ color: 0x0a120a }));
    scr.position.set(-39.04, y, z);
    scr.rotation.y = Math.PI / 2;
    scr.userData.cam = i;
    area.group.add(scr);
    screens.push(scr);
  });
  g.props.cctvScreens = screens;
  const vcr = ctx.std('vcr', 0x111111, 0.4);
  ctx.box(-39.0, Y + 0.78, -59.4, 0.5, 0.12, 0.45, vcr);
  ctx.interact({
    id: 'cctv', pos: new THREE.Vector3(-38, Y + 1, -61), radius: 2.0, label: () => (g.state.has('seen:cctv') ? 'CCTV 기록 다시 보기' : 'CCTV 녹화 기록 확인'),
    enabled: () => true,
    use: () => g.openCCTV(),
  });
  ctx.light(-37.2, Y + 2.6, -61, 0x60a0ff, 2.2, 6, 0.3, false);

  /* ---------------- breaker panel + main lever ---------------- */
  const panelMat = ctx.std('breakpanel', 0xffffff, 0.5, Tex.metal(58, '#8a9098'), { metalness: 0.5 });
  ctx.box(-39.75, Y + 0.6, -46.6, 0.18, 1.6, 1.4, panelMat, { collide: true });
  signPlane(ctx, ['배전반 ⚡ 위험'], -39.64, Y + 2.4, -46.6, 1.2, 0.35, Math.PI / 2, { bg: '#f2c14e', fg: '#111', font: 44 });
  const breakerLed = new THREE.MeshStandardMaterial({ color: 0x200000, emissive: 0xff2020, emissiveIntensity: 1 });
  const bl = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), breakerLed);
  bl.position.set(-39.64, Y + 2.0, -46.1);
  area.group.add(bl);
  ctx.interact({
    id: 'breakers', pos: new THREE.Vector3(-39.0, Y + 1.2, -46.6), radius: 1.8, label: () => '배전반 조작',
    enabled: () => !g.state.has('solved:breakers'),
    use: () => {
      if (!g.inventory.has('memo_cctv')) { g.audio.play('error'); g.hud.message('스위치가 너무 많다. 어떤 순서로 올려야 할지 모르겠다... (CCTV 기록을 먼저 확인하자)'); return; }
      g.openPuzzle('breakers', () => {
        g.state.set('solved:breakers');
        breakerLed.emissive.setHex(0x20ff40);
        g.audio.play('breaker', bl.position);
        g.hud.message('배전반 복구 완료. 옆의 주 전원 레버를 당길 수 있다.');
        g.quest.refresh();
        g.save();
      });
    },
  });
  const leverBase = ctx.std('leverbase', 0x333333, 0.5);
  ctx.box(-39.8, Y + 0.9, -48.4, 0.2, 0.7, 0.4, leverBase, { collide: true });
  const lever = new THREE.Group();
  lever.position.set(-39.6, Y + 1.25, -48.4);
  const lh = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 8), ctx.std('leverh', 0xaa2020, 0.4));
  lh.position.y = 0.3;
  lever.add(lh);
  lever.rotation.z = -0.6;
  area.group.add(lever);
  ctx.interact({
    id: 'lever', pos: new THREE.Vector3(-39.0, Y + 1.2, -48.4), radius: 1.6, label: () => '주 전원 레버 당기기',
    enabled: () => g.state.has('solved:breakers') && g.state.stage < 11,
    use: () => { lever.rotation.z = 0.6; g.audio.play('breaker', lever.position); g.story('final_power'); },
  });
  g.syncers.push(() => {
    breakerLed.emissive.setHex(g.state.has('solved:breakers') ? 0x20ff40 : 0xff2020);
    lever.rotation.z = -0.6;
  });

  /* ---------------- wardrobe (hide) ---------------- */
  const ward = ctx.std('wardrobe', 0xffffff, 0.7, Tex.wood(59, '#6a4a30'));
  ctx.box(-24, Y, -63.2, 1.6, 2.2, 1.0, ward, { collide: true });
  hideSpot(ctx, { id: 'wardrobe', label: '옷장에 숨기', view: new THREE.Vector3(-24, Y + 1.6, -63.3), look: new THREE.Vector3(-24, Y + 1, -55), exit: new THREE.Vector3(-24, Y, -62.0) }, new THREE.Vector3(-24, Y + 1, -62.2));
  g.searchHints.push(new THREE.Vector3(-24, Y, -62.0));

  /* ---------------- clues & items ---------------- */
  ctx.pickup('photo_2', 'photo_2', -35.2, Y + 0.88, -58.6, itemMesh('photo'), { label: '선반 뒤의 전단 사진 줍기', onTake: () => g.readDoc('photo_2') });
  ctx.pickup('bat_k1', 'battery', -38.4, Y + 0.02, -52, itemMesh('battery'), { label: '건전지 줍기' });
  ctx.pickup('bat_k2', 'battery', -11.5, Y + 0.02, -62.5, itemMesh('battery'), { label: '건전지 줍기' });
  signPlane(ctx, ['비상구 EXIT →'], -10.32, Y + 3.05, -54, 1.6, 0.4, -Math.PI / 2, { bg: '#0a6a2a', fg: '#fff', font: 48 }, 0.6);

  /* ---------------- reflective puddle ---------------- */
  if (g.settings.quality === 'high') {
    const puddle = new Reflector(new THREE.CircleGeometry(1.7, 32), { textureWidth: 512, textureHeight: 512, color: 0x667080, clipBias: 0.003 });
    puddle.rotation.x = -Math.PI / 2;
    puddle.position.set(-20, Y + 0.012, -46.6);
    area.group.add(puddle);
  } else {
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(1.7, 24), new THREE.MeshStandardMaterial({ color: 0x0a0c10, roughness: 0.02, metalness: 0.9 }));
    puddle.rotation.x = -Math.PI / 2;
    ctx.add(puddle, -20, Y + 0.012, -46.6, 0, false);
  }

  /* ---------------- exit gate + tunnel ---------------- */
  const gate = ctx.door('gate', 'slide', -10, Y, -54, 3, 2.8, 'z', ctx.std('gateMat', 0xffffff, 0.5, Tex.shutter(), { metalness: 0.5 }));
  ctx.interact({
    id: 'gate', pos: new THREE.Vector3(-10.8, Y + 1.2, -54), radius: 1.8, label: () => '비상구 철문 조사',
    enabled: () => !gate.open,
    use: () => { g.audio.play('door_locked', gate.pivot.position); g.hud.message('두꺼운 철문이다. 전원이 들어와야 열릴 것 같다.'); },
  });
  g.syncers.push(() => gate.setOpen(false, true));
  ctx.box(-1, Y - 0.3, -54, 18, 0.3, 3, concFloor, { collide: 'floor', uv: 0.4, cast: false });
  ctx.box(-1, Y, -55.65, 18, 3.2, 0.3, conc, { collide: true, uv: 0.4, cast: false });
  ctx.box(-1, Y, -52.35, 18, 3.2, 0.3, conc, { collide: true, uv: 0.4, cast: false });
  ctx.box(-1, Y + 3.0, -54, 18, 0.3, 3.6, concCeil, { collide: 'none', cast: false });
  ctx.box(8.15, Y, -54, 0.3, 3.2, 3.6, conc, { collide: true, cast: false });
  const exitGlow = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff6e0, emissiveIntensity: 0.05 });
  const exitPanel = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), exitGlow);
  exitPanel.position.set(7.98, Y + 1.4, -54);
  exitPanel.rotation.y = -Math.PI / 2;
  area.group.add(exitPanel);
  const exitLight = ctx.light(6.5, Y + 2, -54, 0xfff2e0, 14, 18, 0, false, false);
  exitLight.fixture = exitGlow; exitLight.fixtureBase = 3;
  g.props.exitLight = exitLight;

  /* ---------------- lights ---------------- */
  const bulbs: [number, number, number][] = [[-33, -0.9, -51.5], [-18, -0.9, -51.5], [-26, -0.9, -61.5], [-14, -0.9, -46], [-36, -0.9, -46]];
  bulbs.forEach(([x, y, z], i) => ctx.light(x, y, z, 0xffc890, 4, 9, 0.4 + (i % 3) * 0.25));
  for (const [x, z] of [[-33, -51.5], [-18, -51.5], [-26, -61.5]]) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.6, 4), ctx.std('cord', 0x111111, 1));
    ctx.add(cord, x, -0.55, z);
  }
  // alarm lights (final escape)
  const alarms = [[-25, -0.8, -46], [-25, -0.8, -56], [-14, -0.8, -54], [-36, -0.8, -56]].map(([x, y, z]) => ctx.light(x, y, z, 0xff1010, 7, 12, 0, true, false));
  g.props.alarmLights = alarms;

  // CCTV-only ghost (rendered on layer 1 – invisible to the main camera)
  ctx.finalizeArea();
  return area;
}
