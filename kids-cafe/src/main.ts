import './styles/main.css';
import { Game } from './game/Game';

async function boot(): Promise<void> {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const ui = document.getElementById('ui-root') as HTMLElement;
  const bar = document.getElementById('boot-progress') as HTMLElement;
  const msg = document.getElementById('boot-msg') as HTMLElement;
  const bootScreen = document.getElementById('boot-screen') as HTMLElement;
  try {
    const game = new Game(canvas, ui);
    await game.build((p, m) => { bar.style.width = Math.round(p * 100) + '%'; msg.textContent = m; });
    const params = new URLSearchParams(location.search);
    if (import.meta.env.DEV || params.has('debug')) (window as unknown as { __kidscafe: Game }).__kidscafe = game;
    game.showMenu();
    game.start();
    bootScreen.classList.add('hide');
    setTimeout(() => bootScreen.remove(), 1000);
  } catch (err) {
    console.error(err);
    msg.textContent = '게임을 시작하지 못했습니다: ' + (err instanceof Error ? err.message : String(err)) + ' — WebGL을 지원하는 최신 브라우저에서 실행해 주세요.';
    msg.style.color = '#e94b5a';
  }
}

boot();
