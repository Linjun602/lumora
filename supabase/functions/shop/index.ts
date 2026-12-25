// OMGem! shop backend – one Supabase Edge Function with three routes:
//   POST /shop/checkout  shopper's cart → priced on the server → Stripe Checkout URL
//   POST /shop/webhook   Stripe events → order paid / cancelled / refunded, confirmation email, new-order email to the shop
//   POST /shop/notify-test  admin gets a sample of the new-order email
//   POST /shop/feedback   after a feedback message was saved: emails new messages to the shop
//   POST /shop/ship      admin enters a tracking number → order shipped, shipping email
// Deploy with "Verify JWT" turned OFF (Stripe can't send a Supabase token; the routes check callers themselves).
// Secrets (Edge Functions → Secrets): STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, RESEND_API_KEY. Optional: SHOP_NOTIFY.
// Optional: SHOP_URL (default https://omgemshop.com), SHOP_FROM, SHOP_REPLY_TO.
// Prices are never taken from the browser: they are recomputed from the bead table in the live index.html.

const SB = Deno.env.get('SUPABASE_URL')!;
const SR = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || (() => {
  try { return String(Object.values(JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'))[0] || ''); } catch { return ''; }
})();
const STRIPE = Deno.env.get('STRIPE_SECRET_KEY') || '';
const WHSEC = Deno.env.get('STRIPE_WEBHOOK_SECRET') || '';
const RESEND = Deno.env.get('RESEND_API_KEY') || '';
const SITE = (Deno.env.get('SHOP_URL') || 'https://omgemshop.com').replace(/\/$/, '');
const FROM = Deno.env.get('SHOP_FROM') || 'OMGem! <noreply@omgemshop.com>';
const REPLY = Deno.env.get('SHOP_REPLY_TO') || 'hello@omgemshop.com';
const ORIGINS = [SITE, 'https://www.omgemshop.com', 'http://localhost:8765', 'http://127.0.0.1:8765'];
const EU = ['AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','IE','IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE','HU'];
// also delivered to (2026-12-23): USA, mainland China, East and Southeast Asia; the shop pays import duties and taxes everywhere. Same list in agb.html and versand.html.
const SHIP_TO = [...EU, 'US', 'CN','HK','MO','TW','JP','KR','SG','MY','TH','VN','PH','ID','BN','KH','LA'];
const LANGS = ['de','en','zh','fr','it','es','pl','ru','uk','ja','ko']; // the shop's languages; texts missing in T fall back to English

// ---------------------------------------------------------------- helpers
const cors = (req: Request) => {
  const o = req.headers.get('origin') || '';
  return {
    'Access-Control-Allow-Origin': ORIGINS.includes(o) ? o : SITE,
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
};
const json = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), 'Content-Type': 'application/json' } });

function dbHeaders(extra: Record<string, string> = {}) {
  const h: Record<string, string> = { apikey: SR, 'Content-Type': 'application/json', ...extra };
  if (SR.startsWith('eyJ')) h.Authorization = 'Bearer ' + SR;
  return h;
}
async function db(path: string, init: RequestInit = {}) {
  const r = await fetch(`${SB}/rest/v1/${path}`, { ...init, headers: dbHeaders((init.headers || {}) as Record<string, string>) });
  const txt = await r.text();
  if (!r.ok) throw new Error(`db ${r.status}: ${txt}`);
  return txt ? JSON.parse(txt) : null;
}

// Stripe takes form encoding with nested keys: a[b][0][c]=1
function form(obj: unknown, pre = '', out: string[] = []) {
  if (obj === undefined || obj === null) return out;
  if (typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) form(v, pre ? `${pre}[${k}]` : k, out);
  } else out.push(`${encodeURIComponent(pre)}=${encodeURIComponent(String(obj))}`);
  return out;
}
async function stripe(path: string, params: unknown) {
  const r = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + STRIPE, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form(params).join('&'),
  });
  const j = await r.json();
  if (!r.ok) throw new Error('stripe: ' + (j.error?.message || r.status));
  return j;
}

// null: a guest; 'expired': a sign-in that is no longer valid
async function userOf(req: Request): Promise<{ id: string; email: string } | null | 'expired'> {
  const tok = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!tok.startsWith('eyJ')) return null; // the publishable key, i.e. a guest
  const r = await fetch(`${SB}/auth/v1/user`, { headers: { apikey: SR, Authorization: 'Bearer ' + tok } });
  if (r.status >= 500 || r.status === 429) throw new Error('auth ' + r.status); // not known right now: better no answer than a guest order
  const u = r.ok ? await r.json() : null;
  return u?.id ? { id: u.id as string, email: (u.email || '') as string } : 'expired';
}

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const eur = (c: number, lang: string) => {
  const v = (c / 100).toFixed(2);
  return ['de', 'fr', 'it', 'es', 'pl', 'ru', 'uk'].includes(lang) ? v.replace('.', ',') + ' €' : '€' + v;
};

