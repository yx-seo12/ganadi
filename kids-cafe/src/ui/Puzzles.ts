import { h, modal } from './dom';
import type { PlushKind } from '../game/Characters';

export interface PuzzleHooks {
  sfx: (name: 'click' | 'beep' | 'error' | 'success' | 'breaker' | 'squeak', pitchIndex?: number) => void;
  tone?: (i: number) => void;
  light?: (i: number, on: boolean) => void;
  dollOrder?: PlushKind[];
  onDollOrder?: (o: PlushKind[]) => void;
}

export type PuzzleKind = 'circuit' | 'simon' | 'keypad' | 'dolls' | 'breakers';

/** Opens a puzzle modal; onSolve is called once when solved. Failures can be retried indefinitely. */
export function openPuzzle(root: HTMLElement, kind: PuzzleKind, hooks: PuzzleHooks, onSolve: () => void, onClose: () => void): void {
  const body = h('div', { class: 'puzzle' });
  const status = h('div', { class: 'status-line' });
  let solved = false;
  let m: { close: () => void } = { close: () => {} };
  let cleanup = () => {};
  const setStatus = (t: string, cls = '') => { status.textContent = t; status.className = 'status-line ' + cls; };
  const win = (msg: string) => {
    if (solved) return;
    solved = true;
    setStatus(msg, 'ok');
    hooks.sfx('success');
    setTimeout(() => { m.close(); onSolve(); }, 900);
  };

  if (kind === 'circuit') buildCircuit();
  else if (kind === 'simon') buildSimon();
  else if (kind === 'keypad') buildKeypad();
  else if (kind === 'dolls') buildDolls();
  else buildBreakers();
  body.append(status);
  m = modal(root, body, () => { cleanup(); onClose(); });
  // automated-test hook (only with ?debug in the URL)
  if (location.search.includes('debug')) (window as unknown as { __solvePuzzle?: () => void }).__solvePuzzle = () => win('debug');

  /* ---------------- 전기 회로 연결 ---------------- */
  function buildCircuit(): void {
    // bit mask: N=1 E=2 S=4 W=8
    const rot = (m: number) => ((m << 1) | (m >> 3)) & 15;
    const solution: number[][] = [
      [10, 12, 6, 5],
      [5, 3, 12, 10],
      [6, 9, 3, 12],
      [10, 14, 11, 3],
    ];
    // only path cells matter: (0,0)->(0,1)->(1,1)->(1,2)->(2,2)->(2,3)->(3,3)
    const tiles = solution.map((row) => row.map((m) => ({ base: m, r: 0 })));
    const maskOf = (t: { base: number; r: number }) => { let m = t.base; for (let i = 0; i < t.r; i++) m = rot(m); return m; };
    const scramble = () => {
      for (const row of tiles) for (const t of row) t.r = Math.floor(Math.random() * 4);
      if (powered().has('3,3') && (maskOf(tiles[3][3]) & 2)) scramble();
    };
    const powered = (): Set<string> => {
      const seen = new Set<string>();
      if (!(maskOf(tiles[0][0]) & 8)) return seen;
      const q: [number, number][] = [[0, 0]];
      seen.add('0,0');
      const dirs: [number, number, number, number][] = [[-1, 0, 1, 4], [0, 1, 2, 8], [1, 0, 4, 1], [0, -1, 8, 2]];
      while (q.length) {
        const [r, c] = q.shift()!;
        const m = maskOf(tiles[r][c]);
        for (const [dr, dc, bit, opp] of dirs) {
          const nr = r + dr, nc = c + dc;
          if (nr < 0 || nc < 0 || nr > 3 || nc > 3 || !(m & bit)) continue;
          if (!(maskOf(tiles[nr][nc]) & opp)) continue;
          const k = nr + ',' + nc;
          if (!seen.has(k)) { seen.add(k); q.push([nr, nc]); }
        }
      }
      return seen;
    };
    const grid = h('div', { class: 'circuit' });
    const svgFor = (m: number, on: boolean) => {
      const col = on ? '#6cff9a' : '#55626a';
      const seg = (x: number, y: number) => `<line x1="50" y1="50" x2="${x}" y2="${y}" stroke="${col}" stroke-width="14" stroke-linecap="round"/>`;
      return `<svg viewBox="0 0 100 100">${m & 1 ? seg(50, 0) : ''}${m & 2 ? seg(100, 50) : ''}${m & 4 ? seg(50, 100) : ''}${m & 8 ? seg(0, 50) : ''}<circle cx="50" cy="50" r="10" fill="${col}"/></svg>`;
    };
    const render = () => {
      grid.innerHTML = '';
      const p = powered();
      tiles.forEach((row, r) => row.forEach((t, c) => {
        const b = h('button', { class: 'tile', html: svgFor(maskOf(t), p.has(r + ',' + c)), 'aria-label': `타일 ${r + 1}-${c + 1}` });
        b.addEventListener('click', () => { if (solved) return; t.r = (t.r + 1) % 4; hooks.sfx('click'); render(); check(); });
        grid.append(b);
      }));
      const lit = p.has('3,3') && (maskOf(tiles[3][3]) & 2) !== 0;
      dst.textContent = lit ? '💡' : '⚫';
    };
    const check = () => { const p = powered(); if (p.has('3,3') && (maskOf(tiles[3][3]) & 2)) win('전력 연결 성공! 발전기가 돌기 시작한다.'); };
    const src = h('div', { class: 'src', style: 'left:0;top:calc(12.5% - 14px)' }, '⚡');
    const dst = h('div', { class: 'dst', style: 'right:0;bottom:calc(12.5% - 14px)' }, '⚫');
    body.append(
      h('h2', { class: 'title' }, '발전기 회로 연결'),
      h('div', { class: 'desc' }, '타일을 눌러 회전시켜 왼쪽 위 전원(⚡)에서 오른쪽 아래 전구(💡)까지 전선을 이어라.'),
      h('div', { class: 'circuit-wrap' }, src, grid, dst),
      h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => { scramble(); render(); setStatus('회로를 다시 섞었다.'); } }, '다시 섞기')),
    );
    scramble();
    render();
  }

  /* ---------------- 색상 순서 맞추기 ---------------- */
  function buildSimon(): void {
    const names = ['빨강', '노랑', '초록', '파랑'];
    const colors = ['#e94b5a', '#f2c14e', '#6ccf6a', '#3cb4e5'];
    const seq: number[] = [];
    for (let i = 0; i < 5; i++) seq.push(Math.floor(Math.random() * 4));
    let input: number[] = [];
    let playing = false;
    const timers: number[] = [];
    const btns = colors.map((c, i) => {
      const b = h('button', { style: `background:${c};color:${c}`, 'aria-label': names[i] }) as HTMLButtonElement;
      b.addEventListener('click', () => press(i));
      return b;
    });
    const lit = (i: number, on: boolean) => { btns[i].classList.toggle('lit', on); hooks.light?.(i, on); if (on) hooks.tone?.(i); };
    const play = () => {
      playing = true; input = [];
      setStatus('불빛 순서를 기억하라...');
      seq.forEach((s, k) => {
        timers.push(window.setTimeout(() => lit(s, true), 700 + k * 750));
        timers.push(window.setTimeout(() => lit(s, false), 700 + k * 750 + 450));
      });
      timers.push(window.setTimeout(() => { playing = false; setStatus(`같은 순서로 눌러라 (0/${seq.length})`); }, 700 + seq.length * 750));
    };
    const press = (i: number) => {
      if (playing || solved) return;
      lit(i, true);
      timers.push(window.setTimeout(() => lit(i, false), 220));
      input.push(i);
      const k = input.length - 1;
      if (input[k] !== seq[k]) {
        hooks.sfx('error');
        setStatus('틀렸다! 다시 보여준다...', 'err');
        timers.push(window.setTimeout(play, 1200));
        return;
      }
      setStatus(`같은 순서로 눌러라 (${input.length}/${seq.length})`);
      if (input.length === seq.length) win('정답! 뽑기 기계가 덜컹거린다.');
    };
    body.append(
      h('h2', { class: 'title' }, '색깔 기억 게임'),
      h('div', { class: 'desc' }, '패널의 불빛이 켜지는 순서를 기억하고 똑같이 눌러라. 틀려도 다시 도전할 수 있다.'),
      h('div', { class: 'simon' }, ...btns),
      h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => { if (!playing) play(); } }, '다시 보기')),
    );
    timers.push(window.setTimeout(play, 300));
    cleanup = () => { timers.forEach((t) => clearTimeout(t)); for (let i = 0; i < 4; i++) hooks.light?.(i, false); };
  }

  /* ---------------- 숫자 암호 ---------------- */
  function buildKeypad(): void {
    const CODE = '0613';
    let entry = '';
    const disp = h('div', { class: 'keypad-disp' }, '____');
    const render = () => { disp.textContent = (entry + '____').slice(0, 4).split('').join(''); };
    const press = (k: string) => {
      if (solved) return;
      if (k === 'C') { entry = ''; hooks.sfx('click'); render(); return; }
      if (k === 'OK') {
        if (entry === CODE) { disp.textContent = 'OPEN'; win('철컥. 문이 열렸다.'); }
        else { hooks.sfx('error'); setStatus('비밀번호가 틀렸습니다.', 'err'); entry = ''; render(); }
        return;
      }
      if (entry.length < 4) { entry += k; hooks.sfx('beep'); render(); setStatus(''); }
    };
    const pad = h('div', { class: 'keypad' });
    for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'OK']) pad.append(h('button', { class: 'btn', onclick: () => press(k) }, k));
    body.append(
      h('h2', { class: 'title' }, '직원용 문 비밀번호'),
      h('div', { class: 'desc' }, '네 자리 비밀번호를 입력하라. (힌트: 직원 메모와 생일 파티 사진)'),
      disp, pad,
    );
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === 'Enter') press('OK');
      else if (e.key === 'Backspace') { entry = entry.slice(0, -1); render(); }
    };
    window.addEventListener('keydown', onKey);
    cleanup = () => window.removeEventListener('keydown', onKey);
  }

  /* ---------------- 물건 배치 순서 맞추기 ---------------- */
  function buildDolls(): void {
    const icon: Record<PlushKind, string> = { rabbit: '🐰', bear: '🐻', cat: '🐱', duck: '🦆' };
    const name: Record<PlushKind, string> = { rabbit: '토끼', bear: '곰', cat: '고양이', duck: '오리' };
    const order = [...(hooks.dollOrder ?? ['cat', 'duck', 'rabbit', 'bear'])] as PlushKind[];
    let sel = -1;
    const row = h('div', { class: 'dolls' });
    const render = () => {
      row.innerHTML = '';
      order.forEach((k, i) => {
        const b = h('button', { class: sel === i ? 'sel' : '' }, icon[k], h('span', { class: 'nm' }, name[k]));
        b.addEventListener('click', () => {
          if (solved) return;
          if (sel < 0) sel = i;
          else if (sel === i) sel = -1;
          else { [order[sel], order[i]] = [order[i], order[sel]]; sel = -1; hooks.sfx('squeak'); hooks.onDollOrder?.([...order]); }
          render();
        });
        row.append(h('div', {}, b, h('div', { class: 'seat' }, `${i + 1}번 자리`)));
      });
    };
    body.append(
      h('h2', { class: 'title' }, '인형 자리 배치'),
      h('div', { class: 'desc' }, '생일 파티 테이블의 인형들을 그날의 자리대로 앉혀라. 두 인형을 차례로 눌러 자리를 바꾼다. (왼쪽이 1번 자리)'),
      row,
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => {
        if (solved) return;
        if (order.join() === ['rabbit', 'bear', 'cat', 'duck'].join()) win('인형들이 제자리를 찾았다...');
        else { hooks.sfx('error'); setStatus('아무 일도 일어나지 않았다. 사진 속 순서를 다시 떠올려 보자.', 'err'); }
      } }, '이대로 앉히기')),
    );
    render();
  }

  /* ---------------- 배전반 ---------------- */
  function buildBreakers(): void {
    const target = [1, 0, 1, 1, 0, 1];
    const state = [0, 0, 0, 0, 0, 0];
    const wrap = h('div', { class: 'breakers' });
    const render = () => {
      wrap.innerHTML = '';
      state.forEach((s, i) => {
        const b = h('button', { class: s ? 'up' : '', 'aria-label': `스위치 ${i + 1}` });
        b.addEventListener('click', () => { if (solved) return; state[i] = 1 - state[i]; hooks.sfx('breaker'); render(); });
        wrap.append(h('div', { class: 'sw' }, b, h('span', { class: 'lab' }, String(i + 1))));
      });
    };
    body.append(
      h('h2', { class: 'title' }, '배전반 복구'),
      h('div', { class: 'desc' }, '스위치를 올바른 상태로 맞추고 전원을 확인하라. (▲ = 켬)  CCTV 메모에 복구 순서가 적혀 있다.'),
      wrap,
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => {
        if (solved) return;
        if (state.join() === target.join()) win('배전반에 초록 불이 들어왔다!');
        else { hooks.sfx('error'); setStatus('지지직— 불꽃이 튀고 차단기가 내려갔다. 다시 시도하자.', 'err'); state.fill(0); render(); }
      } }, '전원 확인')),
    );
    render();
  }
}
