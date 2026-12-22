// Small vector icons, drawn in code so they stay sharp at any size and add no image downloads.
const S = (box, body) => `<svg viewBox="${box}" aria-hidden="true">${body}</svg>`;
const O = 'stroke="#15112b" stroke-width="1.6" stroke-linejoin="round"';

const ICONS = {
  egg: S('0 0 40 48', `
    <path d="M20 2C33 2 38 22 38 30C38 41 30 46 20 46C10 46 2 41 2 30C2 22 7 2 20 2Z" fill="#ffc21a" stroke="#15112b" stroke-width="2.4"/>
    <path d="M20 2C33 2 38 22 38 30C38 41 30 46 20 46C26 40 30 30 30 22C30 12 25 4 20 2Z" fill="#f0a400" opacity=".6"/>
    <ellipse cx="13" cy="15" rx="3.2" ry="5.5" fill="#fff6d8" transform="rotate(-24 13 15)"/>
    <circle cx="14" cy="28" r="2.6" fill="#15112b"/><circle cx="26" cy="28" r="2.6" fill="#15112b"/>
    <path d="M15 35Q20 39.5 25 35" fill="none" stroke="#15112b" stroke-width="2.4" stroke-linecap="round"/>`),
  rumble: S('0 0 32 32', `
    <rect x="21" y="13.5" width="10" height="5" rx="2.5" fill="#6c63a8" ${O}/>
    <circle cx="13" cy="16" r="11.5" fill="#3a3170" ${O}/><circle cx="13" cy="16" r="8.5" fill="#251e52"/>
    <ellipse cx="13" cy="16.5" rx="4.2" ry="5" fill="#ffc21a" ${O}/>`),
  tennis: S('0 0 32 32', `
    <circle cx="16" cy="18" r="11.5" fill="#ff3b4e" ${O}/>
    <ellipse cx="11.5" cy="14" rx="2.6" ry="4" fill="#ff9aa2" transform="rotate(-30 11.5 14)"/>
    <path d="M16 9L12 4L16 6L17 2L19 6L23 4L19.5 9Z" fill="#3df2a0" ${O}/>`),
  butter: S('0 0 32 32', `
    <ellipse cx="16" cy="24" rx="14" ry="4.5" fill="#33e1ff" ${O}/>
    <path d="M5 12L21 9L27 12L27 20L11 23L5 20Z" fill="#ffe27a" ${O}/>
    <path d="M5 12L11 15L27 12M11 15L11 23" fill="none" ${O}/>`),
  pepper: S('0 0 32 32', `
    <path d="M17 8C24 8 27 14 25 20C23 26 17 30 9 30C13 26 12 22 11 17C10 12 12 8 17 8Z" fill="#ff3b4e" ${O}/>
    <path d="M17 8C16 5 18 3 21 2" fill="none" stroke="#3df2a0" stroke-width="3" stroke-linecap="round"/>
    <path d="M16 12C14 14 14 17 15 20" fill="none" stroke="#ff9aa2" stroke-width="2" stroke-linecap="round"/>`),
  crumbs: S('0 0 32 32', `
    <circle cx="11" cy="12" r="6.5" fill="#e0a85a" ${O}/><circle cx="22" cy="19" r="5.5" fill="#ffc21a" ${O}/>
    <circle cx="10" cy="24" r="3.5" fill="#e0a85a" ${O}/><circle cx="23" cy="7" r="2.5" fill="#e0a85a" ${O}/>`),
  chef: S('0 0 32 32', `
    <circle cx="9" cy="12" r="6.5" fill="#f3ecd8" ${O}/><circle cx="23" cy="12" r="6.5" fill="#f3ecd8" ${O}/><circle cx="16" cy="9" r="7.5" fill="#f3ecd8" ${O}/>
    <path d="M8 14H24V26Q16 29 8 26Z" fill="#f3ecd8" ${O}/><path d="M8 22H24" fill="none" ${O}/>`),
  rotten: S('0 0 32 32', `
    <path d="M16 6C24 6 27 17 27 21C27 27 22 30 16 30C10 30 5 27 5 21C5 17 8 6 16 6Z" fill="#9bd12e" ${O}/>
    <circle cx="12" cy="20" r="1.8" fill="#15112b"/><circle cx="20" cy="20" r="1.8" fill="#15112b"/><path d="M12 25Q16 22.5 20 25" fill="none" stroke="#15112b" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M10 5Q8 3.5 10 2M16 4Q14 2.5 16 1M22 5Q20 3.5 22 2" fill="none" stroke="#9bd12e" stroke-width="1.8" stroke-linecap="round"/>`),
  curling: S('0 0 32 32', `
    <circle cx="16" cy="16" r="14" fill="#f3ecd8" ${O}/><circle cx="16" cy="16" r="10" fill="#3b8cff"/><circle cx="16" cy="16" r="6.5" fill="#f3ecd8"/><circle cx="16" cy="16" r="3.5" fill="#ff5a4e"/>`),
  party: S('0 0 32 32', `
    <path d="M9 7H4C4 13 6 16 11 17M23 7H28C28 13 26 16 21 17" fill="none" stroke="#15112b" stroke-width="2.6"/>
    <path d="M8 4H24V12C24 18 20 21 16 21C12 21 8 18 8 12Z" fill="#ff619e" ${O}/><path d="M14 21H18V25H22V29H10V25H14Z" fill="#ff619e" ${O}/>
    <path d="M16 7L17.6 10.4L21 10.8L18.5 13.2L19.2 16.6L16 14.9L12.8 16.6L13.5 13.2L11 10.8L14.4 10.4Z" fill="#fff"/>`),
  shuffle: S('0 0 32 32', `
    <rect x="4" y="4" width="24" height="24" rx="6" fill="#f3ecd8" ${O}/>
    <circle cx="11" cy="11" r="2.4" fill="#ff3d8b"/><circle cx="21" cy="11" r="2.4" fill="#ff3d8b"/><circle cx="16" cy="16" r="2.4" fill="#ff3d8b"/>
    <circle cx="11" cy="21" r="2.4" fill="#ff3d8b"/><circle cx="21" cy="21" r="2.4" fill="#ff3d8b"/>`),
};

