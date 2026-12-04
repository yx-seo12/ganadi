import * as THREE from 'three';
import type { Area, BuildCtx } from '../game/World';
import { Tex } from '../game/Textures';
import { createPlush, type PlushKind } from '../game/Characters';
import { hideSpot, itemMesh, signPlane, KID_COLORS } from './common';

export const DOLL_ORDER_SOLUTION: PlushKind[] = ['rabbit', 'bear', 'cat', 'duck'];

/**
 * AREA 04 — 파티룸 (Birthday party room)
 * bounds x[-38,-20] z[-36,-10], floor y=0, height 4.5
 */
export function buildPartyRoom(ctx: BuildCtx): Area {
  const area: Area = {
    id: 4, name: '파티룸', en: 'AREA 04 · PARTY ROOM',
    zones: [new THREE.Box3(new THREE.Vector3(-38, -1, -36), new THREE.Vector3(-20, 6, -10))],
    group: new THREE.Group(), neighbors: [3, 5],
  };
  ctx.area = area;
  ctx.scene.add(area.group);
  const g = ctx.game;

  const floor = ctx.std('p_floor', 0xffffff, 0.95, Tex.carpet(40));
  const wall = ctx.std('p_wall', 0xffffff, 0.9, Tex.wallpaper('#e8b4c4', '#fff3a0', 'balloons', 41));
  const ceil = ctx.std('p_ceil', 0x5a4a50, 0.95, Tex.concrete(42, 100));
  ctx.room(-38, -36, -20, -10, 0, 4.5, { floor, wall, ceil, uvFloor: 0.6, uvWall: 0.3 }, {
    E: [{ c: -22, w: 2.4, h: 2.6 }],
    N: [{ c: -29.5, w: 2.4, h: 2.6 }],
  });
  ctx.frame(-29.5, 0, -36, 2.4, 2.6, 'x', 0x888888);

  /* ---------------- banner ---------------- */
  const letters = 'HAPPY BIRT DAY';
  const flagCols = ['#e94b5a', '#f2c14e', '#3cb4e5', '#6ccf6a', '#f28fc0'];
  [...letters].forEach((ch, i) => {
    if (ch === ' ') return;
    const tex = Tex.sign([ch], { w: 96, h: 128, font: 80, bg: flagCols[i % 5], fg: '#fff' });
    const shape = new THREE.Shape(); shape.moveTo(-0.3, 0); shape.lineTo(0.3, 0); shape.lineTo(0, -0.7); shape.closePath();
    const geo = new THREE.ShapeGeometry(shape);
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (geo.attributes.position.getX(k) + 0.3) / 0.6, (geo.attributes.position.getY(k) + 0.7) / 0.7);
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.9 }));
    const x = -35 + i * 0.85;
    const sag = Math.sin((i / (letters.length - 1)) * Math.PI) * 0.5;
    m.rotation.z = (Math.random() - 0.5) * (i === 6 ? 0.9 : 0.15);
    ctx.add(m, x, 4.1 - sag, -35.6, 0, false);
  });

  /* ---------------- head table, cake, dolls ---------------- */
  const cloth = ctx.std('cloth', 0xffffff, 0.95, Tex.fabric('#f6e8f0', 43));
  ctx.box(-29, 0, -25, 6.2, 0.78, 1.5, cloth, { collide: true });
  // cake
  const cakeMat = ctx.std('cake', 0xfff0f4, 0.6);
  const icing = ctx.std('icing', 0xf28fc0, 0.5);
  const tiers = [[0.55, 0.28], [0.42, 0.26], [0.3, 0.24]];
  let cy = 0.78;
  tiers.forEach(([r, h], i) => {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 24), i % 2 ? icing : cakeMat);
    t.castShadow = true;
    ctx.add(t, -29, cy + h / 2, -25);
    cy += h;
  });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffb040 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 6), ctx.std('candle' + (i % 3), KID_COLORS[i % 6], 0.5));
    ctx.add(c, -29 + Math.cos(a) * 0.2, cy + 0.06, -25 + Math.sin(a) * 0.2);
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), flameMat);
    f.scale.y = 1.8;
    f.position.set(-29 + Math.cos(a) * 0.2, cy + 0.15, -25 + Math.sin(a) * 0.2);
    area.group.add(f);
  }
  ctx.light(-29, cy + 0.4, -25, 0xff9a40, 3, 7, 0.7, false);
  // plates & cups
  for (let i = 0; i < 6; i++) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.02, 14), ctx.std('plate', 0xffffff, 0.3));
    ctx.add(p, -31.5 + i, 0.79, -24.6);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.1, 10), ctx.std('cup' + (i % 6), KID_COLORS[i % 6], 0.5));
    ctx.add(cup, -31.3 + i, 0.83, -24.4);
  }
  // chairs behind the table (north side), dolls face south (the "camera" of the photo)
  const seatX = [-31.2, -29.8, -28.2, -26.8];
  seatX.forEach((x, i) => {
    const m = ctx.std('pchair' + i, KID_COLORS[i], 0.6);
    ctx.box(x, 0, -26.3, 0.5, 0.42, 0.5, m, { collide: true });
    ctx.box(x, 0.42, -26.55, 0.5, 0.55, 0.06, m);
  });
  const dollObjs = new Map<PlushKind, THREE.Group>();
  (['rabbit', 'bear', 'cat', 'duck'] as PlushKind[]).forEach((k) => {
    const d = createPlush(k, 1.25);
    area.group.add(d);
    dollObjs.set(k, d);
    g.props.dolls.push({ obj: d, area: 4 });
  });
  g.dollOrder = ['cat', 'duck', 'rabbit', 'bear'];
  const placeDolls = () => {
    g.dollOrder.forEach((k, i) => {
      const d = dollObjs.get(k)!;
      d.position.set(seatX[i], 0.42, -26.3);
      d.rotation.set(0, 0, 0);
    });
  };
  placeDolls();
  g.placeDolls = placeDolls;
  // little name cards with animal symbols (hint)
  seatX.forEach((x, i) => signPlane(ctx, [String(i + 1)], x, 0.9, -25.76, 0.2, 0.12, 0, { w: 64, h: 40, font: 26, bg: '#fff', fg: '#444' }));

  // cake box (holds the staff memo)
  const boxMat = ctx.std('cakebox', 0xffffff, 0.7, Tex.fabric('#f9d8e4', 44));
  ctx.box(-26.6, 0.78, -24.8, 0.55, 0.4, 0.55, boxMat);
  const lid = new THREE.Group();
  lid.position.set(-26.6, 1.18, -25.075);
  const lidM = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.06, 0.6), boxMat);
  lidM.position.set(0, 0.03, 0.3);
  lid.add(lidM);
  const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.07, 0.08), ctx.std('ribbon', 0xe94b5a, 0.5));
  ribbon.position.set(0, 0.03, 0.3);
  lid.add(ribbon);
  area.group.add(lid);
  ctx.interact({
    id: 'dolls', pos: new THREE.Vector3(-29, 1.0, -23.6), radius: 2.4, label: () => '인형 자리 바꾸기',
    enabled: () => !g.state.has('solved:dolls'),
    use: () => g.openPuzzle('dolls', () => {
      g.state.set('solved:dolls');
      g.audio.play('success', lid.position);
      lid.rotation.x = -2.0;
      g.audio.play('creak', lid.position, 0.5);
      g.hud.message('케이크 상자의 뚜껑이 저절로 열렸다...');
      memo.obj.visible = true; memo.sparkle.visible = true;
      g.quest.refresh();
      g.checkPartyDone();
    }),
  });
  const memo = ctx.pickup('memo_staff', 'memo_staff', -26.6, 1.0, -24.8, itemMesh('paper'), {
    label: '케이크 상자 속 메모 읽기',
    onTake: () => { g.readDoc('memo_staff'); g.quest.refresh(); },
  });
  const memoEn = memo.interact.enabled;
  memo.interact.enabled = () => memoEn() && g.state.has('solved:dolls');
  g.syncers.push(() => {
    const solved = g.state.has('solved:dolls');
    if (solved) g.dollOrder = [...DOLL_ORDER_SOLUTION];
    else g.dollOrder = ['cat', 'duck', 'rabbit', 'bear'];
    placeDolls();
    lid.rotation.x = solved ? -2.0 : 0;
    const vis = solved && !g.state.has('took:memo_staff');
    memo.obj.visible = vis; memo.sparkle.visible = vis;
  });

  /* ---------------- side tables ---------------- */
  for (const tx of [-34, -24.5]) {
    ctx.box(tx, 0, -15.5, 1.5, 0.75, 3.4, cloth, { collide: true });
    for (let i = 0; i < 3; i++) {
      for (const side of [-1, 1]) {
        const m = ctx.std('pchair' + ((i + (side > 0 ? 1 : 0)) % 4), KID_COLORS[(i + (side > 0 ? 1 : 0)) % 4], 0.6);
        ctx.box(tx + side * 1.15, 0, -16.6 + i * 1.1, 0.45, 0.4, 0.45, m, { collide: true });
      }
      const hat = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.25, 12), ctx.std('hat' + i, KID_COLORS[i + 2], 0.6));
      ctx.add(hat, tx + (Math.random() - 0.5) * 0.8, 0.88, -16.6 + i * 1.1);
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.02, 14), ctx.std('plate', 0xffffff, 0.3));
      ctx.add(p, tx + 0.4, 0.76, -16.3 + i * 1.1);
    }
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.2, 18), ctx.std('cake2', 0x6a4030, 0.6));
    ctx.add(c, tx, 0.85, -14.6);
  }
  hideSpot(ctx, { id: 'table', label: '테이블보 아래에 숨기', view: new THREE.Vector3(-34, 0.45, -14.0), look: new THREE.Vector3(-29, 0.4, -20), exit: new THREE.Vector3(-32.6, 0, -15.5) }, new THREE.Vector3(-33, 0.8, -15.5), 1.4);
  g.searchHints.push(new THREE.Vector3(-32.6, 0, -15.5));

  /* ---------------- photo board (old photos & records) ---------------- */
  ctx.box(-37.65, 1.0, -22, 0.08, 1.4, 2.6, ctx.std('cork', 0xb08a5a, 0.95, Tex.wood(45, '#b08a5a')), { cast: false });
  for (let i = 0; i < 9; i++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.28), ctx.std('pinphoto' + (i % 3), [0xd8d0c0, 0xc8c0e0, 0xe0c8c8][i % 3], 0.8));
    ctx.add(p, -37.6, 1.3 + (i % 3) * 0.38, -22.9 + Math.floor(i / 3) * 0.75 + (Math.random() - 0.5) * 0.1, Math.PI / 2 + (Math.random() - 0.5) * 0.1);
  }
  signPlane(ctx, ['우리들의 추억 ♡'], -37.6, 2.65, -22, 1.6, 0.35, Math.PI / 2, { bg: '#fff', fg: '#e94b5a', font: 40 });
  ctx.pickup('photo_1', 'photo_1', -37.4, 1.4, -21.2, itemMesh('photo'), {
    label: '게시판의 생일 파티 사진 떼기',
    onTake: () => { g.readDoc('photo_1'); g.story('photo_taken'); g.checkPartyDone(); },
  });
  signPlane(ctx, ['[신문] 해피랜드 키즈카페', '아동 실종 사건 수사 종결', '"정전 중 사고 없었다"'], -37.66, 1.5, -18.5, 1.3, 0.9, Math.PI / 2, { bg: '#e8e2d0', fg: '#222', font: 30 });
  ctx.interact({
    id: 'newspaper', pos: new THREE.Vector3(-37, 1.4, -18.5), radius: 1.6, label: () => '신문 기사 읽기', enabled: () => true,
    use: () => g.showText('오래된 신문 기사', '[2016년 6월 21일]\n\n해피랜드 키즈카페 아동 실종 사건, 수사 종결\n\n지난 13일 정전 사고 당시 실종된 아동 3명의 행방은 여전히 확인되지 않았다.\n업체 측은 "정전 중 사고는 없었다"고 밝혔으며,\n당시 근무하던 직원 박모 씨 역시 실종 상태다.\n\n키즈카페는 무기한 휴업에 들어갔다.'),
  });

  /* ---------------- gifts & the giant gift box ---------------- */
  for (let i = 0; i < 7; i++) {
    const s = 0.3 + Math.random() * 0.4;
    const col = KID_COLORS[i % 6];
    const b = ctx.box(-35.6 + (Math.random() - 0.5) * 2, 0, -32 + (Math.random() - 0.5) * 2, s, s, s, ctx.std('gift' + col, col, 0.6), { collide: s > 0.5 });
    b.rotation.y = Math.random();
  }
  ctx.pickup('diary_4', 'diary_4', -34.4, 0.02, -31.0, itemMesh('diary'), { label: '선물 사이의 일기장 조각 줍기', onTake: () => { g.readDoc('diary_4'); g.checkPartyDone(); } });
  const giant = ctx.std('giantgift', 0x9a6ee8, 0.6);
  ctx.box(-36.3, 0, -12.2, 2.4, 2.0, 2.4, giant, { collide: true });
  ctx.box(-36.3, 0, -10.98, 0.3, 2.02, 0.02, ctx.std('ribbon', 0xe94b5a, 0.5), { cast: false });
  const giantLid = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.25, 2.6), giant);
  giantLid.position.set(-36.3, 2.12, -12.2);
  giantLid.castShadow = true;
  area.group.add(giantLid);
  g.props.giantLid = giantLid;

  /* ---------------- balloons ---------------- */
  const balloons: THREE.Object3D[] = [];
  const stringMat = new THREE.LineBasicMaterial({ color: 0xdddddd });
  for (let i = 0; i < 26; i++) {
    const bg = new THREE.Group();
    const col = KID_COLORS[i % 6];
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), ctx.std('balloon' + col, col, 0.25, null, { metalness: 0.05 }));
    b.scale.y = 1.2;
    b.castShadow = true;
    bg.add(b);
    const s = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -0.26, 0), new THREE.Vector3(0.05, -1.2, 0.02), new THREE.Vector3(-0.03, -2.0, 0)]), stringMat);
    bg.add(s);
    const floorBalloon = i > 21;
    bg.position.set(-37 + Math.random() * 16, floorBalloon ? 0.22 : 3.6 + Math.random() * 0.5, -35 + Math.random() * 24);
    if (floorBalloon) { b.scale.set(0.8, 0.5, 0.8); s.visible = false; }
    bg.userData.baseY = bg.position.y;
    bg.userData.phase = Math.random() * 10;
    area.group.add(bg);
    balloons.push(bg);
  }
  g.props.balloons = balloons;
  // mirror ball (reflective)
  const mirror = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 2), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.12, flatShading: true }));
  mirror.position.set(-29, 4.05, -20);
  area.group.add(mirror);

  /* ---------------- staff door + keypad ---------------- */
  const door = ctx.door('staff', 'swing', -29.5, 0, -36, 2.4, 2.6, 'x', ctx.std('door_staff', 0xffffff, 0.5, Tex.metal(46, '#7a8088')), -1.75);
  signPlane(ctx, ['관계자 외 출입금지', 'STAFF ONLY'], -29.5, 3.05, -35.66, 2.0, 0.5, 0, { bg: '#aa2020', fg: '#fff', font: 40 });
  const keypad = ctx.std('keypad', 0x222222, 0.4);
  ctx.box(-27.7, 1.1, -35.72, 0.3, 0.42, 0.06, keypad);
  const kled = new THREE.MeshStandardMaterial({ color: 0x200000, emissive: 0xff2020, emissiveIntensity: 1 });
  const kl = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), kled);
  kl.position.set(-27.7, 1.47, -35.66);
  area.group.add(kl);
  ctx.interact({
    id: 'keypad', pos: new THREE.Vector3(-28.2, 1.2, -35.0), radius: 1.9, label: () => '비밀번호 입력',
    enabled: () => !door.open,
    use: () => g.openPuzzle('keypad', () => {
      g.state.set('open:staff');
      kled.emissive.setHex(0x20ff40);
      g.audio.play('unlock', door.pivot.position);
      setTimeout(() => g.audio.play('door_open', door.pivot.position), 300);
      door.setOpen(true);
      g.quest.advance(8);
    }),
  });
  g.syncers.push(() => { door.setOpen(g.state.has('open:staff'), true); kled.emissive.setHex(g.state.has('open:staff') ? 0x20ff40 : 0xff2020); });

  ctx.pickup('bat_p1', 'battery', -21, 0.02, -34.8, itemMesh('battery'), { label: '건전지 줍기' });

  /* ---------------- lights ---------------- */
  ctx.light(-34, 4.35, -16, 0xff80b0, 5, 10, 0.5);
  ctx.light(-24, 4.35, -30, 0xffa0c0, 4, 10, 0.8);
  ctx.light(-24, 4.35, -14, 0xfff0e0, 4, 10, 0.4);
  ctx.light(-29, 3.5, -34.5, 0xff3030, 2, 6, 0.2, false);

  area.update = (dt, t) => {
    for (const b of balloons) {
      if (!b.visible) continue;
      b.position.y = b.userData.baseY + Math.sin(t * 0.8 + b.userData.phase) * 0.06;
      b.rotation.z = Math.sin(t * 0.5 + b.userData.phase) * 0.08;
    }
    mirror.rotation.y += dt * 0.4;
  };

  ctx.finalizeArea();
  return area;
}
