import { h } from './dom';

/** grainy security-tape playback (2016.06.13) */
export function showCCTV(root: HTMLElement, onDone: () => void, sfx: (n: 'static' | 'scare' | 'giggle') => void): void {
  const canvas = document.createElement('canvas');
  canvas.width = 640; canvas.height = 400;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  const log = h('div', { class: 'log' });
  const box = h('div', { class: 'cctv' }, canvas, log);
  let finished = false;
  const close = () => { if (finished) return; finished = true; cancelAnimationFrame(raf); wrap.remove(); onDone(); };
  box.append(h('button', { class: 'close-x', 'aria-label': '닫기', onclick: close }, '✕'));
  const btn = h('button', { class: 'btn small', style: 'margin-top:10px', onclick: close }, '건너뛰기 / 닫기');
  box.append(btn);
  const wrap = h('div', { class: 'layer modal-wrap' }, box);
  root.append(wrap);
  const lines = [
    '[REC] CAM 03 · 2016-06-13 21:46:52',
    '21:47  정전 발생 — 모든 출입문 자동 잠금',
    '21:52  직원 박○○, 아이들을 찾으러 정글짐으로 이동',
    '22:03  토토 탈을 쓴 누군가가 볼풀장 안으로…',
    '22:10  CAM 07(지하): 아이 1명 포착 — 이후 신호 끊김',
    '>> 배전반 복구 순서 메모: 1▲ 2▼ 3▲ 4▲ 5▼ 6▲',
  ];
  let t0 = performance.now();
  let raf = 0;
  let li = 0;
  let scared = false;
  sfx('static');
  const draw = () => {
    const t = (performance.now() - t0) / 1000;
    const W = 640, H = 400;
    // scene: a dark room corridor in perspective
    g.fillStyle = '#0c120e'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#2a4a32'; g.lineWidth = 2;
    const vx = 330, vy = 170;
    for (const [x, y] of [[0, 0], [W, 0], [0, H], [W, H]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(vx + (x - vx) * 0.25, vy + (y - vy) * 0.25); g.stroke(); }
    g.strokeRect(vx - 80, vy - 50, 160, 100);
    // shelves
    for (let i = 0; i < 4; i++) { g.fillStyle = '#16261a'; g.fillRect(30 + i * 20, 80 + i * 30, 120 - i * 25, 200 - i * 40); g.fillRect(W - 150 - i * 0 + i * 5, 80 + i * 30, 120 - i * 25, 200 - i * 40); }
    // child figure walking toward the camera
    const k = Math.min(1, Math.max(0, (t - 2.5) / 9));
    const s = 0.35 + k * 1.9;
    const fx = vx + Math.sin(t * 0.7) * 20 * (1 - k), fy = vy + 40 + k * 150;
    const visible = t > 2.5 && !(t > 7 && t < 7.3) && !(t > 10 && t < 10.6);
    if (visible) {
      g.fillStyle = '#020302';
      g.beginPath(); g.arc(fx, fy - 70 * s, 16 * s, 0, 7); g.fill();
      g.beginPath(); g.ellipse(fx - 7 * s, fy - 95 * s, 4 * s, 13 * s, -0.2, 0, 7); g.ellipse(fx + 7 * s, fy - 95 * s, 4 * s, 13 * s, 0.2, 0, 7); g.fill();
      g.fillRect(fx - 14 * s, fy - 54 * s, 28 * s, 40 * s);
      g.fillRect(fx - 11 * s, fy - 14 * s, 8 * s, 22 * s); g.fillRect(fx + 3 * s, fy - 14 * s, 8 * s, 22 * s);
      if (k > 0.6) { g.fillStyle = 'rgba(230,255,230,0.9)'; g.fillRect(fx - 7 * s, fy - 73 * s, 3 * s, 3 * s); g.fillRect(fx + 4 * s, fy - 73 * s, 3 * s, 3 * s); }
    }
    if (k >= 1 && !scared) { scared = true; sfx('giggle'); }
    // noise + scanlines
    const img = g.getImageData(0, 0, W, H);
    const d = img.data;
    const glitch = Math.random() < 0.05 ? (Math.random() * 30) | 0 : 0;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() * 60) | 0;
      d[i] = d[i] * 0.6 + n * 0.5; d[i + 1] = d[i + 1] + n * 0.9; d[i + 2] = d[i + 2] * 0.6 + n * 0.5;
    }
    g.putImageData(img, glitch, 0);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    for (let y = (t * 60) % 4; y < H; y += 4) g.fillRect(0, y, W, 2);
    g.fillStyle = '#d8ffe0'; g.font = 'bold 18px monospace';
    const sec = 52 + Math.floor(t);
    g.fillText(`CAM 07  B1 STORAGE   2016-06-13 22:${String(9 + Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`, 16, 28);
    if (Math.floor(t * 2) % 2 === 0) { g.fillStyle = '#ff3030'; g.beginPath(); g.arc(W - 30, 22, 7, 0, 7); g.fill(); }
    if (k >= 1 && t > 12.2) {
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#8affa8'; g.font = 'bold 22px monospace'; g.fillText('NO SIGNAL', W / 2 - 60, H / 2);
    }
    const want = Math.min(lines.length, Math.floor(t / 2) + 1);
    if (want > li) { li = want; log.textContent = lines.slice(0, li).join('\n'); }
    raf = requestAnimationFrame(draw);
  };
  draw();
}
