// Open-source libraries under our own address: jsDelivr and Google's storage are often blocked or very slow in
// mainland China, and without the first one there is no sign-in and no community. Only the files listed here are passed on.
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/';
const FILES = {
  'supabase-2.121.0.js': 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.js',
  'qrcode-1.4.4.js': 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js',
  'mp-0.10.14/vision_bundle.mjs': MP + 'vision_bundle.mjs',
  'mp-0.10.14/wasm/vision_wasm_internal.js': MP + 'wasm/vision_wasm_internal.js',
  'mp-0.10.14/wasm/vision_wasm_internal.wasm': MP + 'wasm/vision_wasm_internal.wasm',
  'mp-0.10.14/wasm/vision_wasm_nosimd_internal.js': MP + 'wasm/vision_wasm_nosimd_internal.js',
  'mp-0.10.14/wasm/vision_wasm_nosimd_internal.wasm': MP + 'wasm/vision_wasm_nosimd_internal.wasm',
  'mp-0.10.14/hand_landmarker.task': 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
};
const TYPE = { js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', wasm: 'application/wasm', task: 'application/octet-stream' };
export async function onRequestGet({ request, params, waitUntil }) {
  const name = [].concat(params.path || []).join('/'), from = Object.hasOwn(FILES, name) && FILES[name];
  if (!from) return new Response('not found', { status: 404 });
  const key = new URL(request.url); key.search = '';
  try { const hit = await caches.default.match(key.href); if (hit) return hit; } catch { /* fetch it below */ }
  const r = await fetch(from, { cf: { cacheEverything: true, cacheTtl: 31536000 } });
  if (!r.ok) return new Response('unavailable', { status: 502, headers: { 'Cache-Control': 'no-store' } });
  const out = new Response(r.body, { headers: { 'Content-Type': TYPE[name.split('.').pop()], 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } });
  waitUntil(caches.default.put(key.href, out.clone()).catch(() => { }));
  return out;
}
