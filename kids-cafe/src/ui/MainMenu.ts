import { h, modal } from './dom';

export interface MenuActions {
  newGame: () => void;
  continueGame: () => void;
  settings: () => void;
  howTo: () => void;
}

export class MainMenu {
  root: HTMLElement;
  private cont: HTMLButtonElement;
  private endings: HTMLElement;

  constructor(parent: HTMLElement, a: MenuActions) {
    const title = h('div', { class: 'menu-title' }, h('span', {}, '키'), h('span', {}, '즈'), h('span', {}, ' '), h('span', {}, '카'), h('span', {}, '페'));
    this.cont = h('button', { class: 'btn', onclick: a.continueGame }, 'CONTINUE') as HTMLButtonElement;
    this.endings = h('div', { class: 'menu-endings' });
    this.root = h('div', { class: 'layer menu hidden' },
      title,
      h('div', { class: 'menu-sub' }, 'KIDS CAFE'),
      h('div', { class: 'menu-tag' }, '"언니, 아직 집에 안 가도 돼?"'),
      h('div', { class: 'menu-buttons' },
        h('button', { class: 'btn primary', onclick: a.newGame }, 'NEW GAME'),
        this.cont,
        h('button', { class: 'btn', onclick: a.settings }, 'SETTINGS'),
        h('button', { class: 'btn', onclick: a.howTo }, 'HOW TO PLAY'),
      ),
      this.endings,
      h('div', { class: 'menu-foot' }, '헤드폰 착용을 권장합니다 · 모든 그래픽과 사운드는 실시간으로 생성됩니다'),
    );
    parent.append(this.root);
    window.setInterval(() => {
      const spans = title.querySelectorAll('span');
      const s = spans[[0, 1, 3, 4][(Math.random() * 4) | 0]];
      s.classList.add('glitch');
      setTimeout(() => s.classList.remove('glitch'), 260);
    }, 2600);
  }

  show(on: boolean, hasSave = false, endings: string[] = []): void {
    this.root.classList.toggle('hidden', !on);
    this.cont.disabled = !hasSave;
    const names: Record<string, string> = { normal: 'NORMAL', true: 'TRUE', bad: 'BAD' };
    this.endings.textContent = endings.length ? '달성한 엔딩: ' + endings.map((e) => names[e] ?? e).join(' · ') : '';
  }
}

export function openHowTo(root: HTMLElement, onClose: () => void): void {
  const k = (s: string) => h('kbd', {}, s);
  const line = (keys: string[], text: string) => h('div', {}, ...keys.map(k), text);
  const body = h('div', {},
    h('h2', { class: 'title' }, '플레이 방법 HOW TO PLAY'),
    h('div', { class: 'howto' },
      h('div', {},
        h('h3', {}, 'PC 조작'),
        line(['W', 'A', 'S', 'D'], '이동'),
        line(['Shift'], '달리기 (스태미나 소모)'),
        line(['Space'], '점프'),
        line(['C'], '웅크리기 (발소리 감소)'),
        line(['E'], '조사 / 줍기 / 숨기'),
        line(['F'], '손전등 켜기·끄기'),
        line(['R'], '건전지로 손전등 충전'),
        line(['I'], '인벤토리 (일기장·사진 읽기)'),
        line(['드래그'], '카메라 회전'),
        line(['휠'], '줌 인 / 줌 아웃'),
        line(['ESC'], '일시정지'),
      ),
      h('div', {},
        h('h3', {}, '모바일 조작'),
        h('div', {}, '왼쪽 화면: 가상 조이스틱으로 이동'),
        h('div', {}, '오른쪽 화면: 드래그로 카메라 회전'),
        h('div', {}, '두 손가락 벌리기/모으기: 줌'),
        h('div', {}, '버튼: 점프 · 조사(E) · 손전등 · 달리기 · 웅크리기'),
        h('h3', { style: 'margin-top:14px' }, '괴물'),
        h('div', {}, '키다리 — 눈으로 찾는다. 빛을 끄고 몸을 낮추면 들키기 어렵다.'),
        h('div', {}, '토토 — 소리로 찾는다. 뛰거나 점프하지 마라.'),
      ),
      h('div', { class: 'tips' },
        h('h3', {}, '생존 팁'),
        h('div', {}, '· 들키면 숨을 곳(청소도구함, 인형의 집, 터널, 테이블 밑, 옷장)으로 도망쳐라. 괴물이 보는 앞에서 숨으면 소용없다.'),
        h('div', {}, '· 손전등 배터리는 계속 줄어든다. 건전지를 모아두자.'),
        h('div', {}, '· 일기장 조각과 사진을 모두 모으면 사건의 진실을 알 수 있다.'),
        h('div', {}, '· 목표를 달성할 때마다 자동 저장된다.'),
      ),
    ),
  );
  modal(root, body, onClose, true);
}
