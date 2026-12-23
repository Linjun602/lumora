// Passes the cart on to the shop function, so a phone that reaches this site can also pay when the way to Supabase is blocked.
const SHOP = 'https://fxspzkpexdqffalmslof.supabase.co/functions/v1/shop/checkout';
export async function onRequestPost({ request }) {
  const body = await request.text(); if (body.length > 60000) return Response.json({ error: 'bad cart' }, { status: 413 });
  const h = { 'Content-Type': 'application/json', Origin: 'https://omgemshop.com' };
  for (const k of ['apikey', 'authorization']) { const v = request.headers.get(k); if (v) h[k] = v; }
  const r = await fetch(SHOP, { method: 'POST', headers: h, body });
  return new Response(r.body, { status: r.status, headers: { 'Content-Type': r.headers.get('content-type') || 'application/json', 'Cache-Control': 'no-store' } });
}
