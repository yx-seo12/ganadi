import { h } from './dom';

/** paper style reader for diaries, memos and photos */
export function showDocument(root: HTMLElement, title: string, text: string, photo: string | null, onClose: () => void): void {
  const doc = h('div', { class: 'doc' });
  const close = () => { wrap.remove(); onClose(); };
  doc.append(h('button', { class: 'close-x', 'aria-label': '닫기', onclick: close }, '✕'), h('h3', {}, title));
  if (photo) doc.append(drawPhoto(photo));
  doc.append(h('div', {}, text), h('div', { class: 'ok' }, h('button', { class: 'btn small', onclick: close, style: 'background:#3a3028;color:#fff' }, '닫기')));
  const wrap = h('div', { class: 'layer modal-wrap' }, doc);
  wrap.addEventListener('pointerdown', (e) => { if (e.target === wrap) close(); });
  root.append(wrap);
}

function drawPhoto(kind: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 480; c.height = 300;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const grad = g.createLinearGradient(0, 0, 0, 300);
  grad.addColorStop(0, '#3a2c30'); grad.addColorStop(1, '#1a1214');
  g.fillStyle = grad; g.fillRect(0, 0, 480, 300);
  const kid = (x: number, y: number, s: number, ears: string, col: string) => {
    g.fillStyle = '#e8c0a0'; g.beginPath(); g.arc(x, y, 22 * s, 0, 7); g.fill();
    g.fillStyle = '#2a1a14'; g.beginPath(); g.arc(x, y - 8 * s, 22 * s, Math.PI, 0); g.fill();
    g.fillStyle = col;
    if (ears === 'rabbit') { g.beginPath(); g.ellipse(x - 9 * s, y - 40 * s, 6 * s, 18 * s, -0.2, 0, 7); g.ellipse(x + 9 * s, y - 40 * s, 6 * s, 18 * s, 0.2, 0, 7); g.fill(); }
    if (ears === 'bear') { g.beginPath(); g.arc(x - 17 * s, y - 22 * s, 9 * s, 0, 7); g.arc(x + 17 * s, y - 22 * s, 9 * s, 0, 7); g.fill(); }
    if (ears === 'cat') { g.beginPath(); g.moveTo(x - 20 * s, y - 16 * s); g.lineTo(x - 12 * s, y - 38 * s); g.lineTo(x - 4 * s, y - 20 * s); g.moveTo(x + 20 * s, y - 16 * s); g.lineTo(x + 12 * s, y - 38 * s); g.lineTo(x + 4 * s, y - 20 * s); g.fill(); }
    if (ears === 'duck') { g.fillStyle = '#f2a020'; g.beginPath(); g.ellipse(x, y - 30 * s, 16 * s, 7 * s, 0, 0, 7); g.fill(); }
    g.fillStyle = '#111'; g.beginPath(); g.arc(x - 7 * s, y, 2.5 * s, 0, 7); g.arc(x + 7 * s, y, 2.5 * s, 0, 7); g.fill();
    g.fillStyle = col; g.fillRect(x - 24 * s, y + 22 * s, 48 * s, 60 * s);
  };
  if (kind === 'photo_1') {
    kid(110, 130, 1, 'rabbit', '#f28fc0'); kid(195, 130, 1, 'bear', '#a8784e'); kid(285, 130, 1, 'cat', '#9aa0a8'); kid(370, 130, 1, 'duck', '#f2d24a');
    g.fillStyle = '#5a2340'; g.fillRect(40, 210, 400, 90);
    g.fillStyle = '#fff0f4'; g.fillRect(200, 175, 80, 45); g.fillStyle = '#f28fc0'; g.fillRect(212, 150, 56, 28);
    for (let i = 0; i < 8; i++) { g.fillStyle = '#ffb040'; g.fillRect(214 + i * 7, 138, 3, 10); }
    g.fillStyle = 'rgba(255,240,200,0.12)'; g.fillRect(0, 0, 480, 300);
    g.font = 'bold 20px sans-serif'; g.fillStyle = '#ff9fbf'; g.fillText('HAPPY BIRTHDAY', 150, 40);
  } else if (kind === 'photo_2') {
    g.fillStyle = '#e8e2d0'; g.fillRect(60, 10, 360, 280);
    g.fillStyle = '#aa1010'; g.font = 'bold 30px sans-serif'; g.fillText('실종 아동을 찾습니다', 95, 52);
    g.fillStyle = '#ccc'; g.fillRect(170, 70, 140, 150);
    kid(240, 130, 1.3, 'rabbit', '#f28fc0');
    g.fillStyle = '#222'; g.font = 'bold 22px sans-serif'; g.fillText('김하린 (8세)', 175, 250);
    g.font = '15px sans-serif'; g.fillText('2016.06.13 해피랜드 키즈카페', 140, 274);
  } else if (kind === 'photo_3') {
    g.fillStyle = '#1a2440'; g.fillRect(0, 0, 480, 300);
    g.strokeStyle = '#f2c14e'; g.lineWidth = 6;
    for (let x = 30; x < 480; x += 70) { g.beginPath(); g.moveTo(x, 300); g.lineTo(x, 120); g.stroke(); }
    g.beginPath(); g.moveTo(0, 150); g.lineTo(480, 150); g.stroke();
    kid(150, 200, 0.8, 'rabbit', '#f28fc0'); kid(230, 205, 0.8, 'bear', '#a8784e'); kid(300, 200, 0.8, 'cat', '#9aa0a8');
    g.fillStyle = '#050505'; g.fillRect(400, 40, 22, 200); g.beginPath(); g.arc(411, 36, 16, 0, 7); g.fill();
    g.fillRect(388, 80, 8, 120); g.fillRect(426, 80, 8, 120);
    g.fillStyle = '#e8e2d6'; g.beginPath(); g.ellipse(411, 36, 11, 14, 0, 0, 7); g.fill();
    g.fillStyle = '#000'; g.fillRect(405, 30, 3, 6); g.fillRect(414, 30, 3, 6);
  }
  // grain & vignette
  const img = g.getImageData(0, 0, 480, 300);
  for (let i = 0; i < img.data.length; i += 4) { const n = (Math.random() - 0.5) * 30; img.data[i] += n + 8; img.data[i + 1] += n; img.data[i + 2] += n - 8; }
  g.putImageData(img, 0, 0);
  const v = g.createRadialGradient(240, 150, 80, 240, 150, 300);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.6)');
  g.fillStyle = v; g.fillRect(0, 0, 480, 300);
  return c;
}