// ---------------------------------------------------------------- bead prices from the live shop page
type Bead = { pe: number; zh: string; en: string; de: string };
let PRICES: { at: number; beads: Map<string, Bead>; craft: number; gift: number; disc: number; free: number; fee: number } | null = null;
async function prices() {
  if (PRICES && Date.now() - PRICES.at < 10 * 60e3) return PRICES;
  const html = await (await fetch(`${SITE}/index.html`, { cache: 'no-store' })).text();
  const mats = html.slice(html.indexOf('const MATS='), html.indexOf(']];', html.indexOf('const MATS=')) + 2);
  const ck = Object.fromEntries([...(/const CK=\{([^}]*)\}/.exec(html)?.[1] || '').matchAll(/'([^']+)':'([^']+)'/g)].map(m => [m[1], m[2]]));
  const soon = new Set([...(/const SOON=new Set\(\[([^\]]*)\]\)/.exec(html)?.[1] || '').matchAll(/'([^']+)'/g)].map(m => m[1]));
  const cur = /de:\{r:[\d.]+,free:([\d.]+),fee:([\d.]+),craft:([\d.]+)(?:,gift:([\d.]+))?/.exec(html);
  const pr = /const PRICE=\{fx:([\d.]+),k:([\d.]+),a:([\d.]+),min:([\d.]+),disc:([\d.]+)\}/.exec(html);
  if (!mats || !cur || !pr || !Object.keys(ck).length) throw new Error('price table not found');
  const [FX, K, A, MIN, DISC] = pr.slice(1).map(Number);
  const beads = new Map<string, Bead>();
  for (const row of mats.matchAll(/\[('(?:[^'\\]|\\.)*'(?:,'(?:[^'\\]|\\.)*')*)\]/g)) {
    const f = [...row[1].matchAll(/'((?:[^'\\]|\\.)*)'/g)].map(m => m[1].replace(/\\(.)/g, '$1'));
    const [id, cz, , zh, en, de, sz, pr] = f;
    if (!id || !sz || soon.has(ck[cz])) continue;
    const sizes = sz.split('/').map(Number), ps = pr.split('/').map(Number);
    let di = 0; sizes.forEach((s, i) => { if (Math.abs(s - 8) < Math.abs(sizes[di] - 8)) di = i; });
    sizes.forEach((s, i) => {
      const vid = /\d/.test(id) ? (i === di ? id : id + '_' + s) : id + s;
      const p = ps[i] ?? ps[ps.length - 1];
      // same formula as index.html: o.pe=Math.max(PRICE.min,Math.round((o.p/PRICE.fx*PRICE.k+PRICE.a)*20)/20)
      beads.set(vid, { pe: Math.max(MIN, Math.round((p / FX * K + A) * 20) / 20), zh, en, de: de || en });
    });
  }
  if (beads.size < 20) throw new Error('price table too small');
  PRICES = { at: Date.now(), beads, craft: +cur[3], gift: cur[4] ? +cur[4] : 3.5, disc: DISC, free: +cur[1], fee: +cur[2] };
  return PRICES;
}

