// Practice runs inside the host. Use the same actions as a joined phone.
const instructions = {
  chef: 'Race to the finish. Release when the chef turns around!',
  tennis: 'Your egg runs automatically. Time your return when the ring closes. First to 3 wins.',
  curling: 'Lock the aim, then the power. Land closest to the center of the plate.',
  rotten: 'Stay fresh by dodging the other eggs. If you start rotten, spoil everyone to win.',
  butter: 'Push the butter into the opposite goal. First to 2 wins.'
};
const directions = {
  ArrowLeft:[-1,0], KeyA:[-1,0], ArrowRight:[1,0], KeyD:[1,0],
  ArrowUp:[0,-1], KeyW:[0,-1], ArrowDown:[0,1], KeyS:[0,1]
};

export function soloControls(game, player, act, unlock) {
  const button = document.querySelector('#run'), label = button.querySelector('b');
  const hint = button.querySelector('span'), steer = document.querySelector('#steer');
  const pad = document.querySelector('#practicePad'), note = document.querySelector('#soloNote');
  const race = game.id === 'chef', roll = !race && game.controls === 'roll';
  const keys = new Set();
  let drag, axis;
  const tip = race ? 'Hold to run · release to freeze' : roll ? 'Drag or use arrows to move · tap Dash or press Space' :
    game.id === 'curling' ? 'Tap or press Space to aim, then again for power' : 'Tap or press Space to swing';
  steer.hidden = !roll;
  pad.classList.toggle('race', race);
  if (!race) document.body.classList.add('practice');
  function setAxis(x, y) {
    const length = Math.max(1, Math.hypot(x,y));
    axis = { x:x/length, y:y/length };
    steer.firstElementChild.style.transform = 'translate(' + axis.x*65 + '%,' + axis.y*65 + '%)';
  }
  function keyboardAxis() {
    let x = 0, y = 0;
    for (const key of keys) if (directions[key]) {
      x += directions[key][0]; y += directions[key][1];
    }
    setAxis(x,y);
  }
  function move(e) {
    if (drag !== e.pointerId) return;
    const r = steer.getBoundingClientRect(), radius = r.width/2;
    setAxis((e.clientX-r.left-radius)/(radius*.75), (e.clientY-r.top-radius)/(radius*.75));
  }
  steer.onpointerdown = e => {
    if (drag != null) return;
    drag = e.pointerId;
    steer.setPointerCapture(drag);
    move(e);
  };
  steer.onpointermove = move;
  steer.onlostpointercapture = e => {
    if (e.pointerId === drag) { drag = null; keyboardAxis(); }
  };
  function press(key, hard) {
    unlock();
    keys.add(key);
    button.classList.add('held');
    if (!race) act(hard);
  }
  function release(key) {
    keys.delete(key);
    if (![...keys].some(k => !roll || !directions[k])) button.classList.remove('held');
    if (roll && drag == null) keyboardAxis();
  }
  function reset() {
    drag = null; keys.clear(); setAxis(0,0);
    button.classList.remove('held');
  }
  button.onpointerdown = e => { button.setPointerCapture(e.pointerId); press(e.pointerId, e.shiftKey); };
  button.onlostpointercapture = e => release(e.pointerId);
  button.onclick = e => { if (!race && e.detail === 0) act(false); }; // keyboard activation
  addEventListener('keydown', e => {
    if (pad.hidden || e.ctrlKey || e.altKey || e.metaKey) return;
    if (roll && directions[e.code]) {
      e.preventDefault(); keys.add(e.code);
      if (drag == null) keyboardAxis();
    } else if (e.code === 'Space' || (race && ['ArrowRight','KeyD','ArrowUp','KeyW'].includes(e.code))) {
      e.preventDefault();
      if (!e.repeat) press(e.code, e.shiftKey);
    }
  });
  addEventListener('keyup', e => release(e.code));
  addEventListener('blur', reset);
  document.addEventListener('visibilitychange', reset);
  reset();
  function write(el, text) { if (el.textContent !== text) el.textContent = text; }
  return {
    intro: instructions[game.id] || game.blurb, tip,
    input: () => race ? { x:keys.size ? 1 : 0, y:0 } : axis,
    phase(phase) {
      pad.hidden = button.hidden = !['countdown','play'].includes(phase);
      if (pad.hidden) reset();
    },
    update(api) {
      if (pad.hidden) return;
      const live = api.phase === 'play', stop = race && live && api.G.mode !== 'go';
      button.classList.toggle('stop',stop);
      if (race) { write(label,stop ? 'Release!' : 'Hold to run'); return; }
      const out = !player.alive || player.fall >= 0;
      const info = live ? game.status?.(api,player) : null;
      let action = 'Dash', message = 'Drag or use arrow keys to steer';
      if (out) {
        action = 'Retry'; message = 'You’re out. Watch the finish or try again.';
      } else if (roll) {
        if (live && game.id === 'rotten') message = info.big;
        if (live && game.id === 'pepper') message = info.big;
        if (live && game.id === 'butter') message = player.team ? 'Score in the left goal ←' : 'Score in the right goal →';
        if (live && game.id === 'crumbs') message = info.status + ' · Gold is worth 5';
        if (player.cd > 0) action = player.cd.toFixed(1) + 's';
      } else if (game.id === 'curling') {
        action = api.G.stage === 'power' ? 'Lock power' : 'Lock aim';
        message = info?.hot ? (api.G.stage === 'aim' ? 'Line up with the plate' : 'Aim for the green band') : info?.big || 'You throw first';
      } else {
        action = api.G.phase === 'serve' ? 'Serve' : 'Swing';
        message = info?.big || 'You serve first';
      }
      write(note,message);
      write(label,action);
      write(hint,action === 'Swing' ? 'Space · Shift for power' : 'Space');
      button.classList.toggle('waiting', !out && (roll ? player.cd > 0 : !info?.hot));
    }
  };
}
