// Cloudflare Pages answers a request for part of a file with the whole file. iPhones refuse to play a video that way,
// so parts of the opening films are cut out here. Everything else in /entry passes straight through.
const LONG = 'public, max-age=2592000'; // the films carry ?v… in their address
export async function onRequestGet({ request, env, waitUntil }) {
  const url = new URL(request.url), range = request.headers.get('range');
  const media = /\.(mp4|m4a)$/.test(url.pathname);
  const m = range && media && /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (media && m) {
    try { const hit = await caches.default.match(request); if (hit) return hit; } catch { /* no cache: cut it below */ }
  }
  const asset = await env.ASSETS.fetch(new Request(url, { headers: media ? {} : request.headers }));
  if (asset.status !== 200 && asset.status !== 304) return asset;
  const h = new Headers(asset.headers); h.set('Cache-Control', LONG);
  if (!media || asset.status !== 200) return new Response(asset.body, { status: asset.status, headers: h });
  h.set('Accept-Ranges', 'bytes');
  let size = Number(asset.headers.get('content-length')) || 0, body = asset.body;
  if (!size) { const b = await asset.arrayBuffer(); size = b.byteLength; body = new Response(b).body; }
  h.set('Content-Length', String(size));
  if (!m || (!m[1] && !m[2])) return new Response(body, { headers: h });
  let a = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2])), z = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (a >= size || a > z) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  // keep the whole film near the visitor, so the next part comes straight from there
  waitUntil((async () => { const full = await env.ASSETS.fetch(new Request(url)); const fh = new Headers(h); await caches.default.put(url.href, new Response(full.body, { headers: fh })); })().catch(() => { }));
  h.set('Content-Range', `bytes ${a}-${z}/${size}`); h.set('Content-Length', String(z - a + 1));
  const out = new FixedLengthStream(z - a + 1), w = out.writable.getWriter(), r = body.getReader();
  waitUntil((async () => {
    let at = 0;
    for (;;) {
      const { done, value } = await r.read(); if (done) break;
      const from = Math.max(0, a - at), to = Math.min(value.length, z + 1 - at); at += value.length;
      if (to > from) await w.write(value.subarray(from, to));
      if (at > z) break;
    }
    await w.close(); await r.cancel();
  })().catch(() => { r.cancel().catch(() => { }); }));
  return new Response(out.readable, { status: 206, headers: h });
}
