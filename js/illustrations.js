// Eggcade's cabinet art. Local coordinates let the same cast appear on
// the marquee, game covers and podium at any size.
const ink = '#17102e';
const svg = (box, art) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" fill="none" stroke="${ink}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${art}</svg>`;
const at = (x, y, scale, angle, art) => `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">${art}</g>`;
const shine = '<path d="M0 -24Q2 -2 18 0Q2 2 0 24Q-3 2 -18 0Q-3 -2 0 -24" fill="currentColor" stroke="none"/>';
const glint = (x,y,size,c='#fff6ab') => at(x,y,size,12,`<g color="${c}">${shine}</g>`);
const star = '<path fill="#ffcc31" d="M0 -31L10 -11L32 -7L16 9L19 31L0 20L-20 30L-16 8L-32 -8L-10 -11Z"/><path d="M-14 -5L-5 -7L0 -18" stroke="#fff6a5" stroke-width="4"/>';
const crown = '<path fill="#ffaf12" d="M-44 -21L-18 -4L0 -32L20 -5L44 -22L35 16Q0 7 -35 16Z"/><path fill="#ffe747" stroke="none" d="M-37 -13L-17 1L0 -26L19 0L39 -15L33 2L-30 8Z"/><g fill="#ffe446" stroke-width="4"><circle cx="-44" cy="-21" r="6"/><circle cy="-32" r="6"/><circle cx="44" cy="-22" r="6"/></g><circle cy="-4" r="5" stroke-width="3" fill="#ff4775"/>';
const band = `<path fill="#fb3d5b" d="M62 -41Q89 -80 124 -64Q116 -44 80 -34Q118 -33 123 -13Q91 -9 66 -24Z"/>
<path fill="#fa3755" d="M-69 -51Q-5 -75 68 -53L78 -24Q4 -49 -78 -22Z"/>
<path stroke="#ff95a1" stroke-width="6" d="M-56 -48Q-28 -57 8 -56"/>
<path fill="#b62058" d="M59 -48Q82 -60 82 -34L74 -25L63 -28Z"/>`;
const glasses = `<path fill="#211736" d="M-75 -15Q-36 -22 0 -10Q35 -22 75 -15L70 -3Q69 32 34 28Q12 27 7 1H-6Q-12 29 -39 28Q-66 27 -70 -4Z"/>
<path stroke="#8879e2" stroke-width="7" d="M-54 3L-43 -8M-42 14L-22 -6M25 4L36 -7M37 14L59 -8"/>`;
const eyes = '<g fill="#19132e" stroke="none"><ellipse cx="-31" cy="3" rx="10" ry="17"/><ellipse cx="31" cy="3" rx="10" ry="17"/></g><g fill="white" stroke="none"><circle cx="-34" cy="-3" r="3.7"/><circle cx="28" cy="-3" r="3.7"/></g>';
const laugh = '<path fill="#341534" d="M-23 24Q0 30 23 24C21 63 -20 64 -23 24Z"/><path fill="#ff6278" stroke="none" d="M-15 42Q-3 31 14 42Q0 59 -15 42Z"/>';
const faces = {
  happy: eyes + laugh,
  cool: glasses + '<path d="M-13 39Q0 48 15 34"/>',
  wink: '<path d="M19 4Q32 -10 44 2" stroke-width="9"/><ellipse cx="-30" cy="3" rx="7" ry="14" fill="#18132f"/>' + laugh,
  fierce: eyes + '<path d="M-51 -20L-17 -10M51 -20L17 -10M-15 40Q0 26 15 40" stroke-width="8"/>',
  shock: eyes + '<ellipse cy="36" rx="13" ry="17" fill="#391635"/><path stroke="#ff6f80" d="M-5 45L3 44"/>',
  win: '<path d="M-44 4Q-32 -16 -19 4M19 4Q32 -16 44 4" stroke-width="9"/>' + laugh
};
function shell(color, face, hat='') {
  return `<path fill="${color}" stroke-width="8" d="M-85 19C-85 -30 -43 -108 0 -108C43 -108 85 -32 85 19C85 70 49 92 0 92C-48 92 -85 70 -85 19Z"/>
  <path fill="#731245" opacity=".22" stroke="none" d="M-80 25C-61 92 62 74 64 -6Q65 -37 45 -73Q79 -28 81 19C81 101 -71 116 -80 25"/>
  <path d="M-37 -69Q-19 -90 2 -89" stroke-width="13" stroke="white" opacity=".67"/>
  <path d="M-66 -16L-68 -8" stroke-width="8" stroke="white" opacity=".6"/>
  <g fill="#ff586b" opacity=".68" stroke="none"><ellipse cx="-51" cy="25" rx="13" ry="7"/><ellipse cx="51" cy="25" rx="13" ry="7"/></g>
  ${faces[face]}${hat}`;
}
const fist = '<path fill="#fff9ea" d="M-15 16C-30 7 -27 -9 -17 -11Q-17 -24 -4 -20Q7 -27 14 -16Q27 -13 21 2Q18 21 1 22Z"/><path d="M-16 6Q-5 -4 4 5M-17 -9L-11 -7" stroke-width="4"/>';
function jumper(c, face, hat='') {
  return `<path d="M-67 24Q-92 23 -108 -4M64 12Q92 9 100 -20M-31 77L-47 100M25 68L42 108" stroke-width="13"/>
    <g fill="${ink}"><ellipse cx="-55" cy="102" rx="22" ry="12" transform="rotate(-18 -55 102)"/><ellipse cx="49" cy="108" rx="22" ry="12" transform="rotate(14 49 108)"/></g>
    ${shell(c,face,hat)}${at(-110,-6,1,-36,fist)}${at(103,-26,1.18,23,fist)}`;
}
export const portrait = (c, won=false) => svg('-100 -153 200 250', shell(c, won?'win':'happy',won?at(0,-110,1,-7,crown):''));

