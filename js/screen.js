// How strong is this screen? Browsers built into TVs have a small fraction of a laptop's power, so they get a lighter picture.
const qs = new URLSearchParams(location.search), KEY = 'eggcade-3d';
const store = { get() { try { return localStorage.getItem(KEY); } catch { return null; } }, set(v) { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch {} } };
export function weakName(agent, chip) { return /\bTV\b|SmartTV|SMART-TV|GoogleTV|BRAVIA|AFT[A-Z]|CrKey|Tizen|Web0S|webOS|NetCast|HbbTV|Roku|VIDAA/i.test(agent) || /Mali|PowerVR|VideoCore|Vivante|Immortalis|SwiftShader|llvmpipe|softpipe|Basic Render/i.test(chip) || (/Adreno/i.test(chip) && /Android/i.test(agent)); }
function look() {
  if (qs.has('lite')) return qs.get('lite') !== '0'; const was = store.get(); if (was === 'trying') { store.set(null); return true; } if (was?.startsWith('slow') && Date.now() - +was.slice(5) < 7 * 864e5) return true;
  let chip = ''; try { const gl = document.createElement('canvas').getContext('webgl2'); chip = String(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL || gl.RENDERER)); gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch {}
  return weakName(navigator.userAgent, chip);
}
export const LITE = look();
// The full picture leaves a note while it loads. If it never finishes, the next visit gets the light one.
if (!LITE) { store.set('trying'); addEventListener('pagehide', () => { if (store.get() === 'trying' && performance.now() < 4000) store.set(null); }); }
export const loaded = () => { if (!LITE && store.get() === 'trying') store.set(null); };
export function tooSlow(room) { if (LITE || qs.get('lite') === '0') return; store.set(`slow ${Date.now()}`); const u = new URL(location.href); u.searchParams.set('room', room); location.replace(u); } // same room, so the phones come straight back
