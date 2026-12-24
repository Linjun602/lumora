// After a feedback message was saved: asks the shop function to tell the shop by email. Carries no content; the function reads new messages from the database.
export async function onRequestPost({ request }) {
  const from = request.headers.get('origin');
  if (from && from !== new URL(request.url).origin) return new Response('not allowed', { status: 403 });
  const r = await fetch('https://fxspzkpexdqffalmslof.supabase.co/functions/v1/shop/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  return new Response(await r.text(), { status: r.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
