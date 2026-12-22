// Eggcade's cabinet art: rendered by tools/art, shown at any size. The eggs people play as are drawn live,
// so everyone's own colour turns up on the scoreboard and the podium.
import { drawEgg } from './shared.js';
import { prop } from './art3d.js';

const file = name => new URL(`../art/${name}.webp`, import.meta.url).href;
export const cover = id => `<img class="cover" src="${file('cover-' + id)}" alt="" width="900" height="540" draggable="false">`;
export const marquee = () => `<div class="scene">${['pan', 'left', 'right', 'lead'].map(n => `<img class="${n === 'pan' ? '' : 'cast ' + n}" src="${file('hero-' + n)}" alt="" width="1520" height="1100" draggable="false">`).join('')}</div>`;

// A player's egg as a small canvas. It repaints itself if the 3D shells arrive late.
export function portrait(color, won = false) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.className = 'egg'; cv.width = 400; cv.height = won ? 500 : 420; cv.setAttribute('aria-hidden', 'true');
  const paint = () => {
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.translate(194, won ? 306 : 226);
    drawEgg(g, 0, 0, 172, color, { mood: 'win' });
    if (won) { g.rotate(-.05); prop(g, 'crown', 0, -196, 2); }
  };
  paint(); addEventListener('shells', paint, { once: true }); return cv;
}
