// The overlay shell shared by the opening and the 3D scenes. No Three.js in here, so the opening shows without waiting for it.
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function loadCss() {
  if (document.getElementById('scnCss')) return;
  const l = document.createElement('link'); l.id = 'scnCss'; l.rel = 'stylesheet'; l.href = 'scenes.css?v=6'; document.head.appendChild(l);
}

/* the overlay shell: brand, close, live region; Esc, back button and focus handled the same way in both scenes */
export function shell({ cls, label, onClose }) {
  loadCss();
  const el = document.createElement('div'); el.className = 'scn ' + (cls || ''); el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', label);
  el.innerHTML = `<canvas tabindex="0"></canvas><div class="top"><a class="brand" href="#home">OMGem!</a><button class="xb" aria-label="${label}">×</button></div><div class="live" role="status" aria-live="polite"></div>`;
  const back = document.activeElement; document.body.appendChild(el); document.documentElement.classList.add('scn-on');
  requestAnimationFrame(() => el.classList.add('in'));
  let closed = false, pushed = false;
  try { history.pushState({ scn: 1 }, ''); pushed = true; } catch (e) { }
  const pop = () => { if (!closed) done(true); };
  const key = e => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
  addEventListener('popstate', pop); addEventListener('keydown', key);
  function done(fromPop) {
    if (closed) return; closed = true; removeEventListener('popstate', pop); removeEventListener('keydown', key);
    try { onClose?.(); } catch (error) { console.warn(error); } el.classList.remove('in'); document.documentElement.classList.remove('scn-on');
    setTimeout(() => el.remove(), 360); if (back && back.focus) try { back.focus(); } catch (e) { }
    if (!fromPop && pushed) try { history.back(); } catch (e) { }
  }
  function close() { done(false); }
  el.querySelector('.xb').onclick = close; el.querySelector('.brand').onclick = e => { e.preventDefault(); close(); location.hash = 'home'; };
  return { el, close, closeQuiet: () => { pushed = false; done(false); }, say: m => { el.querySelector('.live').textContent = m; }, get closed() { return closed; } };
}
