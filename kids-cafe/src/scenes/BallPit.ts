import * as THREE from 'three';
import { type Area, type BuildCtx, ballField } from '../game/World';
import { Tex, canvasTex } from '../game/Textures';
import { createPlush, type PlushKind } from '../game/Characters';
import { hideSpot, itemMesh, signPlane, KID_COLORS, toyCar, foamShape, blockPile } from './common';

/**
 * AREA 02 — 볼풀장 (Ball pit hall)
 * bounds x[-16,16] z[-6,20], floor y=0, height 7
 */
export function buildBallPit(ctx: BuildCtx): Area {
  const area: Area = {
    id: 2, name: '볼풀장', en: 'AREA 02 · BALL PIT',
    zones: [new THREE.Box3(new THREE.Vector3(-16, -1, -6), new THREE.Vector3(16, 8, 20))],
    group: new THREE.Group(), neighbors: [1, 3],
  };
  ctx.area = area;
  ctx.scene.add(area.group);
  const g = ctx.game;
  const q = g.settings.quality;

  const floor = ctx.std('b_floor', 0xffffff, 0.85, Tex.foamMat(['#3cb4e5', '#f2c14e', '#e94b5a', '#6ccf6a'], 22));
  const wall = ctx.std('b_wall', 0xffffff, 0.9, Tex.wallpaper('#8fc9d6', '#f4f4f4', 'clouds', 23));
  const ceil = ctx.std('b_ceil', 0x30343a, 0.95, Tex.concrete(24, 80));
  ctx.room(-16, -6, 16, 20, 0, 7, { floor, wall, ceil, uvFloor: 0.5, uvWall: 0.22 }, {
    S: [{ c: 0, w: 2.4, h: 2.6 }],
    N: [{ c: 0, w: 3, h: 3 }],
  });
  ctx.frame(0, 0, -6, 3, 3, 'x', 0xe94b5a);
  // ceiling truss beams
  const beam = ctx.std('beam', 0x2a2e33, 0.6, null, { metalness: 0.5 });
  for (let x = -12; x <= 12; x += 6) ctx.box(x, 6.4, 7, 0.3, 0.5, 25.4, beam, { cast: false });

  /* ---------------- the ball pit ---------------- */
  const padCols = [0xe94b5a, 0x3cb4e5, 0xf2c14e, 0x6ccf6a];
  const pad = (x0: number, z0: number, x1: number, z1: number, i: number) => {
    const m = ctx.std('pad' + i, padCols[i % 4], 0.9, Tex.fabric('#ffffff', 25 + i));
    ctx.box((x0 + x1) / 2, 0, (z0 + z1) / 2, x1 - x0, 0.75, z1 - z0, m, { collide: true, uv: 0.8 });
  };
  pad(-9, -1, 5, -0.6, 0);
  pad(-9, 11.6, -4.2, 12, 1); pad(-2.6, 11.6, 5, 12, 2);
  pad(-9, -0.6, -8.6, 11.6, 3);
  pad(4.6, -0.6, 5, 4, 0); pad(4.6, 5.6, 5, 11.6, 1);
  // ball "bed" (fake depth) and instanced balls
  const bedTex = canvasTex(256, 256, (cg, w, h) => {
    cg.fillStyle = '#20202a'; cg.fillRect(0, 0, w, h);
    const cols = ['#b83a46', '#c29a3c', '#2f8ab0', '#55a354', '#c06f98', '#cccccc'];
    for (let i = 0; i < 260; i++) { cg.fillStyle = cols[i % cols.length]; cg.beginPath(); cg.arc(Math.random() * w, Math.random() * h, 7, 0, 7); cg.fill(); }
  }, 6);
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(13.2, 12.2), new THREE.MeshStandardMaterial({ map: bedTex, roughness: 0.6 }));
  bed.rotation.x = -Math.PI / 2;
  ctx.add(bed, -2, 0.38, 5.5);
  const count = q === 'high' ? 4200 : q === 'medium' ? 2800 : 1400;
  const balls = ballField(-8.6, -0.6, 4.6, 11.6, 0.36, count, q === 'low' ? 0.14 : 0.115);
  area.group.add(balls);
  g.props.pit = { mesh: balls, x0: -8.6, z0: -0.6, x1: 4.6, z1: 11.6 };
  g.slowZones.push({ box: new THREE.Box3(new THREE.Vector3(-8.6, -0.5, -0.6), new THREE.Vector3(4.6, 0.6, 11.6)), mul: 0.62, surface: 'balls' });
  signPlane(ctx, ['볼풀장 BALL POOL', '공을 던지지 마세요!'], -2, 1.5, 12.03, 2.6, 0.7, 0, { bg: '#ffffff', fg: '#e94b5a', font: 44 });

  // rubber duck marking the key spot
  const duck = createPlush('duck', 0.6);
  duck.position.set(2.5, 0.48, 3);
  area.group.add(duck);

  const searchSpots: { id: string; x: number; z: number; result: () => void }[] = [
    { id: 's1', x: -6, z: 2.5, result: () => g.giveItem('battery') },
    { id: 's2', x: -1.5, z: 8, result: () => { g.audio.play('giggle', new THREE.Vector3(-1.5, 0.3, 8)); g.cam.shake(0.4); g.hud.message('무언가 차가운 것이 손목을 스쳤다!'); g.noise(new THREE.Vector3(-1.5, 0, 8), 8); } },
    { id: 's3', x: 2.5, z: 3, result: () => { g.giveItem('small_key'); duck.visible = false; } },
    { id: 's4', x: 1, z: 10.5, result: () => g.hud.message('공 사이에서 아이 머리끈이 나왔다. 분홍색 토끼 모양...') },
  ];
  for (const s of searchSpots) {
    const flag = 'search:' + s.id;
    ctx.interact({
      id: flag, pos: new THREE.Vector3(s.x, 0.5, s.z), radius: 1.5, yRange: 1.8,
      label: () => '공 속을 뒤지기',
      enabled: () => !g.state.has(flag),
      use: () => { g.state.set(flag); g.audio.play('rustle', new THREE.Vector3(s.x, 0.4, s.z)); g.props.pitBump = { x: s.x, z: s.z, t: 0.8 }; s.result(); },
    });
  }
  g.syncers.push(() => { duck.visible = !g.state.has('search:s3'); });

  /* ---------------- upper walkway + stairs + slide ---------------- */
  const deck = ctx.std('deck', 0xffffff, 0.8, Tex.foamMat(['#f28fc0', '#9a6ee8'], 26));
  ctx.box(-14.15, 2.3, 2.65, 3.1, 0.3, 16.7, deck, { collide: true, uv: 0.5 });
  const post = ctx.std('post', 0xf2c14e, 0.5);
  for (const z of [-4, 0, 7.5]) ctx.box(-12.8, 0, z, 0.22, 2.3, 0.22, post, { collide: true });
  const net = ctx.mat('netmat', () => new THREE.MeshStandardMaterial({ map: Tex.net(), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9 }));
  const railSeg = (z0: number, z1: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(z1 - z0, 1.0), net);
    (m.material as THREE.MeshStandardMaterial).map!.repeat.set(8, 2);
    m.rotation.y = Math.PI / 2;
    ctx.add(m, -12.6, 3.1, (z0 + z1) / 2, Math.PI / 2);
    ctx.box(-12.6, 3.55, (z0 + z1) / 2, 0.1, 0.1, z1 - z0, post);
    ctx.collider(-12.6, 2.6, (z0 + z1) / 2, 0.12, 1.0, z1 - z0, 'none');
  };
  railSeg(-5.7, 3); railSeg(5, 11);
  // stairs
  const stepMat = ctx.std('step', 0xffffff, 0.7, Tex.foamMat(['#6ccf6a', '#3cb4e5'], 27));
  for (let i = 1; i <= 10; i++) ctx.box(-14.15, 0, 19.4 - 0.84 * (i - 0.5), 3.1, 0.26 * i, 0.84, stepMat, { collide: true, uv: 0.5 });
  const sidePanel = ctx.std('sidepanel', 0x3cb4e5, 0.6);
  ctx.box(-12.55, 0, 15.2, 0.12, 1.0, 8.4, sidePanel, { collide: true });
  ctx.collider(-12.55, 1.0, 15.2, 0.12, 2.6, 8.4, 'none');
  // slide
  const slideMat = ctx.std('slide', 0xf2c14e, 0.25, null, { metalness: 0.1 });
  const L = Math.hypot(4.6, 2.05), ang = Math.atan2(2.05, 4.6);
  const slide = new THREE.Group();
  const bedM = new THREE.Mesh(new THREE.BoxGeometry(L, 0.08, 1.1), slideMat);
  slide.add(bedM);
  for (const s of [-0.58, 0.58]) { const r = new THREE.Mesh(new THREE.BoxGeometry(L, 0.3, 0.08), ctx.std('slideRail', 0xe94b5a, 0.4)); r.position.set(0, 0.12, s); slide.add(r); }
  slide.rotation.z = -ang;
  ctx.add(slide, -12.6 + 4.6 / 2, (2.6 + 0.55) / 2, 4);
  ctx.box(-8.7, 0, 4, 0.18, 0.6, 0.18, post);
  ctx.interact({
    id: 'slide1', pos: new THREE.Vector3(-13.2, 3.4, 4), radius: 1.5, yRange: 1.2, label: () => '미끄럼틀 타기',
    enabled: () => true,
    use: () => g.ride([new THREE.Vector3(-12.9, 2.6, 4), new THREE.Vector3(-10.5, 1.6, 4), new THREE.Vector3(-8.2, 0.55, 4), new THREE.Vector3(-7.2, 0, 4)], 1.3),
  });
  g.props.slides.push({ from: new THREE.Vector3(-12.7, 2.75, 4), to: new THREE.Vector3(-7.6, 0.6, 4), area: 2 });

  ctx.pickup('part_fuse', 'part_fuse', -14.6, 2.62, -4.6, itemMesh('part', 0xd8d0c0), { label: '퓨즈 줍기', onTake: () => g.onPartTaken() });
  ctx.pickup('diary_2', 'diary_2', -15.3, 2.62, 9.5, itemMesh('diary'), { label: '일기장 조각 줍기', onTake: () => g.readDoc('diary_2') });

  /* ---------------- toy chest (small key) ---------------- */
  const chestMat = ctx.std('chest', 0xffffff, 0.7, Tex.wood(28, '#c0603a'));
  ctx.box(12.5, 0, 17.6, 1.4, 0.62, 0.8, chestMat, { collide: true });
  const lid = new THREE.Group();
  lid.position.set(12.5, 0.62, 17.2);
  const lidM = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.12, 0.85), chestMat);
  lidM.position.set(0, 0.06, 0.42);
  lidM.castShadow = true;
  lid.add(lidM);
  area.group.add(lid);
  signPlane(ctx, ['장난감 상자', '열쇠는 오리가 지켜요 ♪'], 12.5, 0.32, 17.18, 1.2, 0.45, Math.PI, { bg: '#fff3c8', fg: '#7a3a10', font: 40 });
  ctx.interact({
    id: 'chest', pos: new THREE.Vector3(12.5, 0.8, 16.6), radius: 1.6,
    label: () => (g.state.has('open:chest') ? '' : '장난감 상자 열기'),
    enabled: () => !g.state.has('open:chest'),
    use: () => {
      if (!g.inventory.has('small_key')) { g.audio.play('door_locked', lid.position); g.hud.message('작은 자물쇠로 잠겨 있다. 장난감 열쇠가 필요하다.'); return; }
      g.inventory.remove('small_key');
      g.state.set('open:chest');
      lid.rotation.x = -1.9;
      g.audio.play('creak', lid.position);
      g.giveItem('part_coil');
      g.onPartTaken();
    },
  });
  g.syncers.push(() => { lid.rotation.x = g.state.has('open:chest') ? -1.9 : 0; });

  /* ---------------- playhouse (hide spot) ---------------- */
  const houseMat = ctx.std('house', 0xf6e8d0, 0.8);
  const roofMat = ctx.std('roof', 0xe94b5a, 0.7);
  ctx.box(10.5, 0, 12, 2.6, 2.0, 2.6, houseMat, { collide: true });
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.1, 1.3, 4), roofMat);
  roof.rotation.y = Math.PI / 4; roof.castShadow = true;
  ctx.add(roof, 10.5, 2.65, 12);
  ctx.box(9.18, 0, 12, 0.05, 1.5, 0.9, ctx.std('housedoor', 0x6a3a20, 0.8), { cast: false });
  ctx.box(9.18, 1.2, 13.0, 0.05, 0.5, 0.5, ctx.std('housewin', 0x101820, 0.2), { cast: false });
  hideSpot(ctx, { id: 'playhouse', label: '인형의 집에 숨기', view: new THREE.Vector3(10.2, 1.1, 12.6), look: new THREE.Vector3(3, 1, 13.5), exit: new THREE.Vector3(8.6, 0, 12) }, new THREE.Vector3(8.9, 1, 12));
  ctx.pickup('part_cable', 'part_cable', 8.7, 0.02, 13.6, itemMesh('part', 0x3a6ad0), { label: '전선 뭉치 줍기', onTake: () => g.onPartTaken() });

  /* ---------------- generator ---------------- */
  const genMat = ctx.std('gen', 0xffffff, 0.5, Tex.metal(29, '#5f7a5a'));
  ctx.box(14, 0, 6, 2.2, 1.5, 2.6, genMat, { collide: true });
  ctx.box(14.6, 1.5, 5.2, 0.3, 5.2, 0.3, ctx.std('pipe', 0x555555, 0.4, null, { metalness: 0.7 }));
  const panelTex = Tex.sign(['비상 발전기', 'GENERATOR'], { w: 256, h: 128, font: 34, bg: '#f2c14e', fg: '#111' });
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.6), new THREE.MeshStandardMaterial({ map: panelTex, roughness: 0.6 }));
  ctx.add(panel, 12.88, 1.05, 6, -Math.PI / 2, false);
  const genLamp = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2020, emissiveIntensity: 0.8 });
  const lampM = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), genLamp);
  lampM.position.set(12.88, 1.42, 6.5);
  area.group.add(lampM);
  ctx.interact({
    id: 'generator', pos: new THREE.Vector3(12.3, 1, 6), radius: 1.8,
    label: () => (g.state.has('power') ? '발전기 (작동 중)' : '발전기 조사'),
    enabled: () => true,
    use: () => g.useGenerator(),
  });
  g.syncers.push(() => { const on = g.state.has('power'); genLamp.emissive.setHex(on ? 0x20ff40 : 0xff2020); });
  // cables to the shutter
  const cable = ctx.std('cable', 0x111111, 0.6);
  ctx.box(7.5, 0, 6, 9.5, 0.05, 0.08, cable, { cast: false });
  ctx.box(2.8, 0, 0.3, 0.08, 0.05, 11.4, cable, { cast: false });

  /* ---------------- shutter to the jungle gym ---------------- */
  const shutter = ctx.door('shutter', 'shutter', 0, 0, -6, 3, 3, 'x', ctx.std('shutterMat', 0xffffff, 0.6, Tex.shutter(), { metalness: 0.4 }));
  ctx.interact({
    id: 'shutter', pos: new THREE.Vector3(0, 1.3, -5.2), radius: 1.8, label: () => '셔터 조사',
    enabled: () => !shutter.open,
    use: () => { g.audio.play('door_locked', shutter.pivot.position); g.hud.message('셔터가 내려져 있다. 전기가 들어와야 움직일 것 같다.'); },
  });
  signPlane(ctx, ['정글짐 JUNGLE GYM'], 0, 3.4, -5.66, 2.6, 0.5, 0, { bg: '#6ccf6a', fg: '#fff', font: 56 });
  g.syncers.push(() => shutter.setOpen(g.state.has('power'), true));

  /* ---------------- decoration ---------------- */
  const mural = new THREE.Mesh(new THREE.PlaneGeometry(10, 5), new THREE.MeshStandardMaterial({ map: Tex.mural(30), roughness: 0.9 }));
  ctx.add(mural, 15.68, 4, 6, -Math.PI / 2, false);
  const mural2 = new THREE.Mesh(new THREE.PlaneGeometry(10, 5), new THREE.MeshStandardMaterial({ map: Tex.mural(31), roughness: 0.9 }));
  ctx.add(mural2, 7, 4, 19.68, Math.PI, false);
  foamShape(ctx, 'cyl', -5, 16, 0.9, 0xe94b5a);
  foamShape(ctx, 'wedge', -2, 16.5, 1.2, 0x3cb4e5);
  foamShape(ctx, 'cube', 6.5, -3.5, 0.9, 0xf2c14e);
  foamShape(ctx, 'cube', 7.4, -3.2, 0.7, 0x6ccf6a);
  foamShape(ctx, 'cyl', -10.5, -3.6, 0.8, 0x9a6ee8);
  blockPile(ctx, 2.5, 16.5, 10);
  blockPile(ctx, -6, -3.8, 8);
  // rocking horse
  const horse = new THREE.Group();
  const hm = ctx.std('horse', 0xf28fc0, 0.6);
  const hb = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.6, 6, 10), hm); hb.rotation.z = Math.PI / 2; hb.position.y = 0.55; horse.add(hb);
  const hh = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.3, 6, 10), hm); hh.position.set(0.45, 0.85, 0); hh.rotation.z = -0.5; horse.add(hh);
  const rocker = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.03, 6, 20, Math.PI * 0.6), ctx.std('rocker', 0x8a5a35, 0.7));
  rocker.rotation.z = Math.PI * 1.2; rocker.position.y = 0.85; horse.add(rocker);
  horse.traverse((c) => { if ((c as THREE.Mesh).isMesh) (c as THREE.Mesh).castShadow = true; });
  horse.position.set(-6.5, 0, 14.5);
  area.group.add(horse);
  g.props.rockers.push(horse);
  // plush toys scattered
  const kinds: PlushKind[] = ['bear', 'rabbit', 'cat', 'duck'];
  const plushPos = [[-11, 18], [6, 18.6], [14.5, 12], [-3, -3.5], [13, -4.6], [-7.5, 13], [11, 3]];
  plushPos.forEach(([x, z], i) => {
    const p = createPlush(kinds[i % 4], 1.2);
    p.rotation.y = Math.random() * 6;
    if (i % 3 === 0) p.rotation.z = 1.3;
    ctx.add(p, x, 0, z, Math.random() * 6, false);
    g.props.dolls.push({ obj: p, area: 2 });
  });
  // toy piano (music source)
  const piano = ctx.std('piano', 0xe94b5a, 0.4);
  ctx.box(9.5, 0, -4.8, 1.4, 0.7, 0.6, piano, { collide: true });
  for (let k = 0; k < 10; k++) ctx.box(8.9 + k * 0.13, 0.7, -4.6, 0.11, 0.03, 0.25, ctx.std('key' + (k % 2), k % 2 ? 0xffffff : 0xf8f8f8, 0.4), { cast: false });
  g.props.musicSpots.push({ pos: new THREE.Vector3(9.5, 0.8, -4.8), area: 2 });
  ctx.pickup('bat_b1', 'battery', 14.5, 0.02, -4.2, itemMesh('battery'), { label: '건전지 줍기' });
  ctx.pickup('bat_b2', 'battery', -11.5, 0.02, 18.5, itemMesh('battery'), { label: '건전지 줍기' });
  // signs
  signPlane(ctx, ['미끄럼틀은 한 명씩!'], -15.68, 4.2, 4, 2, 0.6, Math.PI / 2, { bg: '#fff', fg: '#3cb4e5', font: 48 });
  // beach balls
  for (let i = 0; i < 6; i++) {
    const bb = new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 10), ctx.std('beach' + i, KID_COLORS[i], 0.4));
    bb.castShadow = true;
    ctx.add(bb, -14 + Math.random() * 26, 0.25, 14 + Math.random() * 5);
  }

  const car = toyCar(0x3cb4e5);
  car.position.set(6, 0, 16);
  car.rotation.y = -Math.PI / 2;
  area.group.add(car);
  g.props.cars.push({ obj: car, path: [new THREE.Vector3(6, 0, 16), new THREE.Vector3(-6, 0, 15), new THREE.Vector3(-10.5, 0, 10), new THREE.Vector3(-10.5, 0, -2.5), new THREE.Vector3(7.5, 0, -2.5), new THREE.Vector3(7.5, 0, 9), new THREE.Vector3(6, 0, 16)], area: 2 });

  /* ---------------- lights ---------------- */
  ctx.light(-4, 6.6, 14, 0x60d8ff, 4, 13, 0.6);
  ctx.light(8, 6.6, -2, 0xff70b0, 3.5, 12, 0.8);
  const p1 = ctx.light(-4, 6.6, 5, 0xfff2d8, 12, 17, 0.15, true, false);
  const p2 = ctx.light(8, 6.6, 8, 0xfff2d8, 12, 17, 0.25, true, false);
  const p3 = ctx.light(-12, 6.6, 15, 0xffe0b0, 9, 14, 0.4, true, false);
  const p4 = ctx.light(2, 6.6, -3, 0xfff2d8, 10, 15, 0.2, true, false);
  g.powerLights.push(p1, p2, p3, p4);

  ctx.finalizeArea();
  return area;
}