const pan = `<path stroke-width="10" fill="#7976a3" d="M123 -11L217 -28L220 6L121 16Z"/>
<path fill="#37305e" stroke-width="9" d="M186 -28L331 -57C367 -62 372 -13 341 -8L190 7Q170 -7 186 -28Z"/>
<path d="M198 -21L321 -46" stroke-width="7" stroke="#736e99"/><ellipse cx="336" cy="-33" rx="10" ry="8" fill="#17102e"/>
<path stroke-width="10" fill="#302955" d="M-220 -4L-196 45C-161 139 164 129 194 43L217 -5Z"/>
<path fill="#685399" stroke="none" d="M-204 19Q-107 81 204 13L193 37Q65 111 -186 55Z"/>
<path d="M-170 64Q-117 95 -27 96" stroke="#ff74a6" stroke-width="7"/>
<ellipse rx="219" ry="67" fill="#a099d5" stroke-width="10"/>
<ellipse rx="200" ry="52" fill="#1f183d" stroke-width="6"/>
<path fill="#44376b" stroke="none" d="M-176 16Q-127 -48 33 -40Q148 -38 187 10Q-7 85 -176 16"/>
<path d="M-189 27C-135 59 -13 62 31 59M143 -42L177 -31" stroke="#eeeaff" stroke-width="6"/>`;
const bolt = '<path d="M-5 -39L-29 9L-4 5L-8 41L28 -12L2 -7L16 -39Z" fill="#ffe035" stroke-width="5"/>';
const sparks = (items) => items.map(([x,y,s,a,color]) => at(x,y,s,a,`<path d="M-6 -12L6 -12L6 12L-6 12Z" fill="${color}" stroke="none"/>`)).join('');
export function marquee() {
  return svg('0 0 760 550', `
    <defs>
      <pattern id="dots" width="13" height="13" patternUnits="userSpaceOnUse"><circle cx="6" cy="6" r="2.4" stroke="none" fill="#b799ff"/></pattern>
      <radialGradient id="pop"><stop stop-color="#c481ff"/><stop offset="1" stop-color="#753ef6"/></radialGradient>
    </defs>
    <g stroke="none">
      <path fill="url(#pop)" d="M315 450L113 475L172 412L22 399L151 333L39 235L156 251L85 129L248 195L215 92L331 167L430 27L445 168L580 57L535 194L715 129L568 298L718 262L560 377L661 426L508 429L548 503Z"/>
      <path fill="url(#dots)" opacity=".6" d="M104 367L43 272L167 287L110 160L252 220L375 159L547 101L502 210L668 162L544 327L590 419L230 471Z"/>
      <path fill="#b679ff" d="M301 409L57 392L273 354L123 198L305 318L249 141L368 293L531 120L453 311L654 224L503 378Z"/>
    </g>
    ${sparks([[97,211,1,-53,'#ff6e92'],[522,91,.8,29,'#58edff'],[623,156,1,49,'#ff5077'],[75,443,.85,31,'#3ef9d6'],[647,373,.7,-40,'#ffb652'],[517,488,.9,30,'#ff538b'],[270,45,.67,-30,'#ff6392']])}
    ${at(149,122,.9,-15,star)}${at(596,282,.7,15,star)}${at(680,199,1,27,bolt)}
    ${glint(64,297,1,'#76f7ff')}${glint(462,67,1.05)}${glint(203,64,.55,'#fff')}${glint(601,409,.78)}
    <g transform="translate(332 399) rotate(8)">
      <ellipse cx="18" cy="117" rx="176" ry="15" fill="#0c0725" stroke="none" opacity=".45"/>
      ${pan}
    </g>
    <g stroke="#ffe190" stroke-width="9"><path d="M180 374Q130 357 94 320M194 400Q158 396 129 382M475 374L512 336M476 395L553 357"/></g>
    <g class="cast left">${at(162,286,.78,-24,jumper('#55e1ff','shock'))}</g>
    <g class="cast right">${at(519,237,.83,24,jumper('#ff86be','wink'))}</g>
    <g class="cast lead">${at(332,182,1.25,-10,jumper('#ffcf30','happy',band))}</g>
    <path d="M294 355L287 311M329 349L328 302M359 367L369 337" stroke="#ffe686" stroke-width="8"/>
    ${at(90,398,.73,13,star)}${glint(246,337,1.15,'white')}${glint(434,244,.72,'white')}${glint(545,434,1.15,'#67f7ff')}${glint(169,485,.69)}
    <path d="M201 501Q254 530 334 532M240 532L264 538M643 346L703 341" stroke="#a281ff" stroke-width="6"/>
  `);
}

