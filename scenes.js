// Entry points of the two 3D scenes. Small on purpose: Three.js and the scenes load only when someone opens one.
// Either scene can be switched off in config.js: LUMORA_CFG.scenes = { gem: false, universe: false }.
import { T } from './scenes-i18n.js?v=4';

const om = () => window.OMG;
const lang = () => (om() && om().lang) || 'en';
const cfg = (window.LUMORA_CFG || {}).scenes || {};
const ON = { gem: cfg.gem !== false, uni: cfg.universe !== false };

function labels() {
  document.querySelectorAll('[data-sc]').forEach(e => { e.textContent = T(lang(), e.dataset.sc); });
  document.querySelectorAll('[data-scene=gem]').forEach(e => { e.hidden = !ON.gem; });
  const vs = document.getElementById('viewSeg'); if (vs) vs.hidden = !ON.uni;
}
labels(); addEventListener('omg:lang', labels);

let busy = false;
async function load(file, fn, arg) {
  if (busy || document.querySelector('.scn.in')) return; busy = true; const o = om(); const tm = setTimeout(() => o && o.toast(T(lang(), 'loading')), 250);
  try { const m = await import(file); m[fn](arg); }
  catch (e) { console.warn(e); o && o.toast(T(lang(), 'netFail')); }
  finally { clearTimeout(tm); busy = false; }
}
const openGem = o => load('./gem.js?v=10', 'openGem', o || {});
const openUni = o => load('./universe.js?v=21', 'openUniverse', o || {});
const openCrystalEntry = o => load('./crystal-entry.js?v=28', 'openCrystalEntry', o || {});

/* the visible community cards, so their thumbnails can lift off into the sky */
function visibleCards() {
  const out = [], vh = innerHeight;
  document.querySelectorAll('#inspoGal .work').forEach(w => {
    const fig = w.querySelector('.fig'), id = w.querySelector('[data-copy]')?.dataset.copy, r = fig && fig.getBoundingClientRect();
    if (id && r && r.bottom > 0 && r.top < vh) out.push({ id, rect: { left: r.left, top: r.top, width: r.width, height: r.height }, html: fig.querySelector('svg')?.outerHTML || '' });
  });
  return out.slice(0, 12);
}

document.addEventListener('click', e => {
  if (e.target.closest('[data-scene=gem]')) { e.preventDefault(); if (ON.gem) openCrystalEntry(); return; }
  const v = e.target.closest('#viewSeg [data-view=uni]'); if (v && ON.uni) { e.preventDefault(); openUni({ cards: visibleCards() }); }
});

/* a shared planet link (?u=<design id>) and a remix kept across a sign-in open the universe once the community has loaded */
let first = true;
const initialHash = location.hash;
let entryFirst = true;
function maybeOpenCrystalEntry() {
  if (!entryFirst) return;
  const qEntry = new URLSearchParams(location.search);
  if (!ON.gem || qEntry.has('u') || qEntry.has('scene') || (initialHash !== '' && initialHash !== '#home')) { entryFirst = false; document.documentElement.classList.remove('cx-boot'); return; }
  entryFirst = false;
  // On a very slow line the visitor is already on the home page by now (cx-boot ends by itself): leave them there.
  import('./crystal-entry.js?v=28').then(() => { if (document.documentElement.classList.contains('cx-boot')) openCrystalEntry(); }).catch(e => { console.warn(e); document.documentElement.classList.remove('cx-boot'); });
}
addEventListener('omg:comm', () => {
  // The crystal selector is the landing experience for a clean visit. Deep
  // links and an explicit section hash keep their existing routing behavior.
  maybeOpenCrystalEntry();
  if (!first || !ON.uni) return; first = false;
  const q = new URLSearchParams(location.search), u = q.get('u');
  if (u) { q.delete('u'); try { history.replaceState(history.state, '', location.pathname + (q.toString() ? '?' + q : '') + '#inspo'); } catch (e) { } if (location.hash !== '#inspo') location.hash = 'inspo'; return openUni({ focus: u }); }
  try { const r = JSON.parse(sessionStorage.getItem('omg_remix') || 'null'); if (r && Date.now() - (r.at || 0) < 20 * 60e3 && om() && om().signedIn) { location.hash = 'inspo'; openUni({ resume: true }); } } catch (e) { }
});
// Cloud data is optional: open the landing scene at once (window.OMG is ready before this module runs).
maybeOpenCrystalEntry();

// Local review links leave production routing, shared designs and sign-in callbacks alone.
if (['127.0.0.1','localhost'].includes(location.hostname)) {
  const params=new URLSearchParams(location.search);
  const scene=params.get('scene');
  if(!params.has('u') && (scene==='gem'||scene==='universe')){
    first=false;
    params.delete("scene");
    const query=params.toString();
    history.replaceState(history.state,"",location.pathname+(query?"?"+query:"")+location.hash);
    requestAnimationFrame(()=>{
      if(scene==='gem' && ON.gem) openGem();
      if(scene==='universe' && ON.uni) openUni({cards:visibleCards()});
    });
  }
}
