import { h } from './dom';

/** Text + phone message prologue. Resolves when finished or skipped. */
export function playPrologue(root: HTMLElement, sfx: (n: 'bell' | 'whisper') => void): Promise<void> {
  return new Promise((resolve) => {
    const lines = h('div', { class: 'lines' });
    const phone = h('div', { class: 'phone' }, h('div', { class: 'who' }, '하린 ♡ (10년 전 번호)'));
    const layer = h('div', { class: 'layer story' }, lines, phone);
    const timers: number[] = [];
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      timers.forEach((t) => clearTimeout(t));
      layer.style.transition = 'opacity 1s';
      layer.style.opacity = '0';
      skip.remove();
      setTimeout(() => { layer.remove(); resolve(); }, 1000);
    };
    const skip = h('button', { class: 'btn small skip', onclick: finish }, 'SKIP ▶▶');
    root.append(layer, skip);
    const seq: [number, string, string?][] = [
      [600, '10년 전, 대형 실내 키즈카페 「해피랜드」가 갑자기 문을 닫았다.'],
      [3200, '그날은 내 동생 하린이의 여덟 번째 생일이었다.'],
      [5800, '그리고 그날 밤, 하린이는 사라졌다.', 'dim'],
      [8800, ''],
    ];
    for (const [t, text, cls] of seq) {
      timers.push(window.setTimeout(() => {
        if (!text) { lines.innerHTML = ''; return; }
        const p = h('p', { class: cls ?? '' }, text);
        lines.append(p);
        requestAnimationFrame(() => p.classList.add('on'));
      }, t));
    }
    timers.push(window.setTimeout(() => {
      lines.append(h('p', { class: 'on' }, '오늘 밤, 휴대폰이 울렸다.'));
      sfx('bell');
      phone.classList.add('on');
    }, 9200));
    timers.push(window.setTimeout(() => {
      phone.append(h('div', {}, h('div', { class: 'bubble' }, '언니, 아직 집에 안 가도 돼?'), h('div', { class: 'time' }, '오후 11:47')));
      sfx('whisper');
    }, 10800));
    timers.push(window.setTimeout(() => {
      lines.innerHTML = '';
      phone.classList.remove('on');
      const p = h('p', {}, '나는 하린이를 찾기 위해, 폐쇄된 키즈카페로 향했다.');
      lines.append(p);
      requestAnimationFrame(() => p.classList.add('on'));
    }, 14200));
    timers.push(window.setTimeout(finish, 17500));
  });
}
