import { portrait } from './illustrations.js';
import { drawEgg } from './shared.js';
import { icon } from './icons.js';
import { prop } from './art3d.js';

// Keep a snapshot so late arrivals and departures don't rewrite the podium.
export function standings(players, game, round, points = false) {
  const entrants = players.filter(p => !p.spectator || p.score).sort((a,b) => b.score - a.score || (a.order || 0) - (b.order || 0));
  const places = entrants.map(p => ({
    pid:p.pid, name:p.name, color:p.color, score:p.score, // the host strips pid before anything leaves it
    place:entrants.findIndex(q => q.score === p.score && (q.order || 0) === (p.order || 0)) + 1
  }));
  return { game, round, places, points };
}

// A match counts round wins. A party counts points over several games.
const scored = (r, n) => `${n} ${r.points ? 'point' : 'win'}${n === 1 ? '' : 's'}`;
const played = r => `${r.round} ${r.points ? 'game' : 'round'}${r.round === 1 ? '' : 's'}`;

export function showPodium(panel, result, solo, replay, lobby) {
  const winners = result.places.filter(p => p.place === 1);
  const onStage = result.places.slice(0, Math.max(3, winners.length));
  if (winners.length === 1 && onStage.length === 3) [onStage[0],onStage[1]] = [onStage[1],onStage[0]];
  panel.innerHTML = `<p>${result.game} · ${played(result)}</p>
    <h1>${winners.length > 1 ? 'Champions!' : solo && winners[0].name === 'You' ? 'You win!' : result.points ? 'Party champion!' : 'Match champion!'}</h1>
    <div class="podium ${onStage.length > 8 ? 'many most' : onStage.length > 3 ? 'many' : ''}"></div>
    <div class="btns">
      <button id="again">${icon('play')}${solo ? 'Play again' : result.points ? 'New party' : 'Rematch'}</button>
      ${solo ? '<a class="btn ghost" href="./#lineup">More games</a>' : '<button id="tolobby" class="ghost">Change game</button>'}
    </div>
    <button class="save" id="saveResult"></button>`;
  const podium = panel.querySelector('.podium');
  for (const p of onStage) {
    const step = document.createElement('div');
    step.dataset.place = p.place;
    step.innerHTML = `<div><b></b><span>${scored(result, p.score)}</span><strong>${p.place}</strong></div>`;
    step.prepend(portrait(p.color, p.place === 1));
    step.querySelector('b').textContent = p.name;
    podium.append(step);
  }
  panel.hidden = false;
  panel.querySelector('#again').onclick = replay;
  if (!solo) panel.querySelector('#tolobby').onclick = lobby;
  setupCard(panel.querySelector('#saveResult'), result);
  panel.querySelector('#again').focus({ preventScroll:true });
}

// A new canvas with only the public result. Never capture the screen, URL or room code.
function resultCanvas(result) {
  const { game, places } = result;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 1080;
  const g = cv.getContext('2d');
  const winners = places.filter(p => p.place === 1);
  const cream = '#fff8e9', gold = '#ffcf32';
  const bg = g.createRadialGradient(540,480,15,540,490,700);
  bg.addColorStop(0,'#6333ac'); bg.addColorStop(1,'#1a113c');
  g.fillStyle = bg; g.fillRect(0,0,1080,1080);
  for (let i=0; i<24; i++) {
    g.save(); g.translate(540,530); g.rotate(i*Math.PI/12);
    g.fillStyle = '#ffffff09'; g.beginPath(); g.moveTo(0,0); g.lineTo(800,-50); g.lineTo(800,50); g.fill(); g.restore();
  }
  for (let i=0;i<56;i++) {
    g.save(); g.translate(i%2 ? 40+(i*97)%109 : 925+(i*47)%110, 20+(i*73)%1040);
    g.rotate(i); g.fillStyle = [gold,'#ff629e','#45e2ef','#9164ff'][i%4]; g.fillRect(-6,-10,11,23); g.restore();
  }
  g.textAlign='center';
  function text(s,x,y,size,color,width=930) {
    g.font = `${size}px Titan, system-ui`;
    g.fillStyle = '#281342'; g.fillText(s,x,y+6,width);
    g.fillStyle = color; g.fillText(s,x,y,width);
  }
  text('Eggcade',540,106,62,cream);
  text(winners.length > 1 ? 'Champions!' : result.points ? 'Party champion!' : 'Match champion!',540,238,96,gold);
  const cols = Math.min(winners.length > 8 ? 6 : 4,winners.length), rows = Math.ceil(winners.length / cols);
  const width = Math.min(820/cols,740), radius = Math.min(width*.34, rows===1?132:80);
  winners.forEach((p,i) => {
    const row = Math.floor(i/cols), count = Math.min(cols, winners.length-row*cols);
    const x = 540+(i%cols-(count-1)/2)*width, y = rows===1?528:390+row*277;
    drawEgg(g,x,y,radius,p.color,{mood:'win'}); if (rows===1) prop(g,'crown',x,y-radius*1.14,radius/86);
    text(p.name,x,y+radius+62,Math.min(width/5,72),cream,width-10);
  });
  text(game,540,909,54,gold);
  text(`${scored(result, winners[0].score)} in ${played(result)}`,540,977,35,cream);
  return cv;
}

export function setupCard(button, result) {
  if (!result) { button.hidden = true; button.onclick = null; return; }
  button.hidden = false;
  button.innerHTML = icon('save') + 'Save winner card';
  let file;
  const canvas = resultCanvas(result);
  if (navigator.share && navigator.canShare) canvas.toBlob(blob => {
    if (!blob || button.onclick !== save) return;
    const candidate = new File([blob], 'eggcade.png', { type:'image/png' });
    if (navigator.canShare({files:[candidate]})) {
      file = candidate;
      button.innerHTML = icon('share') + 'Share winner card';
    }
  });
  async function save() {
    if (file) {
      try { await navigator.share({files:[file], title:'Eggcade'}); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png'); a.download = 'eggcade.png'; a.click();
  }
  button.onclick = save;
}