// ---------------------------------------------------------------- texts
const T: Record<string, Record<string, string>> = {
  de: {
    shipInfo: 'Fertigung 3–5 Werktage, danach Versand mit Sendungsnummer. Lieferung spätestens 30 Tage nach deiner Bestellung. Einfuhrabgaben übernehmen wir. Fragen zur Lieferung? Schreib an hello@omgemshop.com.',
    vatX: 'Der Preis ist endgültig: Zölle und Einfuhrsteuern übernehmen wir; bei der Zustellung zahlst du nichts mehr.',
    custom: 'Eigenes Design', item: 'Armband „{n}“', beads: '{n} Perlen', ship: 'Versand', shipFree: 'Kostenloser Versand', gift: 'Geschenkbox', disc: 'Mehrfachrabatt', coinsUsed: 'Kristallmünzen',
    submit: 'Mit „Bezahlen“ bestellst du zahlungspflichtig. Es gelten unsere [AGB]({s}/agb.html) und die [Widerrufsbelehrung]({s}/widerruf.html); für Armbänder nach eigenem oder verändertem Entwurf besteht kein Widerrufsrecht. Alle Preise inkl. MwSt.; Einfuhrabgaben übernehmen wir. [Datenschutz]({s}/datenschutz.html)',
    subjPaid: 'Deine Bestellung {no} bei OMGem!', hi: 'Hallo {n},', paid1: 'danke für deine Bestellung! Wir haben deine Zahlung erhalten. Diese E-Mail ist deine Bestellbestätigung; damit ist der Kaufvertrag zustande gekommen.',
    paid2: 'Wir fädeln dein Armband jetzt von Hand. Das dauert 3–5 Werktage; spätestens 30 Tage nach deiner Bestellung ist es bei dir. Sobald es unterwegs ist, bekommst du eine E-Mail mit der Sendungsnummer.',
    order: 'Bestellung', qty: 'Anzahl', sub: 'Zwischensumme', total: 'Gesamt', vat: 'Alle Preise inkl. Umsatzsteuer (abgeführt über IOSS); bei der Zustellung fallen keine weiteren Steuern oder Zölle an.', addr: 'Lieferadresse',
    legal: 'Es gelten unsere AGB: {s}/agb.html · Widerrufsbelehrung und Muster-Widerrufsformular: {s}/widerruf.html (Armbänder nach eigenem oder verändertem Entwurf sind vom Widerrufsrecht ausgenommen; für sie gilt unsere freiwillige 7-Tage-Rückgabe).',
    seller: 'Verkäufer', q: 'Fragen? Antworte einfach auf diese E-Mail.',
    subjShip: 'Dein Armband ist unterwegs – {no}', ship1: 'gute Nachricht: deine Bestellung {no} ist unterwegs.', track: 'Sendungsnummer', trackBtn: 'Sendung verfolgen',
    ship2: 'Bitte prüfe dein Armband nach Erhalt. Wenn etwas nicht stimmt, antworte einfach auf diese E-Mail.',
  },
  en: {
    shipInfo: 'Strung in 3–5 working days, then shipped with a tracking number. Delivered within 30 days of your order at the latest. We cover import duties and taxes. Questions about delivery? Email hello@omgemshop.com.',
    vatX: 'The price is final: we cover import duties and taxes, so there is nothing more to pay on delivery.',
    custom: 'Own design', item: 'Bracelet “{n}”', beads: '{n} beads', ship: 'Shipping', shipFree: 'Free shipping', gift: 'gift box', disc: 'multi-bracelet discount', coinsUsed: 'Crystal coins',
    submit: 'By clicking “Pay” you place a binding order. Our [terms]({s}/agb.html?lang=en) and [withdrawal notice]({s}/widerruf.html?lang=en) apply; bracelets made to your own or a changed design cannot be withdrawn from. All prices include VAT where it applies; we cover import charges. [Privacy]({s}/datenschutz.html?lang=en)',
    subjPaid: 'Your OMGem! order {no}', hi: 'Hi {n},', paid1: 'thank you for your order! We have received your payment. This email is your order confirmation; the purchase contract is now in place.',
    paid2: 'We are now stringing your bracelet by hand. This takes 3–5 working days, and it reaches you within 30 days of your order at the latest. Once it ships, you get an email with the tracking number.',
    order: 'Order', qty: 'Qty', sub: 'Subtotal', total: 'Total', vat: 'All prices include VAT (paid through IOSS); no further taxes or duties on delivery.', addr: 'Delivery address',
    legal: 'Our terms apply: {s}/agb.html?lang=en · Withdrawal notice and model form: {s}/widerruf.html?lang=en (bracelets made to your own or a changed design are excluded from withdrawal; our voluntary 7-day return applies to them).',
    seller: 'Seller', q: 'Questions? Just reply to this email.',
    subjShip: 'Your bracelet is on its way – {no}', ship1: 'good news: your order {no} is on its way.', track: 'Tracking number', trackBtn: 'Track parcel',
    ship2: 'Please check your bracelet when it arrives. If anything is wrong, just reply to this email.',
  },
  zh: {
    shipInfo: '3–5 个工作日串制，发货后提供物流单号，下单后最晚 30 天内送达。进口税费由我们承担。物流方面有疑问，请联系 hello@omgemshop.com。',
    vatX: '价格为最终价格：关税和进口税由我们承担，收货时无需再付任何费用。',
    custom: '自定义手串', item: '手串「{n}」', beads: '{n} 颗珠子', ship: '运费', shipFree: '包邮', gift: '礼盒', disc: '多条优惠', coinsUsed: '晶币抵扣',
    submit: '点击「支付」即确认付费下单。适用我们的[服务条款]({s}/agb.html?lang=zh)和[撤销须知]({s}/widerruf.html?lang=zh)；按你自己的或改动过的设计制作的手串不适用撤销权。所有价格均已含税，进口税费由我们承担。[隐私政策]({s}/datenschutz.html?lang=zh)',
    subjPaid: '你在 OMGem! 的订单 {no}', hi: '{n}，你好：', paid1: '谢谢你的订单！我们已经收到付款。这封邮件就是订单确认，买卖合同已经成立。',
    paid2: '我们现在开始手工串制你的手串，需要 3–5 个工作日，下单后最晚 30 天内送达。发货后你会收到一封带物流单号的邮件。',
    order: '订单', qty: '数量', sub: '商品小计', total: '合计', vat: '所有价格均已含增值税（通过 IOSS 缴纳），收货时无需再付税费或关税。', addr: '收货地址',
    legal: '适用我们的服务条款：{s}/agb.html?lang=zh · 撤销须知和撤销表格：{s}/widerruf.html?lang=zh（按你自己的或改动过的设计制作的手串不适用撤销权，适用我们的 7 天自愿退货）。',
    seller: '卖家', q: '有问题？直接回复这封邮件即可。',
    subjShip: '你的手串已发货 – {no}', ship1: '好消息：你的订单 {no} 已经发货。', track: '物流单号', trackBtn: '查询物流',
    ship2: '收到后请检查一下手串。如有问题，直接回复这封邮件即可。',
  },
  ja: {
    shipInfo: "3～5営業日でお作りし、追跡番号付きで発送します。ご注文から遅くとも30日以内にお届けします。輸入時の関税と税金は当店が負担します。配送についてのご質問は hello@omgemshop.com までメールでどうぞ。",
    vatX: "表示価格が最終価格です。輸入時の関税と税金は当店が負担するため、お届け時に追加でお支払いいただくことはありません。",
    custom: "オリジナルデザイン",
    item: "ブレスレット「{n}」",
    beads: "{n}粒",
    ship: "送料",
    shipFree: "送料無料",
    gift: "ギフトボックス",
    disc: "複数購入割引",
    coinsUsed: "クリスタルコイン",
    submit: "お支払いボタンを押すと、支払い義務を伴う注文が確定します。当店の[利用規約]({s}/agb.html?lang=en)と[契約の撤回について]({s}/widerruf.html?lang=en)（いずれも英語）が適用されます。ご自分でデザインしたもの、またはデザインを変更したブレスレットには撤回権が適用されません。課税対象の場合、価格には付加価値税（VAT）が含まれます。輸入時の費用は当店が負担します。[プライバシー]({s}/datenschutz.html?lang=en)",
    subjPaid: "OMGem! ご注文 {no} の確認",
    hi: "{n} 様",
    paid1: "ご注文ありがとうございます。お支払いを確認しました。このメールは注文確認書であり、これをもって売買契約が成立しました。",
    paid2: "これからブレスレットを手作業でお作りします。製作には3～5営業日かかり、ご注文から遅くとも30日以内にお届けします。発送後、追跡番号をメールでお知らせします。",
    order: "ご注文",
    qty: "数量",
    sub: "小計",
    total: "合計",
    vat: "価格はすべて付加価値税（VAT）込みです（IOSSを通じて納付）。お届け時に税金や関税を追加でお支払いいただくことはありません。",
    addr: "お届け先",
    legal: "当店の利用規約が適用されます：{s}/agb.html?lang=en · 契約の撤回についての説明と撤回書式：{s}/widerruf.html?lang=en（ご自分でデザインしたもの、またはデザインを変更したブレスレットは撤回権の対象外ですが、当店独自の7日間の返品制度をご利用いただけます）。",
    seller: "販売者",
    q: "ご質問がありましたら、このメールにそのままご返信ください。",
    subjShip: "ブレスレットを発送しました – {no}",
    ship1: "ご注文 {no} を発送しました。",
    track: "追跡番号",
    trackBtn: "配送状況を確認",
    ship2: "お受け取りになりましたら、ブレスレットをご確認ください。問題がありましたら、このメールにそのままご返信ください。",
  },
  ko: {
    shipInfo: "영업일 기준 3~5일 안에 엮어 운송장 번호와 함께 발송해 드려요. 늦어도 주문 후 30일 이내에 도착해요. 수입 관세와 세금은 저희가 부담해요. 배송 문의는 hello@omgemshop.com으로 이메일을 보내 주세요.",
    vatX: "표시된 가격이 최종 가격이에요. 수입 관세와 세금은 저희가 부담하므로 배송받을 때 추가로 낼 금액이 없어요.",
    custom: "나만의 디자인",
    item: "팔찌 ‘{n}’",
    beads: "{n}알",
    ship: "배송비",
    shipFree: "무료 배송",
    gift: "선물 상자",
    disc: "여러 개 구매 할인",
    coinsUsed: "크리스털 코인",
    submit: "결제 버튼을 누르면 결제 의무가 있는 주문이 확정돼요. 저희 [이용약관]({s}/agb.html?lang=en)과 [청약철회 안내]({s}/widerruf.html?lang=en)(영문)가 적용돼요. 직접 디자인하거나 디자인을 변경한 팔찌에는 청약철회권이 적용되지 않아요. 과세 대상인 경우 가격에 부가가치세(VAT)가 포함되어 있으며, 수입 비용은 저희가 부담해요. [개인정보]({s}/datenschutz.html?lang=en)",
    subjPaid: "OMGem! 주문 확인 {no}",
    hi: "{n}님, 안녕하세요.",
    paid1: "주문해 주셔서 감사합니다! 결제가 확인되었어요. 이 이메일은 주문 확인서이며, 이로써 구매 계약이 성립되었어요.",
    paid2: "이제 팔찌를 손으로 엮기 시작해요. 영업일 기준 3~5일이 걸리며, 늦어도 주문 후 30일 이내에 도착해요. 발송하면 운송장 번호를 이메일로 보내 드려요.",
    order: "주문",
    qty: "수량",
    sub: "소계",
    total: "합계",
    vat: "모든 가격에는 부가가치세(VAT)가 포함되어 있어요(IOSS를 통해 납부). 배송받을 때 추가로 낼 세금이나 관세는 없어요.",
    addr: "배송지",
    legal: "저희 이용약관이 적용돼요: {s}/agb.html?lang=en · 청약철회 안내 및 철회 양식: {s}/widerruf.html?lang=en (직접 디자인하거나 디자인을 변경한 팔찌는 청약철회 대상이 아니지만, 저희가 자체적으로 제공하는 7일 이내 반품은 이용할 수 있어요).",
    seller: "판매자",
    q: "궁금한 점이 있으면 이 이메일에 바로 답장해 주세요.",
    subjShip: "팔찌가 발송되었어요 – {no}",
    ship1: "좋은 소식이에요. 주문 {no}이(가) 발송되었어요.",
    track: "운송장 번호",
    trackBtn: "배송 조회",
    ship2: "팔찌를 받으면 상태를 확인해 주세요. 문제가 있으면 이 이메일에 바로 답장해 주세요.",
  },
};
const tr = (lang: string, k: string, v: Record<string, string> = {}) =>
  (T[lang]?.[k] ?? T.en[k]).replace(/\{(\w+)\}/g, (_, x) => x === 's' ? SITE : (v[x] ?? ''));
