// Shared backend (Supabase). Leave both empty and the site runs in browser-only preview mode.
// url: Project Settings → API → Project URL. key: the "anon" / "publishable" key – it is meant to be
// public; what it may do is limited by the rules in supabase/schema.sql. Never put the service_role key here.
window.LUMORA_CFG = {
  url: 'https://fxspzkpexdqffalmslof.supabase.co',
  key: 'sb_publishable_XguDMdazkuKVw4l-I5fglQ_nxcV-Q-x',
  // true once Stripe and the shop Edge Function are set up (supabase/支付设置.md); false keeps the demo checkout
  pay: true,
  // customer service on WhatsApp Business: country code + number, digits only (e.g. '49301234567'). Empty hides every WhatsApp button.
  whatsapp: '8613912842191'
};
