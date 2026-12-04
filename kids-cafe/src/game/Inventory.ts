export type ItemKind = 'key' | 'part' | 'consumable' | 'record' | 'memo';

export interface ItemDef {
  name: string;
  icon: string;
  desc: string;
  kind: ItemKind;
  /** readable text for documents */
  text?: string;
  stack?: boolean;
}

export const RECORD_IDS = ['diary_1', 'diary_2', 'diary_3', 'diary_4', 'photo_1', 'photo_2', 'photo_3'];

export const ITEMS: Record<string, ItemDef> = {
  key_lobby: { name: '볼풀장 열쇠', icon: '🔑', kind: 'key', desc: '노란 별 열쇠고리가 달린 열쇠. "놀이방" 이라고 적힌 이름표가 붙어 있다.' },
  small_key: { name: '작은 장난감 열쇠', icon: '🗝️', kind: 'key', desc: '볼풀 속에서 찾은 플라스틱 열쇠. 장난감 상자에 맞을 것 같다.' },
  battery: { name: '건전지', icon: '🔋', kind: 'consumable', stack: true, desc: '손전등용 건전지. [R] 키 또는 인벤토리에서 사용하면 손전등 배터리를 60% 충전한다.' },
  part_fuse: { name: '발전기 부품: 퓨즈', icon: '⚙️', kind: 'part', desc: '커다란 세라믹 퓨즈. 볼풀장 발전기에 필요하다.' },
  part_coil: { name: '발전기 부품: 점화 코일', icon: '🌀', kind: 'part', desc: '구리선이 감긴 코일. 아직 쓸 만해 보인다.' },
  part_cable: { name: '발전기 부품: 전선 뭉치', icon: '🧶', kind: 'part', desc: '피복이 벗겨진 전선 뭉치. 발전기 회로에 연결할 수 있다.' },
  access_card: { name: '직원 출입 카드', icon: '💳', kind: 'key', desc: '"해피랜드 스태프 - 박○○" 라고 적힌 출입 카드. 파티룸 문을 열 수 있다.' },
  memo_desk: {
    name: '안내 데스크 메모', icon: '📝', kind: 'memo', desc: '데스크 서랍에서 발견한 근무 메모.',
    text: '[근무 인수인계]\n\n- 볼풀장 문 열쇠는 분실물과 같이 보관함.\n- 분실물은 "오늘의 행운 신발장"에 넣어둘 것!\n  (어떤 칸인지는 이용 안내판 맨 아래 참고)\n- 지하 창고는 직원 외 출입 금지.\n\n                         - 오픈조 박',
  },
  memo_board: {
    name: '이용 안내판', icon: '📋', kind: 'memo', desc: '입구의 이용 안내판.',
    text: '♡ 해피랜드 키즈카페 이용 안내 ♡\n\n1. 보호자와 함께 입장해 주세요.\n2. 양말을 꼭 신어 주세요.\n3. 볼풀장에서 공을 던지지 마세요.\n4. 지하에는 절대 내려가지 마세요.\n5. 집에 갈 시간이 되면 직원이 알려 드려요.\n\n★ 오늘의 행운 신발장: 7번 ★',
  },
  memo_staff: {
    name: '직원 메모', icon: '📝', kind: 'memo', desc: '케이크 상자 안에 접혀 있던 메모.',
    text: '비상계단(지하 창고) 문 비밀번호 변경함.\n\n이제부터 비밀번호는 "그 아이의 생일" 네 자리.\n\n...그날 이후로 아무도 그 문을 열지 않는다.\n생일 파티 사진 뒷면을 확인할 것.',
  },
  memo_cctv: {
    name: 'CCTV 기록 메모', icon: '📼', kind: 'memo', desc: 'CCTV 녹화 기록에서 옮겨 적은 내용.',
    text: '[2016.06.13 21:47 녹화 기록]\n\n21:47 정전. 모든 출입문 자동 잠금.\n21:52 스태프 박○○, 아이들을 찾으러 정글짐으로 이동.\n22:03 토토 탈을 쓴 누군가가 볼풀장 속으로 들어감.\n22:10 지하 창고 카메라에 아이 1명 포착. 이후 신호 끊김.\n\n[배전반 복구 순서 - 손글씨]\n  1 ▲   2 ▼   3 ▲   4 ▲   5 ▼   6 ▲\n  (▲ = 켬, ▼ = 끔)',
  },
  diary_1: {
    name: '찢어진 일기장 (1/4)', icon: '📔', kind: 'record', desc: '크레파스로 쓴 어린아이의 일기.',
    text: '2016년 6월 13일 맑음\n\n오늘은 내 생일이다!\n언니랑 해피랜드 키즈카페에 왔다.\n토끼 토토가 풍선을 줬다.\n토토 눈이 하나 없어서 조금 무서웠다.\n\n- 김하린 -',
  },
  diary_2: {
    name: '찢어진 일기장 (2/4)', icon: '📔', kind: 'record', desc: '구겨진 일기장 조각.',
    text: '토토가 숨바꼭질 하자고 했다.\n제일 잘 숨는 아이한테는 선물을 준대.\n\n지하는 들어가면 안 된다고 했는데...\n거기가 제일 안 들킬 것 같다.\n\n언니한테는 비밀!',
  },
  diary_3: {
    name: '찢어진 일기장 (3/4)', icon: '📔', kind: 'record', desc: '터널 안쪽에 끼어 있던 종이. 어른 글씨다.',
    text: '[스태프 박○○의 수첩]\n\n점장님이 지하 배전반이 또 고장났다고 했다.\n정전되면 문이 전부 잠기는데 수리비가 아깝다고 그냥 두라고.\n\n오늘 밤 아이들이 아직 안에 있다.\n불이 나가면... 내가 찾으러 가야 한다.',
  },
  diary_4: {
    name: '찢어진 일기장 (4/4)', icon: '📔', kind: 'record', desc: '선물 더미 사이의 마지막 일기장 조각.',
    text: '어둡다. 불이 다 꺼졌다.\n언니가 데리러 오면 집에 갈 거야.\n\n아까 언니한테 물어봤다.\n"언니, 아직 집에 안 가도 돼?"\n언니가 "조금만 더 놀아" 라고 했다.\n\n그러니까 여기서 기다릴게.',
  },
  photo_1: {
    name: '생일 파티 사진', icon: '📷', kind: 'record', desc: '파티룸 게시판에 붙어 있던 오래된 사진.',
    text: '[사진] 케이크 앞에 아이 네 명이 동물 머리띠를 하고 나란히 앉아 있다.\n\n왼쪽부터:  토끼 → 곰 → 고양이 → 오리\n\n가운데 토끼 머리띠를 한 아이는... 하린이다.\n\n[사진 뒷면]\n"2016. 06. 13 하린이 8번째 생일 ♡"',
  },
  photo_2: {
    name: '실종 전단 사진', icon: '📷', kind: 'record', desc: '지하 창고 선반 뒤에 숨겨져 있던 전단.',
    text: '[실종 아동을 찾습니다]\n\n김하린 (8세, 여)\n2016년 6월 13일 해피랜드 키즈카페에서 실종.\n분홍색 원피스, 토끼 머리띠.\n\n같은 날 아이 2명이 더 실종되었으나\n키즈카페 측은 "정전 중 사고는 없었다"고 주장.\n\n해피랜드는 일주일 뒤 영업을 중단했다.',
  },
  photo_3: {
    name: '정글짐 사진', icon: '📷', kind: 'record', desc: '정글짐 꼭대기 바닥에 떨어져 있던 폴라로이드.',
    text: '[폴라로이드] 정글짐 꼭대기에서 아이들이 웃고 있다.\n\n아이들 뒤편, 그물다리 끝에 키가 비정상적으로 큰 사람이 서 있다.\n얼굴은 하얀 가면처럼 보인다.\n\n뒷면: "박 선생님이 우리를 지켜줬어요"',
  },
};

export interface InvEntry { id: string; count: number }

export class Inventory {
  items = new Map<string, number>();
  onChange: () => void = () => {};

  add(id: string, n = 1): void {
    this.items.set(id, (this.items.get(id) ?? 0) + n);
    this.onChange();
  }
  remove(id: string, n = 1): boolean {
    const c = this.items.get(id) ?? 0;
    if (c < n) return false;
    if (c - n <= 0) this.items.delete(id); else this.items.set(id, c - n);
    this.onChange();
    return true;
  }
  has(id: string): boolean { return (this.items.get(id) ?? 0) > 0; }
  count(id: string): number { return this.items.get(id) ?? 0; }
  recordsFound(found: Set<string>): number { return RECORD_IDS.filter((r) => found.has('got:' + r)).length; }
  serialize(): InvEntry[] { return [...this.items.entries()].map(([id, count]) => ({ id, count })); }
  load(list: InvEntry[]): void { this.items.clear(); for (const e of list) if (ITEMS[e.id]) this.items.set(e.id, e.count); this.onChange(); }
  clear(): void { this.items.clear(); this.onChange(); }
}
