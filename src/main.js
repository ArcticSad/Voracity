import { Game } from './game.js';

const canvas = document.getElementById('view');
try {
  const game = new Game(canvas);
  game.boot(new URLSearchParams(location.search));
} catch (e) {
  console.error(e);
  document.getElementById('loading-note').textContent = `Voracity could not start: ${e.message}. A browser with WebGL 2 is required.`;
}
