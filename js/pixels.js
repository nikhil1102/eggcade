// Tiny pixel-art sprites, drawn as crisp SVG so they stay sharp on a phone and on a 4K TV.
// Each sprite is a grid of characters; each character is a colour from the palette below.
const INK = {
  y: '#b86a00', Y: '#ffc21a', W: '#fff6d8', k: '#15112b',
  d: '#8d84c9', D: '#3a3170', h: '#6c63a8',
  r: '#a3122a', R: '#ff3b4e', g: '#3df2a0',
  b: '#c99a1a', B: '#ffe27a', s: '#33e1ff',
  c: '#8a5a20', C: '#e0a85a',
  w: '#a79fd0', M: '#ff3d8b',
};

const SPRITES = {
  egg: [
    '...yyyy...',
    '..yYYYYy..',
    '.yYWWYYYy.',
    '.yYWYYYYy.',
    'yYYYYYYYYy',
    'yYYYYYYYYy',
    'yYkYYYYkYy',
    'yYYYYYYYYy',
    'yYYkkkkYYy',
    '.yYYYYYYy.',
    '.yyYYYYyy.',
    '..yyyyyy..',
  ],
  rumble: [
    '............',
    '..dddddd....',
    '.dDDDDDDd...',
    'dDDyyyDDDd..',
    'dDyYYYyDDdhh',
    'dDyYYYyDDdhh',
    'dDDyyyDDDd..',
    '.dDDDDDDd...',
    '..dddddd....',
    '............',
  ],
  tennis: [
    '....gg....',
    '...gggg...',
    '..rRggRr..',
    '.rRRRRRRr.',
    'rRRWRRRRRr',
    'rRWRRRRRRr',
    'rRRRRRRRRr',
    '.rRRRRRRr.',
    '..rRRRRr..',
    '...rrrr...',
  ],
  butter: [
    '............',
    '............',
    '..bbbbbbbb..',
    '.bBBBBBBBBb.',
    '.bBWWWBBBBb.',
    '.bBBBBBBBBb.',
    '.bbbbbbbbbb.',
    'ssssssssssss',
    '.ssssssssss.',
    '............',
  ],
  pepper: [
    '......gg..',
    '.....gg...',
    '....rgRr..',
    '...rRRRRr.',
    '..rRWRRRr.',
    '..rRRRRRr.',
    '..rRRRRr..',
    '...rRRRr..',
    '....rRRr..',
    '.....rr...',
  ],
  crumbs: [
    '..........',
    '..cc...c..',
    '.cCCc.....',
    '.cCCc..cc.',
    '..cc..cCCc',
    '......cCCc',
    '.c.....cc.',
    'cCc.......',
    '.c...cc...',
    '.....cc...',
  ],
  shuffle: [
    '.wwwwwwww.',
    'wWWWWWWWWw',
    'wWMMWWMMWw',
    'wWMMWWMMWw',
    'wWWWWWWWWw',
    'wWWWMMWWWw',
    'wWWWMMWWWw',
    'wWMMWWMMWw',
    'wWMMWWMMWw',
    '.wwwwwwww.',
  ],
};

export function sprite(name) {
  const rows = SPRITES[name] || SPRITES.egg, w = rows[0].length, h = rows.length;
  let out = '';
  rows.forEach((row, y) => {
    for (let x = 0; x < w; x++) { // merge runs of the same colour into one rect
      const ch = row[x]; if (ch === '.') continue;
      let n = 1; while (x + n < w && row[x + n] === ch) n++;
      out += `<rect x="${x}" y="${y}" width="${n}" height="1" fill="${INK[ch]}"/>`;
      x += n - 1;
    }
  });
  return `<svg viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" aria-hidden="true">${out}</svg>`;
}

// Fill every <i data-px="name"></i> on the page.
export function paintSprites(root = document) {
  for (const el of root.querySelectorAll('[data-px]')) if (!el.firstChild) el.innerHTML = sprite(el.dataset.px);
}
