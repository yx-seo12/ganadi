import { h, modal } from './dom';
import type { Settings } from '../game/SaveManager';

export function openSettings(root: HTMLElement, s: Settings, onChange: (s: Settings) => void, onClose: () => void): void {
  const body = h('div');
  body.append(h('h2', { class: 'title' }, '설정 SETTINGS'));
  const slider = (label: string, key: 'master' | 'sfx' | 'music' | 'sensitivity' | 'brightness', min: number, max: number, step: number, fmt: (v: number) => string) => {
    const val = h('span', { class: 'val' }, fmt(s[key]));
    const input = h('input', { type: 'range', min, max, step, value: s[key] }) as HTMLInputElement;
    input.addEventListener('input', () => { s[key] = parseFloat(input.value); val.textContent = fmt(s[key]); onChange(s); });
    body.append(h('div', { class: 'setting-row' }, h('label', {}, label), input, val));
  };
  const pct = (v: number) => Math.round(v * 100) + '%';
  slider('마스터 볼륨', 'master', 0, 1, 0.05, pct);
  slider('효과음 볼륨', 'sfx', 0, 1, 0.05, pct);
  slider('음악 볼륨', 'music', 0, 1, 0.05, pct);
  slider('감도', 'sensitivity', 0.3, 2.5, 0.05, (v) => v.toFixed(2));
  slider('화면 밝기', 'brightness', 0.5, 2.0, 0.05, pct);
  const seg = h('div', { class: 'seg' });
  const qs: [Settings['quality'], string][] = [['low', '낮음'], ['medium', '중간'], ['high', '높음']];
  const btns = qs.map(([q, l]) => {
    const b = h('button', { class: 'btn small' + (s.quality === q ? ' on' : ''), onclick: () => { s.quality = q; btns.forEach((x) => x.classList.remove('on')); b.classList.add('on'); onChange(s); } }, l);
    return b;
  });
  seg.append(...btns);
  body.append(h('div', { class: 'setting-row' }, h('label', {}, '그래픽 품질'), seg, h('span')));
  body.append(h('div', { style: 'font-size:12px;color:#8a979c;margin-top:8px' }, '그래픽 품질: 그림자·해상도·볼풀 공 개수·반사 효과가 바뀝니다. (볼풀 공 개수와 바닥 반사 효과는 페이지를 새로 고친 뒤 적용됩니다)'));
  modal(root, body, onClose);
}
