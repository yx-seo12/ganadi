import { h } from './dom';

export type EndingKind = 'normal' | 'true' | 'bad';

const DATA: Record<EndingKind, { tag: string; title: string; lines: string[] }> = {
  normal: {
    tag: 'NORMAL END',
    title: '혼자서',
    lines: [
      '철문 너머로 새벽의 찬 공기가 밀려들었다.',
      '나는 뒤도 돌아보지 않고 달렸다.',
      '키즈카페의 간판 불빛이 하나둘 꺼져 갔다.',
      '…하린이는 찾지 못했다.',
      '집에 돌아와 휴대폰을 켜자, 메시지가 하나 와 있었다.',
      '"언니, 왜 나 두고 가?"',
    ],
  },
  true: {
    tag: 'TRUE END',
    title: '이제 집에 가자',
    lines: [
      '탈출구 끝, 빛 속에 작은 아이가 서 있었다. 토끼 머리띠를 한 채로.',
      '"언니, 아직 집에 안 가도 돼?"',
      '10년 전 그날, 나는 "조금만 더 놀아"라고 말했다.',
      '정전이 났고, 문이 잠겼고, 박 선생님은 아이들을 찾다 돌아오지 못했다.',
      '어른들은 사고를 숨겼고, 아이들은 아직도 숨바꼭질을 끝내지 못하고 있었다.',
      '나는 하린이의 손을 잡았다. 차갑지만, 분명히 따뜻했다.',
      '"아니. 이제 집에 가자, 하린아."',
      '"…응. 술래는 언니가 이겼어."',
      '아침 햇살 속에서, 기록은 모두 경찰에 넘겨졌다. 해피랜드의 진실이 밝혀졌다.',
    ],
  },
  bad: {
    tag: 'BAD END',
    title: '술래에게 잡혔다',
    lines: [
      '차가운 손이 어깨를 붙잡았다.',
      '손전등이 바닥에 떨어져 데굴데굴 굴러갔다.',
      '어둠 속에서 아이들의 웃음소리가 가까워졌다.',
      '"찾았다."',
      '"이제 언니도 여기서 같이 놀자."',
      '…키즈카페의 불이 다시 꺼졌다.',
    ],
  },
};

export class EndingScreen {
  root: HTMLElement;
  constructor(parent: HTMLElement) {
    this.root = h('div', { class: 'layer ending hidden' });
    parent.append(this.root);
  }

  show(kind: EndingKind, stats: string, onMenu: () => void, onRetry?: () => void): void {
    const d = DATA[kind];
    this.root.className = 'layer ending ' + kind;
    this.root.innerHTML = '';
    const lines = h('div', { class: 'lines' }, ...d.lines.map((l) => h('p', {}, l)));
    const btns = h('div', { class: 'btns' });
    if (onRetry) btns.append(h('button', { class: 'btn', onclick: () => { this.hide(); onRetry(); } }, '마지막 체크포인트부터'));
    btns.append(h('button', { class: 'btn primary', onclick: () => { this.hide(); onMenu(); } }, '메인 화면으로'));
    this.root.append(h('div', { class: 'tag' }, d.tag), h('h1', {}, d.title), lines, h('div', { class: 'stats' }, stats), btns);
    const ps = [...lines.querySelectorAll('p')];
    ps.forEach((p, i) => setTimeout(() => p.classList.add('on'), 900 + i * 1900));
    setTimeout(() => btns.classList.add('on'), 900 + ps.length * 1900);
    // allow skipping the text by clicking
    this.root.onclick = (e) => { if ((e.target as HTMLElement).tagName !== 'BUTTON') { ps.forEach((p) => p.classList.add('on')); btns.classList.add('on'); } };
  }

  hide(): void { this.root.classList.add('hidden'); }
  get visible(): boolean { return !this.root.classList.contains('hidden'); }
}