export const sprite = name => ICONS[name] || ICONS.egg;

// Fill every <i data-px="name"></i> on the page.
export function paintSprites(root = document) {
  for (const el of root.querySelectorAll('[data-px]')) if (!el.firstChild) el.innerHTML = sprite(el.dataset.px);
}

const paths = {
  tv: '<rect x="2" y="4" width="20" height="14" rx="3"/><path d="M8 21h8m-4-3v3"/>',
  phone: '<rect x="5.5" y="1.5" width="13" height="21" rx="3"/><path d="M11 19h2"/>',
  volume: '<path d="M3 9h4l5-5v16l-5-5H3zM16 9q3 3 0 6M19 5q6 7 0 14"/>',
  muted: '<path d="M3 9h4l5-5v16l-5-5H3zM16 10l5 5m0-5-5 5"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.8"/><circle cx="17.5" cy="16" r="2.8"/>',
  nomusic: '<path d="M9 18V9M9 5l11-2v10M3 3l18 18"/><circle cx="6.5" cy="18" r="2.8"/>',
  exit: '<path d="M10 3H4v18h6M15 7l5 5-5 5M20 12H9"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9 9a3 3 0 1 1 4 3q-1 .5-1 1.5M12 17h.01"/>',
  left: '<path d="m15 5-7 7 7 7"/>', right: '<path d="m9 5 7 7-7 7"/>',
  close: '<path d="M6 6l12 12M6 18 18 6"/>',
  play: '<path d="M6 4v16l14-8Z" fill="currentColor"/>',
  gamepad: '<path d="M7 6h10q3 0 4 5l1 6c0 4-3 4-6-1H8c-3 5-6 5-6 1l1-6q1-5 4-5Z"/><path d="M6 11h4M8 9v4M15 12h.1M18 10h.1"/>',
  expand: '<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>',
  scan: '<path d="M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5M4 12h16"/>',
  save: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  share: '<path d="M12 15V3m-5 5 5-5 5 5M6 11H4v10h16V11h-2"/>'
};
export const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
export function paintIcons() {
  for (const el of document.querySelectorAll('[data-icon]')) el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon));
}
