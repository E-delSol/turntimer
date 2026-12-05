import { bindThemeToggle } from '../app.js';

bindThemeToggle(document);

const startButton = document.getElementById('start-game');

startButton?.addEventListener('click', () => {
  window.location.assign('./setup.html');
});
