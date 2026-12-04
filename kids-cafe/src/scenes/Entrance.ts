import * as THREE from 'three';
import type { Area, BuildCtx } from '../game/World';
import { Tex } from '../game/Textures';
import { createPlush } from '../game/Characters';
import { hideSpot, itemMesh, signPlane, KID_COLORS, toyCar } from './common';

/**
 * AREA 01 — 안내 데스크 (Entrance / reception)
 * bounds x[-10,10] z[20,34], floor y=0, height 4
 * plus a small exterior used by the intro cinematic (z 34..46)
 */
export function buildEntrance(ctx: BuildCtx): Area {
  const area: Area = {
    id: 1, name: '안내 데스크', en: 'AREA 01 · RECEPTION',
    zones: [new THREE.Box3(new THREE.Vector3(-10, -1, 20), new THREE.Vector3(10, 5, 46))],
    group: new THREE.Group(), neighbors: [2],
  };
  ctx.area = area;
  ctx.scene.add(area.group);
  const g = ctx.game;

  const floor = ctx.std('e_floor', 0xffffff, 0.55, Tex.tiles('#d8cfc0', '#8f8676', 12));
  const wall = ctx.std('e_wall', 0xffffff, 0.9, Tex.wallpaper('#cdbb96', '#e38aa4', 'stars', 13));
  const ceil = ctx.std('e_ceil', 0x6a6a66, 0.95, Tex.concrete(14, 120));
  ctx.room(-10, 20, 10, 34, 0, 4, { floor, wall, ceil, uvFloor: 0.5, uvWall: 0.33 }, {
    N: [{ c: 0, w: 2.4, h: 2.6 }],
    S: [{ c: 0, w: 3, h: 2.8 }],
  });
  ctx.frame(0, 0, 20, 2.4, 2.6, 'x', 0xf2c14e);
  ctx.frame(0, 0, 34, 3, 2.8, 'x', 0x3cb4e5);

  /* ---------------- exterior (intro only) ---------------- */
  const asphalt = ctx.std('asphalt', 0x2a2a2c, 0.95, Tex.concrete(15, 60));
  ctx.box(0, -0.3, 40, 30, 0.3, 12, asphalt, { collide: 'floor', uv: 0.3, cast: false });
  const facade = ctx.std('facade', 0xffffff, 0.8, Tex.wallpaper('#e9d9b8', '#3cb4e5', 'stripes', 16));
  ctx.box(-8.5, 0, 34.35, 13, 6, 0.4, facade, { uv: 0.25, cast: false });
  ctx.box(8.5, 0, 34.35, 13, 6, 0.4, facade, { uv: 0.25, cast: false });
  ctx.box(0, 2.8, 34.35, 4, 3.2, 0.4, facade, { uv: 0.25, cast: false });
  // awning stripes
  for (let i = 0; i < 8; i++) {
    const m = ctx.std('awn' + (i % 2), i % 2 ? 0xffffff : 0xe94b5a, 0.8);
    ctx.box(-3.5 + i + 0.5, 3.0, 35.1, 1, 0.12, 1.4, m, { cast: false });
  }
  const sign = signPlane(ctx, ['해피랜드 키즈카페', 'HAPPY LAND KIDS CAFE'], 0, 4.6, 34.6, 7, 1.4, 0, { bg: '#1d2a3a', fg: '#ffd34e', font: 56, border: '#f28fc0' }, 0.9);
  const signLight = ctx.light(0, 4.3, 36.5, 0xffc0d0, 6, 9, 0.9, false);
  signLight.fixture = sign.material as THREE.MeshStandardMaterial;
  signLight.fixtureBase = 0.9;
  // street lamp
  const pole = ctx.std('pole', 0x333333, 0.5, null, { metalness: 0.6 });
  ctx.box(6, 0, 41, 0.15, 5, 0.15, pole);
  ctx.box(5.2, 5, 41, 1.8, 0.1, 0.25, pole);
  ctx.light(4.5, 4.8, 41, 0xffb070, 12, 14, 0.35);
  // trash, cones
  const cone = ctx.std('cone', 0xff6a1a, 0.6);
  for (const [x, z] of [[-3, 37], [-2.3, 37.6]]) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.6, 12), cone); c.castShadow = true; ctx.add(c, x, 0.3, z);
  }
  ctx.collider(0, 0, 46, 30, 4, 0.4);
  ctx.collider(-15, 0, 40, 0.4, 4, 12);
  ctx.collider(15, 0, 40, 0.4, 4, 12);

  /* ---------------- locked front glass doors ---------------- */
  const glass = ctx.mat('glass', () => new THREE.MeshStandardMaterial({ color: 0x223338, roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.45 }));
  const front = ctx.door('front', 'slide', 0, 0, 34, 3, 2.8, 'x', glass);
  front.setOpen(false, true);
  const chainMat = ctx.std('chain', 0x777777, 0.4, null, { metalness: 0.9 });
  ctx.box(0, 1.1, 33.75, 1.2, 0.06, 0.06, chainMat, { dynamic: true });
  const padlock = ctx.box(0, 0.95, 33.72, 0.16, 0.2, 0.1, ctx.std('padlock', 0xb08a30, 0.3, null, { metalness: 0.8 }));
  padlock.castShadow = false;
  ctx.interact({
    id: 'frontdoor', pos: new THREE.Vector3(0, 1.2, 33.2), radius: 1.8, label: () => '출입문 조사',
    enabled: () => g.state.stage < 11,
    use: () => { g.audio.play('door_locked', new THREE.Vector3(0, 1, 33.8)); g.hud.message('문이 밖에서 사슬로 잠겨 있다. 나갈 수 없다...'); },
  });

  /* ---------------- reception desk ---------------- */
  const deskMat = ctx.std('desk', 0xffffff, 0.6, Tex.wood(17, '#d9d2c6'));
  const deskFront = ctx.std('deskfront', 0xf28fc0, 0.7);
  const top = ctx.std('desktop', 0xf2efe6, 0.35);
  ctx.box(-4, 0, 24.8, 5, 1.05, 0.6, deskFront, { collide: true });
  ctx.box(-6.8, 0, 23.0, 0.6, 1.05, 3, deskFront, { collide: true });
  ctx.box(-4.2, 1.05, 24.75, 5.6, 0.06, 0.9, top);
  ctx.box(-6.8, 1.05, 23.0, 0.9, 0.06, 3, top);
  for (let i = 0; i < 5; i++) {
    const col = KID_COLORS[i];
    ctx.box(-6 + i, 0.15, 25.12, 0.7, 0.7, 0.04, ctx.std('deskdot' + col, col, 0.6), { cast: false });
  }
  ctx.box(-4, 0, 20.6, 5.5, 1.0, 0.6, deskMat, { collide: true });
  // monitor, keyboard, bell, papers
  const dark = ctx.std('dark', 0x1a1a1a, 0.5);
  ctx.box(-3, 1.11, 24.6, 0.5, 0.35, 0.06, dark);
  ctx.box(-3, 1.11, 24.75, 0.12, 0.08, 0.12, dark);
  ctx.box(-3, 1.11, 24.35, 0.45, 0.02, 0.15, dark);
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), ctx.std('bell', 0xd0b060, 0.3, null, { metalness: 0.9 }));
  ctx.add(bell, -5.6, 1.11, 24.9);
  for (let i = 0; i < 6; i++) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.004, 0.28), ctx.std('paper', 0xe6dcc4, 0.9));
    ctx.add(p, -4.5 + Math.random() * 1.2, 1.115 + i * 0.002, 24.6 + Math.random() * 0.3, Math.random() * 3);
  }
  signPlane(ctx, ['안내 INFORMATION'], -4, 3.0, 20.32, 3, 0.6, 0, { bg: '#2a8f8a', fg: '#fff', font: 60 }, 0.4);
  const neon = ctx.light(-4, 2.6, 21.5, 0xff7ab0, 3, 6, 0.6, false);
  const neonSign = signPlane(ctx, ['♡ 해피랜드 ♡'], -4, 3.55, 20.32, 2.4, 0.5, 0, { bg: '#000', fg: '#ff7ab0', font: 70, stain: false }, 1.2);
  neon.fixture = neonSign.material as THREE.MeshStandardMaterial; neon.fixtureBase = 1.2;

  // drawer -> memo
  ctx.pickup('memo_desk', 'memo_desk', -4.8, 1.12, 24.45, itemMesh('paper'), { label: '데스크 위 메모 읽기', onTake: () => g.readDoc('memo_desk') });
  ctx.pickup('bat_e1', 'battery', -6.7, 1.12, 22.4, itemMesh('battery'), { label: '건전지 줍기' });

  /* ---------------- 이용 안내판 (info board) ---------------- */
  const board = signPlane(ctx, ['♡ 이용 안내 ♡', '1. 보호자와 함께 입장', '2. 양말 착용 필수', '3. 지하 출입 금지', '★ 행운 신발장: 7번 ★'], -5.2, 1.7, 33.66, 2.2, 1.7, Math.PI, { bg: '#fff6e0', fg: '#3a2a4a', font: 40, border: '#3cb4e5' });
  board.castShadow = false;
  ctx.box(-5.2, 0.75, 33.72, 2.4, 1.9, 0.06, ctx.std('boardframe', 0x3cb4e5, 0.6), { cast: false });
  ctx.interact({
    id: 'board', pos: new THREE.Vector3(-5.2, 1.4, 33.0), radius: 2.0, label: () => '이용 안내판 읽기',
    enabled: () => true,
    use: () => { g.state.set('read:board'); if (!g.inventory.has('memo_board')) g.inventory.add('memo_board'); g.readDoc('memo_board'); g.quest.refresh(); },
  });

  /* ---------------- shoe lockers (신발 보관함) ---------------- */
  const lockerBody = ctx.std('lockerbody', 0xe9e4da, 0.7);
  ctx.box(-9.45, 0, 29.5, 0.5, 2.0, 6.4, lockerBody, { collide: true });
  const flavor = [
    '텅 비어 있다.', '작은 분홍 운동화 한 짝이 있다.', '', '곰팡이 냄새가 난다.', '아이 이름표가 붙은 양말... "하린".',
    '먼지뿐이다.', '', '사탕 껍질이 가득하다.', '물에 젖은 동화책이 있다.', '비어 있다... 안쪽에 손톱 자국이 있다.', '', '텅 비어 있다.',
  ];
  for (let i = 0; i < 12; i++) {
    const row = i < 6 ? 1 : 0;
    const colI = i % 6;
    const num = i + 1;
    const z = 26.8 + colI * 1.08;
    const y = 0.25 + row * 0.9;
    const hinge = new THREE.Group();
    hinge.position.set(-9.18, y, z - 0.5);
    const isStar = num === 7;
    const tex = Tex.sign([String(num) + (isStar ? ' ★' : '')], { w: 128, h: 128, font: isStar ? 46 : 60, bg: isStar ? '#ffe28a' : '#f5c6d8', fg: '#333', border: '#888' });
    const dm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.8, 1.0), [ctx.std('lockdoor', 0xd8c0c8, 0.6), ctx.std('lockdoor', 0xd8c0c8, 0.6), ctx.std('lockdoor', 0xd8c0c8, 0.6), ctx.std('lockdoor', 0xd8c0c8, 0.6), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }), ctx.std('lockdoor', 0xd8c0c8, 0.6)]);
    // put the number texture on +x face (index 0)
    (dm.material as THREE.Material[])[0] = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 });
    dm.position.set(0, 0.4, 0.5);
    dm.castShadow = true;
    hinge.add(dm);
    area.group.add(hinge);
    const flag = 'locker:' + num;
    ctx.interact({
      id: flag, pos: new THREE.Vector3(-8.9, y + 0.4, z), radius: 1.3, yRange: 1.4,
      label: () => `${num}번 보관함 열기`,
      enabled: () => !g.state.has(flag),
      use: () => {
        g.state.set(flag);
        hinge.rotation.y = 1.6;
        g.audio.play('creak', hinge.position, 0.6);
        if (isStar) {
          g.giveItem('key_lobby');
          g.quest.advance(1);
        } else if (num === 3) {
          g.giveItem('battery');
        } else if (num === 11) {
          g.audio.play('squeak', hinge.position, 1.2);
          g.cam.shake(0.35);
          const doll = createPlush('rabbit', 0.9);
          doll.position.set(-8.6, 0, z + 0.3);
          doll.rotation.set(1.4, 0.6, 0);
          area.group.add(doll);
          g.hud.message('인형 머리가 툭 떨어졌다...');
        } else g.hud.message(flavor[i] || '아무것도 없다.');
      },
    });
    g.syncers.push(() => { hinge.rotation.y = g.state.has(flag) ? 1.6 : 0; });
  }
  signPlane(ctx, ['신발 보관함'], -9.18, 2.25, 29.5, 1.8, 0.4, Math.PI / 2, { bg: '#2a8f8a', fg: '#fff', font: 64 });

  /* ---------------- open shoe shelves (east wall) ---------------- */
  const shelf = ctx.std('shoeshelf', 0xffffff, 0.7, Tex.wood(18, '#b98a5c'));
  ctx.box(9.3, 0, 27, 0.7, 1.6, 9, shelf, { collide: true, uv: 0.5 });
  for (let r = 0; r < 4; r++) {
    for (let k = 0; k < 9; k++) {
      if (Math.random() < 0.35) continue;
      const col = KID_COLORS[(k + r) % KID_COLORS.length];
      const sm = ctx.std('shoe' + col, col, 0.7);
      for (const dz of [-0.08, 0.08]) ctx.box(8.9, 0.04 + r * 0.4, 23 + k + dz, 0.22, 0.09, 0.1, sm, { cast: false });
    }
  }
  // bench
  const bench = ctx.std('bench', 0x3cb4e5, 0.6);
  ctx.box(7.6, 0, 27, 0.7, 0.42, 5, bench, { collide: true });
  ctx.pickup('diary_1', 'diary_1', 8.3, 0.02, 21.4, itemMesh('diary'), { label: '바닥의 일기장 조각 줍기', onTake: () => g.readDoc('diary_1') });

  /* ---------------- staff closet (hide) ---------------- */
  const closet = ctx.std('closet', 0x8a9aa0, 0.5, Tex.metal(19, '#8a9aa0'));
  ctx.box(-8.7, 0, 21.0, 1.6, 2.3, 1.0, closet, { collide: true });
  ctx.box(-8.7, 0.1, 21.52, 1.5, 2.1, 0.04, ctx.std('closetdoor', 0x7a8a90, 0.5), { cast: false });
  for (let i = 0; i < 5; i++) ctx.box(-8.7, 1.6 + i * 0.07, 21.55, 0.5, 0.02, 0.02, dark, { cast: false });
  hideSpot(ctx, { id: 'closet', label: '청소도구함에 숨기', view: new THREE.Vector3(-8.7, 1.65, 21.3), look: new THREE.Vector3(-6, 1.3, 26), exit: new THREE.Vector3(-8.2, 0, 22.6) }, new THREE.Vector3(-8.5, 1.2, 22.3));

  /* ---------------- props ---------------- */
  const car = toyCar(0xe94b5a);
  car.position.set(4, 0, 27);
  car.rotation.y = 0.4;
  area.group.add(car);
  ctx.collider(4, 0, 27, 0.9, 0.8, 1.2, 'none');
  // capsule toy machine
  const capM = ctx.std('capsule', 0xe94b5a, 0.4);
  ctx.box(5.5, 0, 21, 0.8, 1.0, 0.7, capM, { collide: true });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), glass);
  ctx.add(dome, 5.5, 1.35, 21);
  for (let i = 0; i < 10; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), ctx.std('cap' + (i % 6), KID_COLORS[i % 6], 0.4));
    ctx.add(b, 5.5 + (Math.random() - 0.5) * 0.4, 1.1 + Math.random() * 0.3, 21 + (Math.random() - 0.5) * 0.4);
  }
  // dead plant pots
  for (const [x, z] of [[-1.8, 21], [1.8, 21], [-9, 33]]) {
    ctx.box(x, 0, z, 0.5, 0.5, 0.5, ctx.std('pot', 0xa0603a, 0.9), { collide: true });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.02, 0.8, 4), ctx.std('stem', 0x4a3a20, 1));
    stem.rotation.z = 0.5; ctx.add(stem, x, 0.8, z);
  }
  // waiting chairs
  for (let i = 0; i < 4; i++) {
    const col = KID_COLORS[i];
    ctx.box(-1 + i * 0.7, 0, 32.6, 0.55, 0.4, 0.5, ctx.std('chair' + col, col, 0.6), { collide: true });
    ctx.box(-1 + i * 0.7, 0.4, 32.85, 0.55, 0.5, 0.08, ctx.std('chair' + col, col, 0.6));
  }
  // posters
  signPlane(ctx, ['생일 파티 예약 받습니다!', '♪ 토토와 함께 ♪'], 7, 2.3, 20.32, 2.2, 1.1, 0, { bg: '#ffe9f0', fg: '#c0306a', font: 42, border: '#f2c14e' });
  signPlane(ctx, ['임시 휴업', '2016. 06. 20'], 3.2, 1.8, 33.66, 1.3, 1.0, Math.PI, { bg: '#ffffff', fg: '#aa1010', font: 44 });
  signPlane(ctx, ['볼풀장 →', 'BALL PIT'], 2.2, 2.2, 20.32, 1.2, 0.6, 0, { bg: '#f2c14e', fg: '#222', font: 44 });

  /* ---------------- lights ---------------- */
  const l1 = ctx.light(-4, 3.85, 27, 0xffd9a0, 7, 11, 0.5, true, false);
  const l2 = ctx.light(4, 3.85, 30, 0xfff0c8, 7, 11, 0.9, true, false);
  const l3 = ctx.light(5, 3.85, 23, 0xc8f0ff, 5, 9, 0.4, true, false);
  g.introLights = [l1, l3, l2];

  // the lobby door to the ball pit
  const doorMat = ctx.std('door_lobby', 0xffffff, 0.6, Tex.wood(20, '#e9c46a'));
  const door = ctx.door('lobby', 'swing', 0, 0, 20, 2.4, 2.6, 'x', doorMat, 1.75);
  ctx.interact({
    id: 'door:lobby', pos: new THREE.Vector3(0, 1.2, 20.8), radius: 1.9,
    label: () => (g.inventory.has('key_lobby') ? '열쇠로 문 열기' : '문 열기'),
    enabled: () => !door.open,
    use: () => {
      if (!g.inventory.has('key_lobby')) {
        g.audio.play('door_locked', door.pivot.position);
        g.hud.message('잠겨 있다. 열쇠 구멍에 노란 별 스티커가 붙어 있다.');
        return;
      }
      g.inventory.remove('key_lobby');
      g.state.set('open:lobby');
      g.audio.play('unlock', door.pivot.position);
      setTimeout(() => g.audio.play('door_open', door.pivot.position), 300);
      door.setOpen(true);
      g.quest.advance(2);
    },
  });
  g.syncers.push(() => door.setOpen(g.state.has('open:lobby'), true));

  g.props.cars.push({ obj: car, path: [new THREE.Vector3(4, 0, 27), new THREE.Vector3(2, 0, 30), new THREE.Vector3(-2, 0, 30), new THREE.Vector3(-3, 0, 27.5), new THREE.Vector3(0, 0, 26), new THREE.Vector3(4, 0, 27)], area: 1 });
  g.props.musicSpots.push({ pos: new THREE.Vector3(5.5, 1, 21), area: 1 });

  ctx.finalizeArea();
  return area;
}
