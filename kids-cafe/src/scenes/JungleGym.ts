import * as THREE from 'three';
import type { Area, BuildCtx } from '../game/World';
import { Tex } from '../game/Textures';
import { createPlush } from '../game/Characters';
import { itemMesh, signPlane, KID_COLORS, foamShape } from './common';

/**
 * AREA 03 — 정글짐 (Multi-level jungle gym)
 * bounds x[-20,20] z[-36,-6], floor y=0, height 8
 */
export function buildJungleGym(ctx: BuildCtx): Area {
  const area: Area = {
    id: 3, name: '정글짐', en: 'AREA 03 · JUNGLE GYM',
    zones: [new THREE.Box3(new THREE.Vector3(-20, -1, -36), new THREE.Vector3(20, 9, -6))],
    group: new THREE.Group(), neighbors: [2, 4],
  };
  ctx.area = area;
  ctx.scene.add(area.group);
  const g = ctx.game;

  const floor = ctx.std('j_floor', 0xffffff, 0.9, Tex.foamMat(['#2f6a3a', '#3a5a8a', '#6a3a5a', '#3a6a6a'], 32));
  const wall = ctx.std('j_wall', 0xffffff, 0.9, Tex.wallpaper('#26304a', '#f2d24a', 'stars', 33));
  const ceil = ctx.std('j_ceil', 0xffffff, 0.95, Tex.nightSky());
  ctx.room(-20, -36, 20, -6, 0, 8, { floor, wall, ceil, uvFloor: 0.5, uvWall: 0.2 }, {
    S: [{ c: 0, w: 3, h: 3 }],
    W: [{ c: -22, w: 2.4, h: 2.6 }],
  });

  const postMat = (i: number) => ctx.std('jpost' + i, KID_COLORS[i % KID_COLORS.length], 0.45, null, { metalness: 0.2 });
  const deckMat = ctx.std('jdeck', 0xffffff, 0.8, Tex.foamMat(['#e94b5a', '#f2c14e'], 34));
  const deckMat2 = ctx.std('jdeck2', 0xffffff, 0.8, Tex.foamMat(['#3cb4e5', '#6ccf6a'], 35));
  const netMat = ctx.mat('jnet', () => {
    const t = Tex.net().clone(); t.needsUpdate = true; t.repeat.set(6, 6);
    return new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9 });
  });

  /** elevated deck with posts */
  const platform = (x0: number, x1: number, z0: number, z1: number, top: number, mat: THREE.Material, ci: number) => {
    ctx.box((x0 + x1) / 2, top - 0.25, (z0 + z1) / 2, x1 - x0, 0.25, z1 - z0, mat, { collide: true, uv: 0.5 });
    const pm = postMat(ci);
    const xs = [x0 + 0.15, x1 - 0.15];
    for (let z = z0 + 0.15; z <= z1 - 0.1; z += Math.max(2.5, (z1 - z0 - 0.3) / Math.ceil((z1 - z0) / 4))) {
      for (const x of xs) ctx.box(x, 0, z, 0.2, top + 1.0, 0.2, pm, { collide: true });
    }
    for (const x of xs) ctx.box(x, 0, z1 - 0.15, 0.2, top + 1.0, 0.2, pm, { collide: true });
    // top rails
    ctx.box(x0 + 0.15, top + 0.9, (z0 + z1) / 2, 0.08, 0.08, z1 - z0, pm);
    ctx.box(x1 - 0.15, top + 0.9, (z0 + z1) / 2, 0.08, 0.08, z1 - z0, pm);
  };
  const netWall = (x: number, z: number, len: number, along: 'x' | 'z', y: number, h: number, collide = true) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, h), netMat);
    ctx.add(m, x, y + h / 2, z, along === 'x' ? 0 : Math.PI / 2);
    if (collide) ctx.collider(x, y, z, along === 'x' ? len : 0.1, h, along === 'x' ? 0.1 : len, 'none');
  };

  // level 1 decks (top 1.6)
  platform(-12, -6, -30, -12, 1.6, deckMat, 0);
  platform(6, 12, -30, -12, 1.6, deckMat2, 2);
  // outer nets along decks (with openings for bridges)
  netWall(-12, -21, 18, 'z', 1.6, 0.9);
  netWall(12, -21, 18, 'z', 1.6, 0.9);
  netWall(-6, -26, 8, 'z', 1.6, 0.9); netWall(-6, -15, 6, 'z', 1.6, 0.9);
  netWall(6, -26, 8, 'z', 1.6, 0.9); netWall(6, -15, 6, 'z', 1.6, 0.9);
  netWall(-9, -30, 6, 'x', 1.6, 0.9); netWall(9, -30, 6, 'x', 1.6, 0.9);
  // stairs to level 1 (south end)
  const stepMat = ctx.std('jstep', 0xffffff, 0.7, Tex.foamMat(['#f28fc0', '#9a6ee8'], 36));
  for (let i = 1; i <= 6; i++) {
    const z = -7.6 - 0.73 * (i - 0.5);
    ctx.box(-10.8, 0, z, 2.4, 0.267 * i, 0.73, stepMat, { collide: true, uv: 0.5 });
    ctx.box(10.8, 0, z, 2.4, 0.267 * i, 0.73, stepMat, { collide: true, uv: 0.5 });
  }
  // bridges (net bridges at 1.6)
  const bridgeMat = ctx.std('jbridge', 0xffffff, 0.9, Tex.fabric('#c8b890', 37));
  ctx.box(-4.25, 1.5, -21, 3.5, 0.1, 2, bridgeMat, { collide: true, uv: 1 });
  ctx.box(4.25, 1.5, -21, 3.5, 0.1, 2, bridgeMat, { collide: true, uv: 1 });
  for (const sx of [-4.25, 4.25]) { netWall(sx, -22, 3.5, 'x', 1.6, 0.8); netWall(sx, -20, 3.5, 'x', 1.6, 0.8); }
  // central level 1 platform
  platform(-2.5, 2.5, -24, -18, 1.6, deckMat, 4);
  netWall(0, -18, 5, 'x', 1.6, 0.9);
  // central stairs up to level 2 (top 3.2)
  for (let i = 1; i <= 6; i++) {
    const top = 1.6 + 0.267 * i;
    ctx.box(0, top - 0.3, -24 - 0.5 * (i - 0.5), 2, 0.3, 0.5, stepMat, { collide: true, uv: 0.5 });
  }
  netWall(-1.05, -25.5, 3, 'z', 1.6, 2.4);
  netWall(1.05, -25.5, 3, 'z', 1.6, 2.4);
  platform(-3, 3, -30, -27, 3.2, deckMat2, 5);
  netWall(0, -30, 6, 'x', 3.2, 1.0);
  netWall(-3, -28.5, 3, 'z', 3.2, 1.0);
  // roof over level 2 (tent)
  const tent = new THREE.Mesh(new THREE.ConeGeometry(4.6, 2, 4, 1, true), ctx.std('tent', 0xe94b5a, 0.8, null, { side: THREE.DoubleSide }));
  tent.rotation.y = Math.PI / 4;
  ctx.add(tent, 0, 5.6, -28.5);
  for (const [x, z] of [[-2.85, -29.85], [2.85, -29.85], [-2.85, -27.15], [2.85, -27.15]]) ctx.box(x, 3.2, z, 0.12, 1.6, 0.12, postMat(1));

  /* ---------------- level 2: capsule machine + colour panel ---------------- */
  const capM = ctx.std('bigcap', 0x9a6ee8, 0.4);
  ctx.box(-2.1, 3.2, -29.3, 0.9, 1.0, 0.8, capM, { collide: true });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), ctx.mat('glass', () => new THREE.MeshStandardMaterial({ color: 0x223338, roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.45 })));
  ctx.add(dome, -2.1, 4.6, -29.3);
  for (let i = 0; i < 8; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), ctx.std('cap' + (i % 6), KID_COLORS[i % 6], 0.4));
    ctx.add(b, -2.1 + (Math.random() - 0.5) * 0.5, 4.35 + Math.random() * 0.3, -29.3 + (Math.random() - 0.5) * 0.5);
  }
  const panelBase = ctx.std('cpanel', 0x2a2a30, 0.5);
  ctx.box(0.4, 3.2, -29.65, 1.6, 1.25, 0.25, panelBase, { collide: true });
  const btnMats: THREE.MeshStandardMaterial[] = [];
  const btnCols = [0xe94b5a, 0xf2c14e, 0x6ccf6a, 0x3cb4e5];
  btnCols.forEach((c, i) => {
    const m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.15, roughness: 0.3 });
    btnMats.push(m);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 16), m);
    b.rotation.x = Math.PI / 2;
    b.position.set(-0.15 + i * 0.37, 4.15, -29.5);
    area.group.add(b);
  });
  g.props.colorButtons = btnMats;
  signPlane(ctx, ['색깔 기억 게임!', '불빛 순서대로 누르면 선물이 나와요'], 0.4, 4.7, -29.51, 1.6, 0.45, 0, { bg: '#fff', fg: '#9a3ad0', font: 34 });
  ctx.interact({
    id: 'colorpanel', pos: new THREE.Vector3(0.4, 4.0, -28.7), radius: 1.6, label: () => '색깔 기억 게임 하기',
    enabled: () => !g.state.has('solved:simon'),
    use: () => g.openPuzzle('simon', () => {
      g.state.set('solved:simon');
      g.audio.play('success', new THREE.Vector3(-2.1, 4, -29.3));
      setTimeout(() => g.audio.play('click', new THREE.Vector3(-2.1, 3.5, -29.3)), 600);
      g.hud.message('뽑기 기계에서 캡슐이 굴러 나왔다!');
      cardPickup.obj.visible = true; cardPickup.sparkle.visible = true;
    }),
  });
  const cardPickup = ctx.pickup('access_card', 'access_card', -2.1, 3.42, -28.7, itemMesh('card'), {
    label: '캡슐 안의 출입 카드 줍기',
    onTake: () => g.story('card_taken'),
  });
  const cardEnabled = cardPickup.interact.enabled;
  cardPickup.interact.enabled = () => cardEnabled() && g.state.has('solved:simon');
  g.syncers.push(() => {
    const vis = g.state.has('solved:simon') && !g.state.has('took:access_card');
    cardPickup.obj.visible = vis; cardPickup.sparkle.visible = vis;
  });
  ctx.pickup('photo_3', 'photo_3', 2.4, 3.21, -27.6, itemMesh('photo'), { label: '폴라로이드 사진 줍기', onTake: () => g.readDoc('photo_3') });

  /* ---------------- tube slide from level 2 to the ground ---------------- */
  const tubeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(3.2, 3.6, -28.5), new THREE.Vector3(5.5, 3.0, -30.5), new THREE.Vector3(5.0, 2.0, -33.5),
    new THREE.Vector3(2.0, 1.2, -34.2), new THREE.Vector3(-1.5, 0.6, -33.3),
  ]);
  const tube = new THREE.Mesh(new THREE.TubeGeometry(tubeCurve, 40, 0.55, 14, false), ctx.std('tube', 0xf2c14e, 0.35, null, { side: THREE.DoubleSide, transparent: true, opacity: 0.85 }));
  tube.castShadow = true;
  ctx.add(tube, 0, 0, 0, 0, false);
  for (const t of [0.25, 0.5, 0.75]) {
    const p = tubeCurve.getPoint(t);
    ctx.box(p.x, 0, p.z, 0.2, p.y - 0.5, 0.2, postMat(3), { collide: true });
  }
  ctx.interact({
    id: 'tubeslide', pos: new THREE.Vector3(2.6, 4.0, -28.5), radius: 1.4, yRange: 1.2, label: () => '튜브 미끄럼틀 타기',
    enabled: () => true,
    use: () => g.ride(tubeCurve.getPoints(16).map((p) => p.clone().setY(p.y - 0.45)).concat([new THREE.Vector3(-2.6, 0, -33)]), 1.6),
  });
  g.props.slides.push({ from: new THREE.Vector3(3.2, 3.4, -28.5), to: new THREE.Vector3(-1.5, 0.4, -33.3), area: 3, curve: tubeCurve });

  /* ---------------- crawl tunnel (hide zone) ---------------- */
  const tunnelMat = ctx.std('tunnel', 0x3cb4e5, 0.4, null, { side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
  const tun = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 6, 16, 1, true), tunnelMat);
  tun.rotation.z = Math.PI / 2;
  tun.castShadow = true;
  ctx.add(tun, -16, 0.62, -26.3, 0);
  // rings
  for (let i = 0; i <= 4; i++) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.05, 6, 18), postMat(i));
    r.rotation.y = Math.PI / 2;
    ctx.add(r, -19 + i * 1.5, 0.62, -26.3);
  }
  ctx.collider(-16, 1.08, -26.3, 6, 0.4, 1.4, 'solid'); // roof (forces crouch)
  ctx.collider(-16, 0, -27.05, 6, 1.1, 0.1, 'solid');
  ctx.collider(-16, 0, -25.55, 6, 1.1, 0.1, 'solid');
  g.concealZones.push({ box: new THREE.Box3(new THREE.Vector3(-19, -0.5, -27), new THREE.Vector3(-13, 1.2, -25.6)), amount: 1 });
  // under the decks counts as partial concealment for crouching players
  g.concealZones.push({ box: new THREE.Box3(new THREE.Vector3(-12, -0.5, -30), new THREE.Vector3(-6, 1.2, -12)), amount: 0.7 });
  g.concealZones.push({ box: new THREE.Box3(new THREE.Vector3(6, -0.5, -30), new THREE.Vector3(12, 1.2, -12)), amount: 0.7 });
  ctx.pickup('diary_3', 'diary_3', -15.6, 0.02, -26.3, itemMesh('diary'), { label: '수첩 조각 줍기', onTake: () => g.readDoc('diary_3') });
  g.searchHints.push(new THREE.Vector3(-12.8, 0, -26.3), new THREE.Vector3(-19.3, 0, -26.3));

  /* ---------------- climbing walls, punching bags, foam ---------------- */
  const climb = ctx.std('climb', 0x2a5a8a, 0.8);
  ctx.box(19.65, 0.2, -20, 0.1, 4.5, 6, climb, { cast: false });
  for (let i = 0; i < 30; i++) {
    const hold = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), ctx.std('hold' + (i % 6), KID_COLORS[i % 6], 0.5));
    hold.scale.z = 0.5;
    ctx.add(hold, 19.58, 0.6 + Math.random() * 4, -22.8 + Math.random() * 5.6);
  }
  const bags: THREE.Object3D[] = [];
  for (let i = 0; i < 3; i++) {
    const bag = new THREE.Group();
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 3.5, 4), ctx.std('rope', 0xd8c8a0, 1));
    rope.position.y = -1.75; bag.add(rope);
    const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.9, 6, 12), ctx.std('bag' + i, KID_COLORS[i + 1], 0.8));
    b.position.y = -4.0; b.castShadow = true; bag.add(b);
    bag.position.set(15 + i * 1.5, 7.9, -33);
    area.group.add(bag);
    bags.push(bag);
  }
  ctx.collider(16.5, 3.4, -33, 4, 1.4, 0.6, 'none');
  foamShape(ctx, 'cyl', -16, -10, 1.0, 0xf2c14e);
  foamShape(ctx, 'wedge', 15, -10, 1.3, 0xe94b5a);
  foamShape(ctx, 'cube', 16.5, -26, 1.0, 0x6ccf6a);
  foamShape(ctx, 'cube', -17.5, -33, 0.9, 0x9a6ee8);
  ctx.pickup('bat_j1', 'battery', 17.5, 0.02, -8, itemMesh('battery'), { label: '건전지 줍기' });
  ctx.pickup('bat_j2', 'battery', -9.5, 1.62, -28.8, itemMesh('battery'), { label: '건전지 줍기' });
  const doll = createPlush('bear', 1.4);
  ctx.add(doll, 9, 1.6, -28.5, -0.8, false);
  g.props.dolls.push({ obj: doll, area: 3 });
  const doll2 = createPlush('rabbit', 1.1);
  ctx.add(doll2, -18.5, 0, -12, 1, false);
  g.props.dolls.push({ obj: doll2, area: 3 });
  signPlane(ctx, ['정글짐에서 뛰지 마세요'], -19.67, 3.5, -12, 2.6, 0.6, Math.PI / 2, { bg: '#f2c14e', fg: '#222', font: 44 });
  signPlane(ctx, ['파티룸 PARTY ROOM →'], -19.67, 3.1, -22, 2.4, 0.45, Math.PI / 2, { bg: '#f28fc0', fg: '#fff', font: 44 });

  /* ---------------- door to the party room ---------------- */
  ctx.frame(-20, 0, -22, 2.4, 2.6, 'z', 0xf28fc0);
  const door = ctx.door('party', 'swing', -20, 0, -22, 2.4, 2.6, 'z', ctx.std('door_party', 0xffffff, 0.6, Tex.wood(38, '#f28fc0')), -1.75);
  const reader = ctx.std('reader', 0x222222, 0.4);
  ctx.box(-19.8, 1.1, -20.3, 0.1, 0.3, 0.2, reader);
  const readerLed = new THREE.MeshStandardMaterial({ color: 0x200000, emissive: 0xff2020, emissiveIntensity: 1 });
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), readerLed);
  led.position.set(-19.72, 1.35, -20.3);
  area.group.add(led);
  ctx.interact({
    id: 'door:party', pos: new THREE.Vector3(-19.2, 1.2, -21.4), radius: 1.9,
    label: () => (g.inventory.has('access_card') ? '출입 카드 대기' : '문 열기'),
    enabled: () => !door.open,
    use: () => {
      if (!g.inventory.has('access_card')) { g.audio.play('error', door.pivot.position); g.hud.message('카드 리더기에 빨간 불이 켜져 있다. 직원 출입 카드가 필요하다.'); return; }
      g.audio.play('beep', door.pivot.position);
      readerLed.emissive.setHex(0x20ff40);
      g.state.set('open:party');
      setTimeout(() => g.audio.play('door_open', door.pivot.position), 250);
      door.setOpen(true);
      g.quest.advance(6);
    },
  });
  g.syncers.push(() => { door.setOpen(g.state.has('open:party'), true); readerLed.emissive.setHex(g.state.has('open:party') ? 0x20ff40 : 0xff2020); });

  /* ---------------- lights ---------------- */
  ctx.light(-14, 7.6, -12, 0xff4060, 6, 14, 0.5);
  ctx.light(14, 7.6, -12, 0x4080ff, 6, 14, 0.6);
  ctx.light(-14, 7.6, -30, 0x40ff80, 5, 14, 0.7);
  ctx.light(14, 7.6, -30, 0xffd040, 6, 14, 0.5);
  ctx.light(0, 7.6, -21, 0xfff0d8, 7, 15, 0.3);
  g.props.monsterALight = ctx.light(0, 7.6, -34, 0xffffff, 8, 10, 0, true, false);

  area.update = (dt, t) => {
    bags.forEach((b, i) => { b.rotation.z = Math.sin(t * 0.6 + i) * 0.05; b.rotation.x = Math.sin(t * 0.4 + i * 2) * 0.04; });
    void dt;
  };

  ctx.finalizeArea();
  return area;
}