const mailLang = (l: string) => (['de', 'zh', 'ja', 'ko'].includes(l) ? l : 'en');

// ---------------------------------------------------------------- checkout
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
type Item = { n: string | null; s: string[]; q: number; g?: boolean; ref: string | null; unit: number; qd?: number; unitD?: number; bead?: number; beadPaid?: number };
async function checkout(req: Request) {
  if (!STRIPE) return json(req, { error: 'payments not configured' }, 503);
  const body = await req.json().catch(() => null);
  const lang = LANGS.includes(body?.lang) ? body.lang : 'en';
  const raw = Array.isArray(body?.items) ? body.items : [];
  if (!raw.length || raw.length > 20) return json(req, { error: 'bad cart' }, 400);
  const P = await prices();
  const items: Item[] = [];
  for (const it of raw) {
    const s = Array.isArray(it?.s) ? it.s.map(String) : [];
    const q = Math.floor(Number(it?.q));
    if (s.length < 8 || s.length > 120 || !(q >= 1 && q <= 10)) return json(req, { error: 'bad item' }, 400);
    let sum = 0;
    for (const id of s) { const b = P.beads.get(id); if (!b) return json(req, { error: 'unknown bead ' + id }, 400); sum += b.pe; }
    const g = it.g === true;
    items.push({ n: typeof it.n === 'string' ? it.n.slice(0, 40) : null, s, q, g, ref: UUID.test(String(it.ref)) ? it.ref : null, unit: Math.round((sum + P.craft + (g ? P.gift : 0)) * 100), bead: Math.round(sum * 100) });
  }
  // multi-bracelet discount: the dearest bracelet at full price, every other one P.disc off (same as cartTot in index.html)
  const top = items.reduce((b, it, i) => it.unit > items[b].unit ? i : b, 0);
  items.forEach((it, i) => { it.qd = it.q - (i === top ? 1 : 0); it.unitD = Math.round(it.unit * (1 - P.disc)); it.beadPaid = it.bead! * (it.q - it.qd) + Math.round(it.bead! * (1 - P.disc)) * it.qd; });
  const subtotal = items.reduce((a, it) => a + it.unit * (it.q - it.qd!) + it.unitD! * it.qd!, 0);
  const shipping = subtotal >= P.free * 100 ? 0 : Math.round(P.fee * 100);
  const user = await userOf(req);
  if (user === 'expired') return json(req, { error: 'sign in' }, 401); // the page shows the sum again without coins
  // crystal coins (1 coin = 1 cent): signed-in shoppers may pay part of the goods with them; at least 0.50 € stays to pay
  const want = user ? Math.max(0, Math.min(Math.floor(Number(body?.coins) || 0), subtotal - 50)) : 0;
  if (want) await freeCoins(user!.id);
  const [order] = await db('orders', {
    method: 'POST', headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ user_id: user?.id ?? null, lang, items, subtotal, shipping, coins: 0, total: subtotal + shipping }),
  });
  try {
  // booked in one locked step in the database (spend_coins), so two checkouts at once can't use the same coins
  const coins = want ? Number(await db('rpc/spend_coins', { method: 'POST', body: JSON.stringify({ p_user: user!.id, p_order: order.id, p_amount: want }) })) || 0 : 0;
  if (coins < want) { await cancel(order.id); return json(req, { error: 'coins' }, 409); } // never charge more than the page showed
  const coupon = coins ? await stripe('coupons', { amount_off: coins, currency: 'eur', duration: 'once', max_redemptions: 1, name: tr(lang, 'coinsUsed') }) : null;
  const nm = (b: Bead) => lang === 'zh' ? b.zh : lang === 'de' ? b.de : b.en;
  const session = await stripe('checkout/sessions', {
    mode: 'payment',
    expires_at: coins ? Math.floor(Date.now() / 1000) + 3600 : undefined, // coins stay reserved for an hour at most, not a day
    client_reference_id: order.id,
    customer_email: user?.email || undefined,
    locale: lang === 'uk' ? 'auto' : lang, // Stripe has no Ukrainian page
    submit_type: 'pay',
    discounts: coupon ? [{ coupon: coupon.id }] : undefined,
    line_items: items.flatMap(it => ([[it.q - it.qd!, it.unit, ''], [it.qd!, it.unitD!, ` (${tr(lang, 'disc')} −${Math.round(P.disc * 100)} %)`]] as [number, number, string][]).filter(x => x[0]).map(([quantity, unit, tag]) => ({
      quantity,
      price_data: {
        currency: 'eur', unit_amount: unit,
        product_data: {
          name: tr(lang, 'item', { n: it.n || tr(lang, 'custom') }) + ' · ' + tr(lang, 'beads', { n: String(it.s.length) }) + (it.g ? ' + ' + tr(lang, 'gift') : '') + tag,
          description: [...new Set(it.s)].map(id => nm(P.beads.get(id)!)).join(', ').slice(0, 450),
        },
      },
    }))),
    shipping_address_collection: { allowed_countries: SHIP_TO },
    shipping_options: [{ shipping_rate_data: {
      type: 'fixed_amount', display_name: shipping ? tr(lang, 'ship') : tr(lang, 'shipFree'),
      fixed_amount: { amount: shipping, currency: 'eur' },
    } }],
    phone_number_collection: { enabled: true },
    custom_text: { shipping_address: { message: tr(lang, 'shipInfo') }, submit: { message: tr(lang, 'submit') } },
    success_url: `${SITE}/?paid=${order.no}#me`,
    cancel_url: `${SITE}/#cart`,
    metadata: { order_id: order.id, order_no: order.no },
    payment_intent_data: { description: `OMGem! ${order.no}`, metadata: { order_id: order.id, order_no: order.no } },
  });
  await db(`orders?id=eq.${order.id}`, { method: 'PATCH', body: JSON.stringify({ stripe_session: session.id }) });
  return json(req, { url: session.url, no: order.no });
  } catch (e) {
    // no payment page: cancel the order so reserved coins come back (orders_coins trigger)
    await cancel(order.id).catch(() => {});
    throw e;
  }
}
const cancel = (id: string) => db(`orders?id=eq.${id}&status=eq.pending`, { method: 'PATCH', body: JSON.stringify({ status: 'cancelled' }) });
/* Someone went to the payment page with coins and came back: close that page, so its coins are free for this checkout.
   A page that can't be closed any more was just paid; its coins stay used. */
