// A second way to our Supabase project for visitors whose network does not reach supabase.co (often mainland China).
// It passes on accounts, community data and photos only; who may read or write what is still decided by the rules in the database.
const BASE = 'https://fxspzkpexdqffalmslof.supabase.co/', PHOTO = 'storage/v1/object/public/photos/';
const OPEN = ['auth/v1/', 'rest/v1/', 'storage/v1/object/'];
const SEND = ['apikey', 'authorization', 'content-type', 'accept', 'accept-profile', 'content-profile', 'prefer', 'range', 'x-client-info', 'x-supabase-api-version', 'x-upsert', 'cache-control'];
const BACK = ['content-type', 'content-range', 'location', 'preference-applied', 'retry-after', 'x-supabase-api-version', 'x-sb-error-code'];
export async function onRequest({ request, waitUntil }) {
  const url = new URL(request.url), path = url.pathname.slice(4), m = request.method;
  if (!OPEN.some(p => path.startsWith(p)) || /%2e|%2f|%5c|\\|\.\./i.test(path)) return new Response('not found', { status: 404 });
  if (!['GET', 'HEAD', 'POST', 'PATCH', 'PUT', 'DELETE'].includes(m)) return new Response('not allowed', { status: 405 });
  const from = request.headers.get('origin'); // only our own pages
  if (from && from !== url.origin) return new Response('not allowed', { status: 403 });
  const photo = m === 'GET' && path.startsWith(PHOTO), key = url.origin + url.pathname;
  if (photo) { try { const hit = await caches.default.match(key); if (hit) return hit; } catch { /* fetch it below */ } }
  const h = {}; for (const k of SEND) { const v = request.headers.get(k); if (v) h[k] = v; }
  const r = await fetch(BASE + path + (photo ? '' : url.search), { method: m, headers: photo ? {} : h, body: m === 'GET' || m === 'HEAD' ? undefined : request.body, redirect: 'manual' });
  const o = new Headers(); for (const k of BACK) { const v = r.headers.get(k); if (v) o.set(k, v); }
  o.set('X-Content-Type-Options', 'nosniff'); o.set('Content-Security-Policy', "default-src 'none'; sandbox"); o.set('Cache-Control', 'no-store');
  if (path.startsWith('storage/v1/object/public/')) { // visitors upload these: nothing but pictures may appear under our address
    if (!photo || !r.ok || !/^image\/(jpeg|png|webp)\b/.test(r.headers.get('content-type') || '')) return new Response('not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
    o.set('Cache-Control', 'public, max-age=3600');
    const out = new Response(r.body, { headers: o }); waitUntil(caches.default.put(key, out.clone()).catch(() => { })); return out;
  }
  return new Response(r.body, { status: r.status, headers: o });
}
