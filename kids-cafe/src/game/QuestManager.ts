import type { Game } from './Game';

export class GameState {
  flags = new Set<string>();
  stage = 0;
  playTime = 0;
  has(f: string): boolean { return this.flags.has(f); }
  set(f: string): void { this.flags.add(f); }
}

export interface StageDef {
  id: string;
  area: number;
  objective: (g: Game) => string;
  /** checkpoint spawn: x, y, z, yaw */
  spawn: [number, number, number, number];
}

const check = (b: boolean) => (b ? '☑' : '☐');

export const STAGES: StageDef[] = [
  { id: 'a1_key', area: 1, spawn: [0, 0, 31, Math.PI], objective: (g) => g.state.has('read:board') ? '볼풀장 열쇠를 찾아라 — 7번 신발 보관함' : '안내 데스크 주변을 조사해 볼풀장 열쇠를 찾아라' },
  { id: 'a1_door', area: 1, spawn: [0, 0, 23, Math.PI], objective: () => '열쇠로 볼풀장으로 가는 문을 열어라' },
  { id: 'a2_parts', area: 2, spawn: [0, 0, 18, Math.PI], objective: (g) => `볼풀장을 탐색해 발전기 부품을 모아라 (${g.partsCount()}/3)` },
  { id: 'a2_power', area: 2, spawn: [0, 0, 18, Math.PI], objective: () => '발전기에 부품을 넣고 회로를 연결해 전력을 복구하라' },
  { id: 'a3_card', area: 3, spawn: [0, 0, -8, Math.PI], objective: () => '정글짐 꼭대기를 탐험해 숨겨진 출입 카드를 찾아라' },
  { id: 'a3_escape', area: 3, spawn: [0, 0, -8, Math.PI], objective: () => '괴물을 피해 서쪽 파티룸 문으로 가라 (출입 카드)' },
  {
    id: 'a4_party', area: 4, spawn: [-21.6, 0, -22, -Math.PI / 2],
    objective: (g) => `파티룸 조사 — ${check(g.inventory.has('photo_1'))} 오래된 사진  ${check(g.inventory.has('diary_4'))} 일기장  ${check(g.state.has('solved:dolls'))} 인형 자리`,
  },
  { id: 'a4_code', area: 4, spawn: [-21.6, 0, -22, -Math.PI / 2], objective: (g) => g.inventory.has('memo_staff') ? '직원용 문(북쪽)의 비밀번호를 풀어라 — 사진 뒷면을 확인' : '케이크 상자 안을 확인하라' },
  { id: 'a5_enter', area: 4, spawn: [-29.5, 0, -33, Math.PI], objective: () => '계단을 따라 지하 창고로 내려가라' },
  { id: 'a5_cctv', area: 5, spawn: [-29.5, -4, -45.6, Math.PI], objective: () => '지하 창고의 CCTV 기록을 확인하라' },
  { id: 'a5_power', area: 5, spawn: [-29.5, -4, -45.6, Math.PI], objective: (g) => g.state.has('solved:breakers') ? '주 전원 레버를 당겨 탈출구를 열어라' : '배전반을 CCTV 메모대로 복구하라' },
  { id: 'a5_escape', area: 5, spawn: [-29.5, -4, -45.6, Math.PI], objective: (g) => `탈출구(동쪽)로 도망쳐라!  ${Math.ceil(g.escapeTimer)}초` },
];

export class QuestManager {
  constructor(private game: Game) {}

  get stage(): number { return this.game.state.stage; }
  get def(): StageDef { return STAGES[Math.min(this.stage, STAGES.length - 1)]; }

  objective(): string { return this.def.objective(this.game); }

  /** advance to a stage if it is ahead of the current one */
  advance(to: number, save = true): void {
    if (to <= this.game.state.stage) { this.game.hud.setObjective(this.objective()); return; }
    this.game.state.stage = to;
    this.game.hud.setObjective(this.objective(), true);
    if (save && to < 11) this.game.save();
  }

  refresh(): void { this.game.hud.setObjective(this.objective()); }
}