async function freeCoins(user: string) {
  for (const o of (await db(`orders?user_id=eq.${user}&status=eq.pending&coins=gt.0&select=id,stripe_session,created_at&limit=20`)) || []) {
    if (!o.stripe_session) { // being set up by another tab right now, or its setup broke off
      if (Date.now() - new Date(o.created_at).getTime() > 5 * 60e3) await cancel(o.id);
      continue;
    }
    try { await stripe(`checkout/sessions/${o.stripe_session}/expire`, {}); await cancel(o.id); } catch (e) { console.error('close old payment page', e); }
  }
}

// ---------------------------------------------------------------- webhook
async function verify(req: Request, payload: string) {
  const sig = req.headers.get('stripe-signature') || '';
  const t = /t=(\d+)/.exec(sig)?.[1];
  const v1 = [...sig.matchAll(/v1=([0-9a-f]+)/g)].map(m => m[1]);
  if (!t || !v1.length || !WHSEC) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(WHSEC), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${t}.${payload}`)));
  const hex = [...mac].map(b => b.toString(16).padStart(2, '0')).join('');
  return v1.some(s => s.length === hex.length && [...s].reduce((a, c, i) => a | (c.charCodeAt(0) ^ hex.charCodeAt(i)), 0) === 0);
}

async function markPaid(s: any) {
  const id = s.metadata?.order_id || s.client_reference_id;
  if (!id) return;
  const sh = s.collected_information?.shipping_details || s.shipping_details || {};
  const cd = s.customer_details || {};
  const rows = await db(`orders?id=eq.${id}&status=eq.pending`, {
    method: 'PATCH', headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      status: 'paid', paid_at: new Date().toISOString(), stripe_session: s.id, stripe_payment: s.payment_intent,
      email: cd.email || null, name: sh.name || cd.name || null, phone: cd.phone || null, address: sh.address || cd.address || null,
    }),
  });
  return await mailsDue(id);
}

/* The confirmation and the shop's new-order email, each exactly once per order. True: something is still unsent and worth another try;
   the webhook then answers with an error and Stripe calls again later (for up to three days). */
async function mailsDue(id: string) {
  let again = false;
  for (const [col, mail] of [['mailed_at', mailPaid], ['owner_mailed_at', mailOwner]] as [string, (o: any) => Promise<unknown>][]) {
    const at = new Date().toISOString(); // claimed first, so two calls at once don't mail twice
    const [o] = (await db(`orders?id=eq.${id}&status=in.(paid,shipped,delivered)&${col}=is.null`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ [col]: at }) })) || [];
    if (!o) continue;
    try { await mail(o); } catch (e) {
      console.error(col, e); if (!(e as any)?.final) again = true;
      await db(`orders?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ [col]: null }) });
    }
  }
  return again;
}

