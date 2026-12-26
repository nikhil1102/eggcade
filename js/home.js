import { ORDER, GAMES } from './games/index.js';
import { cover, marquee } from './illustrations.js';
import { icon, paintIcons } from './icons.js';
import { unlockAudio, isMuted, setMuted, sfx } from './audio.js';

const $ = s => document.querySelector(s);
const rail = $('#games'), dialog = $('#details'), art = $('#art');
paintIcons();
art.innerHTML = marquee();
function soundIcon() {
  $('#sound').innerHTML = icon(isMuted() ? 'muted' : 'volume');
  $('#sound').setAttribute('aria-label', isMuted() ? 'Enable sound' : 'Mute sound');
}
function play(effect) { if (!isMuted()) { unlockAudio(); effect(); } }
soundIcon();
$('#sound').onclick = () => { setMuted(!isMuted()); soundIcon(); play(sfx.pick); };
art.onclick = () => {
  play(sfx.join);
  art.classList.remove('toss'); void art.offsetWidth; art.classList.add('toss');
};
function details(game) {
  play(sfx.pick);
  $('#preview').innerHTML = game ? cover(game.id) : '';
  $('#title').textContent = game ? game.name : 'How to play';
  $('#rules').innerHTML = game ? `<p>${game.blurb}</p><strong>${game.tip}</strong>` :
    `<ol><li><b>Host on a big screen</b>Open Eggcade on a TV or laptop. Choose Host a game.</li>
    <li><b>Join from your phone</b>Scan the QR code or enter the four letters. Pick a name, then choose tilt or touch.</li>
    <li><b>Pick a game</b>The first phone can choose the game and add bots. When everyone is ready, the match starts.</li></ol>`;
  $('#choose').href = 'host.html?play' + (game ? '&game=' + game.id : '');
  $('#practice').hidden = !game;
  if (game) $('#practice').href = 'host.html?solo&game=' + game.id;
  dialog.showModal();
}
$('#help').onclick = () => details();
$('#close').onclick = () => dialog.close();
dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
// Who Would? has its own theatre, so its card opens that directly.
const who = document.createElement('a');
who.href = 'who.html';
who.innerHTML = `${cover('who')}<span>Who Would?${icon('right')}</span>`;
rail.append(who);
for (const id of ORDER) {
  const item = document.createElement('button');
  item.innerHTML = `${cover(id)}<span>${GAMES[id].name}${icon('right')}</span>`;
  item.onclick = () => details(GAMES[id]);
  rail.append(item);
}
function move(dir) {
  const distance = rail.firstChild.offsetWidth + parseFloat(getComputedStyle(rail).gap);
  const max = rail.scrollWidth - rail.clientWidth;
  const left = dir > 0 && rail.scrollLeft >= max - 2 ? 0 : dir < 0 && rail.scrollLeft <= 2 ? max : rail.scrollLeft + dir * distance * Math.max(1, Math.round(rail.clientWidth/distance));
  rail.scrollTo({ left });
  play(sfx.pick);
}
$('#next').onclick = () => move(1);
$('#prev').onclick = () => move(-1);
