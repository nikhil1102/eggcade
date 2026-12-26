import { openDoor, afterPaint } from '../door.js';
export const door = openDoor('point.html', () => { document.querySelector('#hint').textContent = 'Phones can\'t reach this address. Open the game with "Play Who Would" to let them join.'; });
if (!document.querySelector('#qr').hidden) document.querySelector('#code').textContent = 'Scan with your camera';
afterPaint(() => import('./tv.js').catch(e => { console.error(e); document.querySelector('#sorry').hidden = false; }));