async function webhook(req: Request) {
  const payload = await req.text();
  if (!(await verify(req, payload))) return new Response('bad signature', { status: 400 });
  const ev = JSON.parse(payload), o = ev.data?.object || {};
  switch (ev.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
      if ((ev.type.endsWith('succeeded') || o.payment_status === 'paid') && await markPaid(o) && Date.now() / 1000 - (ev.created || 0) < 3 * 86400)
        return new Response('mail not sent yet', { status: 500 });
      break;
    case 'checkout.session.async_payment_failed':
    case 'checkout.session.expired': {
      const id = o.metadata?.order_id || o.client_reference_id;
      if (id) await db(`orders?id=eq.${id}&status=eq.pending`, { method: 'PATCH', body: JSON.stringify({ status: 'cancelled' }) });
      break;
    }
    case 'charge.refunded':
      // the order id travels in the charge's metadata: found even if this event overtakes the payment
      if (o.payment_intent && o.refunded)
        await db(UUID.test(o.metadata?.order_id) ? `orders?id=eq.${o.metadata.order_id}` : `orders?stripe_payment=eq.${o.payment_intent}`, { method: 'PATCH', body: JSON.stringify({ status: 'refunded', refunded_at: new Date().toISOString() }) });
      else if (o.payment_intent)
        await db(`orders?stripe_payment=eq.${o.payment_intent}&or=(note.is.null,note.not.like.payment%20dispute*)`, { method: 'PATCH', body: JSON.stringify({ note: `partial refund ${(o.amount_refunded / 100).toFixed(2)} EUR` }) });
      break;
    case 'charge.dispute.created': // the customer's bank asks for the money back: do not ship, answer in Stripe
      if (o.payment_intent) {
        const [d] = (await db(`orders?stripe_payment=eq.${o.payment_intent}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ note: `payment dispute ${(o.amount / 100).toFixed(2)} EUR` }) })) || [];
        if (d) for (const a of await owners()) await send(a, `付款争议 ${d.no} · 先别发货`, shell(`<p><b>订单 ${esc(d.no)} 的付款被顾客的银行提出争议（${eur(o.amount || 0, 'zh')}）。</b></p><p>还没发货的话请先不要发。请在 Stripe 后台的「争议」里按时提交材料，否则款项会被退回给顾客。</p>`)).catch(e => console.error('dispute mail', e));
      }
      break;
  }
  return new Response('ok');
}

// ---------------------------------------------------------------- admin: ship
async function ship(req: Request) {
  const user = await userOf(req);
  if (!user || user === 'expired') return json(req, { error: 'sign in' }, 401);
  const [p] = await db(`profiles?id=eq.${user.id}&select=role`);
  if (p?.role !== 'admin') return json(req, { error: 'not allowed' }, 403);
  const b = (await req.json().catch(() => null)) || {};
  const tracking = String(b.tracking || '').trim().slice(0, 60), carrier = String(b.carrier || '').trim().slice(0, 40);
  if (!/^[0-9a-f-]{36}$/.test(String(b.id)) || !tracking) return json(req, { error: 'bad input' }, 400);
  const rows = await db(`orders?id=eq.${b.id}&status=in.(paid,shipped)`, {
    method: 'PATCH', headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ status: 'shipped', tracking, carrier: carrier || null, shipped_at: new Date().toISOString() }),
  });
  if (!rows?.[0]) return json(req, { error: 'order not found or not paid' }, 404);
  let mailed = false;
  if (b.notify !== false) try { await mailShip(rows[0]); mailed = true; } catch (e) { console.error('ship mail', e); } // the parcel is on its way either way
  return json(req, { ok: true, mailed });
}

// ---------------------------------------------------------------- admin: send yourself a sample of the new-order email
async function notifyTest(req: Request) {
  const user = await userOf(req);
  if (!user || user === 'expired') return json(req, { error: 'sign in' }, 401);
  const [p] = await db(`profiles?id=eq.${user.id}&select=role`);
  if (p?.role !== 'admin') return json(req, { error: 'not allowed' }, 403);
  const n = await mailOwner({ no: 'TEST', total: 4390, items: [{ n: null, s: ['lv8', 'lv8', 'lv8', 'wq10', 'lv8', 'lv8'], q: 1 }], address: { country: 'DE' }, paid_at: new Date().toISOString() }, true);
  return json(req, { ok: true, sent: n });
}

// ---------------------------------------------------------------- emails
async function send(to: string, subject: string, html: string) {
  if (!RESEND) throw new Error('RESEND_API_KEY missing');
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: 'Bearer ' + RESEND, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM, to: [to], reply_to: REPLY, subject, html }),
  });
  // 422: the address itself is refused, another try would not help
  if (!r.ok) throw Object.assign(new Error('resend ' + r.status + ' ' + (await r.text())), { final: r.status === 422 });
}
const shell = (inner: string) => `<!doctype html><html><body style="margin:0;background:#f6efe6;padding:24px 12px;font:15px/1.6 -apple-system,Segoe UI,Arial,sans-serif;color:#2a1a3f">
<div style="max-width:560px;margin:0 auto;background:#fff;border-radius:16px;padding:28px">
<div style="font:800 26px/1 Arial,sans-serif;color:#24113f;margin-bottom:18px">OMGem!</div>${inner}</div></body></html>`;
const addrHtml = (o: any) => {
  const a = o.address || {};
  return [o.name, a.line1, a.line2, [a.postal_code, a.city].filter(Boolean).join(' '), a.state, a.country].filter(Boolean).map(esc).join('<br>');
};
const SELLER = 'Pinghu Danghu Liuliufu Jewelry Store (Inhaber Xu Yuanye) · Jiefangxi Road 74-1, Danghu Subdistrict · 314200 Pinghu, Zhejiang · VR China · hello@omgemshop.com';

async function mailPaid(o: any) {
  if (!o.email) return;
  const L = mailLang(o.lang), P = await prices().catch(() => null);
  const nm = (id: string) => { const b = P?.beads.get(id); return b ? (L === 'zh' ? b.zh : L === 'de' ? b.de : b.en) : id; };
  const rows = (o.items as Item[]).map(it => `<tr><td style="padding:8px 0;border-bottom:1px solid #eee">
    <b>${esc(tr(L, 'item', { n: it.n || tr(L, 'custom') }))}</b>${it.g ? ' + 🎁 ' + esc(tr(L, 'gift')) : ''}<br><span style="color:#6b5a80;font-size:13px">${esc(tr(L, 'beads', { n: String(it.s.length) }))}: ${esc(it.s.map(nm).join(' · '))}</span></td>
    <td style="padding:8px 0 8px 12px;border-bottom:1px solid #eee;white-space:nowrap;text-align:right">${[it.q - (it.qd ?? 0) ? `${it.q - (it.qd ?? 0)} × ${eur(it.unit, L)}` : '', it.qd ? `${it.qd} × ${eur(it.unitD!, L)} (${esc(tr(L, 'disc'))})` : ''].filter(Boolean).join('<br>')}</td></tr>`).join('');
  const html = shell(`<p>${esc(tr(L, 'hi', { n: o.name || '' }))}</p><p>${esc(tr(L, 'paid1'))}</p><p>${esc(tr(L, 'paid2'))}</p>
    <h3 style="margin:22px 0 6px;color:#24113f">${esc(tr(L, 'order'))} ${esc(o.no)}</h3>
    <table style="width:100%;border-collapse:collapse">${rows}
    <tr><td style="padding:6px 0">${esc(tr(L, 'sub'))}</td><td style="text-align:right">${eur(o.subtotal, L)}</td></tr>
    <tr><td style="padding:2px 0">${esc(tr(L, 'ship'))}</td><td style="text-align:right">${eur(o.shipping, L)}</td></tr>${o.coins ? `
    <tr><td style="padding:2px 0">${esc(tr(L, 'coinsUsed'))}</td><td style="text-align:right">−${eur(o.coins, L)}</td></tr>` : ''}
    <tr><td style="padding:6px 0"><b>${esc(tr(L, 'total'))}</b></td><td style="text-align:right"><b>${eur(o.total, L)}</b></td></tr></table>
    <p style="color:#6b5a80;font-size:13px">${esc(tr(L, EU.includes(o.address?.country) ? 'vat' : 'vatX'))}</p>
    <h3 style="margin:22px 0 6px;color:#24113f">${esc(tr(L, 'addr'))}</h3><p>${addrHtml(o)}</p>
    <p>${esc(tr(L, 'q'))}</p>
    <hr style="border:0;border-top:1px solid #eee;margin:22px 0">
    <p style="color:#6b5a80;font-size:12px">${esc(tr(L, 'legal'))}</p>
    <p style="color:#6b5a80;font-size:12px">${esc(tr(L, 'seller'))}: ${esc(SELLER)}</p>
    <div style="color:#6b5a80;font-size:12px;border:1px solid #eee;border-radius:10px;padding:10px 12px">${WIDERRUF}</div>`);
  await send(o.email, tr(L, 'subjPaid', { no: o.no }), html);
}

/* A new order: tell the shop. Goes to SHOP_NOTIFY (comma separated) if that secret is set, else to every admin's sign-in address.
   No name, street or phone in here: those stay in the admin page. */
async function owners() {
  const set = (Deno.env.get('SHOP_NOTIFY') || '').split(',').map(x => x.trim()).filter(x => x.includes('@'));
  if (set.length) return set;
  const out: string[] = [];
  for (const a of (await db('profiles?role=eq.admin&select=id')) || []) {
    const r = await fetch(`${SB}/auth/v1/admin/users/${a.id}`, { headers: dbHeaders() });
    if (r.ok) { const u = await r.json(); if (u?.email) out.push(u.email); } else console.error('admin address', r.status);
  }
  return out.length ? [...new Set(out)] : [REPLY];
}
async function mailOwner(o: any, test = false) {
  const P = await prices().catch(() => null), items = o.items as Item[], n = items.reduce((a, it) => a + it.q, 0);
  const nm = (id: string) => P?.beads.get(id)?.zh || id;
  const runs = (s: string[]) => { const r: [string, number][] = []; for (const id of s) { const l = r[r.length - 1]; if (l && l[0] === id) l[1]++; else r.push([id, 1]); } return r.map(([id, k]) => nm(id) + (k > 1 ? ' ×' + k : '')).join(' · '); };
  let land = o.address?.country || '?'; try { land = new Intl.DisplayNames(['zh'], { type: 'region' }).of(land) || land; } catch { /* keep the code */ }
  const due = new Date(new Date(o.paid_at || Date.now()).getTime() + 30 * 864e5).toISOString().slice(0, 10);
  const html = shell(`${test ? '<p><b>这是一封测试邮件，不是真订单。</b></p>' : ''}<p style="font-size:18px"><b>有新订单，已付款 ${eur(o.total, 'zh')}</b></p>
    <p>订单号：${esc(o.no)}<br>寄往：${esc(land)}<br>最晚送达：${due}</p>
    ${items.map((it, i) => `<p style="border-top:1px solid #eee;padding-top:10px"><b>第 ${i + 1} 条：${esc(it.n || '自定义')}</b> × ${it.q}${it.g ? '，要礼盒 🎁' : ''}（${it.s.length} 颗）<br><span style="color:#6b5a80;font-size:13px">${esc(runs(it.s))}</span></p>`).join('')}
    <p><a href="${SITE}/admin.html" style="display:inline-block;background:#123c31;color:#fff;text-decoration:none;border-radius:10px;padding:11px 18px">打开后台看地址并发货</a></p>`);
  const to = await owners(); let ok = 0, err: unknown = null;
  for (const a of to) try { await send(a, `${test ? '【测试】' : ''}新订单 ${o.no} · ${eur(o.total, 'zh')} · ${n} 条 · ${land}`, html); ok++; } catch (e) { err = e; console.error('owner mail', e); }
  if (!ok && err) throw err;
  return ok;
}

async function mailShip(o: any) {
  if (!o.email) return;
  const L = mailLang(o.lang), url = `https://t.17track.net/${L === 'zh' ? 'zh-cn' : L}#nums=${encodeURIComponent(o.tracking)}`;
  const html = shell(`<p>${esc(tr(L, 'hi', { n: o.name || '' }))}</p><p>${esc(tr(L, 'ship1', { no: o.no }))}</p>
    <p>${esc(tr(L, 'track'))}: <b>${esc(o.tracking)}</b>${o.carrier ? ' (' + esc(o.carrier) + ')' : ''}</p>
    <p><a href="${esc(url)}" style="display:inline-block;background:#24113f;color:#fff;text-decoration:none;border-radius:10px;padding:10px 18px;font-weight:600">${esc(tr(L, 'trackBtn'))}</a></p>
    <p>${esc(tr(L, 'ship2'))}</p><p style="color:#6b5a80;font-size:12px">${esc(SELLER)}</p>`);
  await send(o.email, tr(L, 'subjShip', { no: o.no }), html);
}

// The legally binding withdrawal notice (German), sent with every confirmation as a durable copy.
const WIDERRUF = `<b>Widerrufsbelehrung</b><br>
<b>Widerrufsrecht.</b> Du hast das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen. Die Widerrufsfrist beträgt vierzehn Tage ab dem Tag, an dem du oder ein von dir benannter Dritter, der nicht der Beförderer ist, die Waren in Besitz genommen hast bzw. hat. Um dein Widerrufsrecht auszuüben, musst du uns (Linjun Sun, OMGem!, Köllnische Str. 63, 12439 Berlin, Deutschland, E-Mail: hello@omgemshop.com) mittels einer eindeutigen Erklärung (z. B. ein mit der Post versandter Brief oder eine E-Mail) über deinen Entschluss, diesen Vertrag zu widerrufen, informieren. Du kannst dafür das Muster-Widerrufsformular unter ${SITE}/widerruf.html verwenden, das jedoch nicht vorgeschrieben ist. Zur Wahrung der Widerrufsfrist reicht es aus, dass du die Mitteilung über die Ausübung des Widerrufsrechts vor Ablauf der Widerrufsfrist absendest.<br>
<b>Folgen des Widerrufs.</b> Wenn du diesen Vertrag widerrufst, haben wir dir alle Zahlungen, die wir von dir erhalten haben, einschließlich der Lieferkosten (mit Ausnahme der zusätzlichen Kosten, die sich daraus ergeben, dass du eine andere Art der Lieferung als die von uns angebotene, günstigste Standardlieferung gewählt hast), unverzüglich und spätestens binnen vierzehn Tagen ab dem Tag zurückzuzahlen, an dem die Mitteilung über deinen Widerruf dieses Vertrags bei uns eingegangen ist. Für diese Rückzahlung verwenden wir dasselbe Zahlungsmittel, das du bei der ursprünglichen Transaktion eingesetzt hast, es sei denn, mit dir wurde ausdrücklich etwas anderes vereinbart; in keinem Fall werden dir wegen dieser Rückzahlung Entgelte berechnet. Wir können die Rückzahlung verweigern, bis wir die Waren wieder zurückerhalten haben oder bis du den Nachweis erbracht hast, dass du die Waren zurückgesandt hast, je nachdem, welches der frühere Zeitpunkt ist. Du hast die Waren unverzüglich und in jedem Fall spätestens binnen vierzehn Tagen ab dem Tag, an dem du uns über den Widerruf dieses Vertrags unterrichtest, an uns zurückzusenden oder zu übergeben. Die Frist ist gewahrt, wenn du die Waren vor Ablauf der Frist von vierzehn Tagen absendest. Wir tragen die Kosten der Rücksendung der Waren. Du musst für einen etwaigen Wertverlust der Waren nur aufkommen, wenn dieser Wertverlust auf einen zur Prüfung der Beschaffenheit, Eigenschaften und Funktionsweise der Waren nicht notwendigen Umgang mit ihnen zurückzuführen ist.<br>
<b>Ausschluss.</b> Das Widerrufsrecht besteht nicht bei Verträgen zur Lieferung von Waren, die nicht vorgefertigt sind und für deren Herstellung eine individuelle Auswahl oder Bestimmung durch den Verbraucher maßgeblich ist (§ 312g Abs. 2 Nr. 1 BGB), also bei Armbändern nach deinem eigenen oder einem von dir veränderten Entwurf.`;

/* New feedback: tell the shop. Anyone may call this route: it takes no input and only mails messages that are really in the table and were not mailed yet.
   At most 20 of these emails in 24 hours, because the same Resend quota carries sign-in links and order confirmations; what waits comes along with the next one.
   The sender's address stays in the admin page. */
const FB_KIND: Record<string, string> = { problem: '遇到问题', idea: '建议', praise: '表扬', other: '其他', contact: '留言' };
async function feedback(req: Request) {
  const past = (await db(`messages?mailed_at=gt.${encodeURIComponent(new Date(Date.now() - 864e5).toISOString())}&select=mailed_at&limit=1000`)) || [];
  if (new Set(past.map((x: any) => x.mailed_at)).size >= 20) return json(req, { ok: true });
  const at = new Date().toISOString(); // claiming the rows first keeps two calls at once from mailing the same message
  const rows = (await db('messages?mailed_at=is.null&done=is.false', { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ mailed_at: at }) })) || [];
  if (!rows.length) return json(req, { ok: true });
  rows.sort((a: any, b: any) => a.id - b.id);
  const html = shell(`<p style="font-size:18px"><b>收到 ${rows.length} 条新反馈</b></p>
    ${rows.slice(0, 30).map((m: any) => `<div style="border-top:1px solid #eee;padding:10px 0"><b>${esc(FB_KIND[m.kind] || '留言')}</b><br><span style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(m.body)}</span><br><span style="color:#6b5a80;font-size:12px">${esc(m.lang)}${m.info ? ' · ' + esc(m.info) : ''} · ${m.email ? '留了邮箱，请到后台回复' : '没留邮箱'}</span></div>`).join('')}
    <p><a href="${SITE}/admin.html" style="display:inline-block;background:#123c31;color:#fff;text-decoration:none;border-radius:10px;padding:11px 18px">打开后台查看</a></p>`);
  let ok = 0;
  try { for (const a of await owners()) try { await send(a, rows.length > 1 ? `收到 ${rows.length} 条新反馈` : `新反馈：${FB_KIND[rows[0].kind] || '留言'}`, html); ok++; } catch (e) { console.error('feedback mail', e); } } catch (e) { console.error('feedback mail', e); }
  if (!ok) await db(`messages?mailed_at=eq.${encodeURIComponent(at)}`, { method: 'PATCH', body: JSON.stringify({ mailed_at: null }) }); // try again with the next one
  return json(req, { ok: true });
}

// ---------------------------------------------------------------- router
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  if (req.method !== 'POST') return new Response('not found', { status: 404 });
  const path = new URL(req.url).pathname;
  try {
    if (path.endsWith('/webhook')) return await webhook(req);
    if (path.endsWith('/checkout')) return await checkout(req);
    if (path.endsWith('/ship')) return await ship(req);
    if (path.endsWith('/feedback')) return await feedback(req);
    if (path.endsWith('/notify-test')) return await notifyTest(req);
    return new Response('not found', { status: 404 });
  } catch (e) {
    console.error(e);
    return path.endsWith('/webhook') ? new Response('error', { status: 500 }) : json(req, { error: 'server error' }, 500);
  }
});