const tomato = '<circle r="56" fill="#ff4242"/><path fill="#45df65" d="M-7 -43L-36 -64L-9 -58L-4 -80L9 -60L39 -65L20 -47L34 -35L5 -41L-16 -28Z"/><path d="M-40 -9Q-39 -20 -30 -25" stroke="white" stroke-width="10"/>';
const chefHat = '<path fill="#fff9ee" d="M-55 25L-61 -6C-102 -18 -66 -75 -37 -58C-22 -95 23 -91 35 -62C78 -75 95 -26 57 -11L53 24Z"/><path d="M-52 6L51 6M-24 3L-30 -18M23 3L27 -15" stroke="#b8afda" stroke-width="6"/>';
const butter = '<path fill="#ffc12c" d="M-66 17V-19L23 -43L66 -21V17L-25 42Z"/><path fill="#fff191" d="M-66 -19L23 -43L66 -21L-23 3Z"/><path d="M-23 3V40"/>';
const pepper = '<path fill="#ff443d" d="M-11 -58C67 -65 46 47 -40 58C12 21 -57 -50 -11 -58Z"/><path d="M-7 -56Q-18 -77 3 -87" stroke="#45ae38" stroke-width="15"/><path d="M-10 -37L-7 -15" stroke="#fff8ae" stroke-width="9"/>';
const cookie = '<circle r="53" fill="#f9ae43"/><path d="M-37 -17Q-25 -43 7 -39" stroke="#ffdf74"/><path d="M-15 -17l1 2M16 -24l1 3M3 12l1 2M-25 20l3 3M27 10l1 2" stroke="#74372a" stroke-width="14"/>';
const target = '<circle r="69" fill="#fff"/><circle r="48" fill="#527fff"/><circle r="32" fill="#fff"/><circle r="16" fill="#fe5374"/>';
const covers = {
  shuffle: ['#bc8dff','#7442dd',at(150,106,.75,-7,shell('#ffcd31','wink'))+at(233,104,.64,18,bolt)],
  party: ['#ffb3dc','#ff3d8b', at(78,116,.5,-16,shell('#65d4ff','happy'))+at(224,116,.5,16,shell('#a5f05a','wink'))+at(150,106,.66,0,shell('#ffcf30','win'))+at(150,30,.72,-6,crown)],
  rumble: ['#a967ff','#6535dd', at(142,137,.54,-8,pan)+at(100,84,.48,-23,shell('#ffcf30','fierce',band))+at(196,65,.42,23,shell('#ff87ac','shock'))+at(147,49,.42,8,bolt)],
  tennis: ['#ff9675','#f93f64', at(104,113,.7,-9,shell('#ffecac','fierce',band))+at(179,129,.23,-56,pan)+at(219,61,.65,18,tomato)],
  rotten: ['#adf459','#30b77c', at(156,106,.75,14,shell('#bbf442','cool'))+'<path d="M72 99q-18 -11 -8 -26t-2 -23M240 102q20 -18 10 -31t1 -22" stroke="#236754" stroke-width="7"/>'],
  chef: ['#ffbd44','#ff6b33', at(146,119,.72,8,shell('#fff5db','fierce'))+at(162,47,.76,10,chefHat)+at(240,80,.51,14,bolt)],
  curling: ['#6ce8ff','#3277f4',at(201,92,.87,0,target)+at(98,108,.56,-22,shell('#ff93bc','happy'))],
  butter: ['#ffe963','#fa9e24',at(95,101,.6,-10,shell('#65d4ff','cool'))+at(211,97,.88,18,butter)],
  pepper: ['#ff7c86','#d5367b',at(110,107,.68,13,shell('#ffdbc0','shock'))+at(213,89,.93,25,pepper)],
  crumbs: ['#c995ff','#8150e4',at(153,101,.7,-9,shell('#ffae42','win'))+at(60,78,.6,28,cookie)+at(235,115,.55,-26,cookie)]
};
export function cover(id) {
  const [a,b,scene] = covers[id] || ['#b697ff','#774aea',at(150,102,.72,-8,shell('#ffcf30','happy'))];
  const rays = Array.from({length:16},(_,n)=>`<path transform="rotate(${n*22.5} 150 110)" d="M150 110L121 -110H162Z"/>`).join('');
  return svg('0 0 300 180', `<rect width="300" height="180" fill="${b}" stroke="none"/><g fill="${a}" stroke="none" opacity=".52">${rays}</g>
    ${glint(32,100,.62)}${glint(258,40,.65)}${glint(87,28,.47,'white')}${at(48,42,.39,-18,star)}${scene}${glint(251,139,.63,'white')}`);
}
