import './style.css';
import { gameTitle } from './title';

const app = document.querySelector<HTMLDivElement>('#app');

if (!app) {
  throw new Error('The app root is missing.');
}

app.innerHTML = `
  <main class="title-screen">
    <section class="title-card" aria-labelledby="game-title">
      <p class="eyebrow">One-minute golf race</p>
      <h1 id="game-title">${gameTitle}</h1>
      <p class="instructions">Press the ball and flick it to the flag.</p>
      <div class="tee" aria-hidden="true">
        <span class="ball"></span>
        <span class="flag">⚑</span>
      </div>
    </section>
  </main>
`;