"""Builds the search-friendly pages (crystals, design, community) and sitemap.xml.

  python tools/pages/build_pages.py

Texts: guide-source.html (stone texts) and stones.py. Names, photos and prices: the MATS / PRICE tables in index.html,
so run this again after changing a price, a bead or a text, and commit the result.
"""
import html, json, math, pathlib, re
from stones import S, CARE

ROOT = pathlib.Path(__file__).resolve().parents[2]
SITE = 'https://omgemshop.com'
LANGS = ('en', 'de', 'zh')
IX = {'en': 0, 'de': 1, 'zh': 2}
HL = {'en': 'en', 'de': 'de', 'zh': 'zh-CN'}
esc = lambda s: html.escape(s, quote=True)

# ---------------------------------------------------------------- shop data
shop = (ROOT / 'index.html').read_text(encoding='utf-8')
P = {k: float(v) for k, v in re.findall(r'(\w+):([\d.]+)', re.search(r'const PRICE=\{(.*?)\}', shop)[1])}
SHIP = re.search(r'de:\{r:[\d.]+,free:([\d.]+),fee:([\d.]+),craft:[\d.]+,gift:([\d.]+)', shop)
FREE, FEE, GIFT = (float(x) for x in SHIP.groups())
PHOTOS = set(re.findall(r"'([^']+)'", re.search(r'const PHOTOS=new Set\(\[(.*?)\]\)', shop)[1]))
M = {}
for row in re.findall(r"^\[('.*')\]", shop[shop.index('const MATS='):shop.index('const PHOTOS=')], re.M):
    f = [x.replace("\\'", "'") for x in re.findall(r"'((?:[^'\\]|\\.)*)'", row)]
    if f[1] in ('配饰', '随型'): continue  # not on sale yet
    mid, sizes, prices = f[0], [int(x) for x in f[6].split('/')], [float(x) for x in f[7].split('/')]
    assert len(sizes) == 1, mid + ': several sizes, teach build_pages.py to list them'
    vid = mid if re.search(r'\d', mid) else mid + str(sizes[0])
    M[mid] = dict(id=vid, zh=f[3], en=f[4], de=f[5], mm=sizes[0],
                  price=max(P['min'], math.floor((prices[0] / P['fx'] * P['k'] + P['a']) * 20 + .5) / 20),
                  img=vid if vid in PHOTOS else f[12])
BYVID = {b['id']: b for b in M.values()}
DESIGNS = [(n, re.findall(r"'([^']+)'", p)) for n, p in re.findall(r"\{n:'([^']+)',t:'[^']*',p:\[(.*?)\]\}", shop)]
assert len(DESIGNS) == 3

def money(v, l):
    return f'{v:.2f}'.replace('.', ',') + '\u00a0€' if l == 'de' else f'€{v:.2f}'

def num(s, l):
    return s.replace('.', ',') if l == 'de' else s

# ---------------------------------------------------------------- stone texts
src = (ROOT / 'tools/pages/guide-source.html').read_text(encoding='utf-8')
TXT = {}
for l in LANGS:
    art = re.search(rf'<article data-l="{l}">(.*?)</article>', src, re.S)[1]
    suf = '' if l == 'de' else '-' + l
    short = dict(re.findall(r'<a href="#([^"]+)">([^<]+)</a>', art))
    TXT[l] = {'note': re.search(r'<p class="note">(.*?)</p>', art, re.S)[1], 'intro': re.search(r'</h1>\s*<p>(.*?)</p>', art, re.S)[1]}
    for hid, h, body in re.findall(r'<h2 id="([^"]+)">(.*?)</h2>(.*?)(?=<h2 id=|<a class="cta")', art, re.S):
        k = hid[:-len(suf)] if suf else hid
        ps = re.search(r'<p>(.*?)</p>\s*<p class="care"><b>.*?</b>\s*(.*?)</p>', body, re.S)
        TXT[l][k] = dict(short=html.unescape(short[hid]), long=html.unescape(h), text=ps[1] if ps else body.strip(), care=ps[2] if ps else '')

# ---------------------------------------------------------------- addresses
def url(kind, l, s=None):
    if kind == 'crystals':
        base = {'en': '/crystals/', 'de': '/de/kristalle/', 'zh': '/zh/crystals/'}[l]
        return base + ((s['de'] if l == 'de' else s['en']) + '/' if s else '')
    return {'design': {'en': '/design/', 'de': '/de/armband-selbst-gestalten/', 'zh': '/zh/design/'},
            'community': {'en': '/community/', 'de': '/de/community/', 'zh': '/zh/community/'}}[kind][l]

def shop_url(l, ids=None):
    if not ids: return f'/?lang={l}#diy'
    out, i = [], 0
    while i < len(ids):
        j = i
        while j < len(ids) and ids[j] == ids[i]: j += 1
        out.append(ids[i] + (f'*{j - i}' if j - i > 1 else '')); i = j
    return f'/?lang={l}#with=' + '.'.join(out)

# ---------------------------------------------------------------- pieces
UI = {
'en': dict(home='OMGem!', nav=('Design', 'Crystals', 'Community'), crystals='Crystal guide', care='Care', origin='Origin and meaning', facts='At a glance',
  fam='Material', hard='Mohs hardness', size='Bead size', from_='Price per bead', upto='from {a}', beads='Beads you can choose', with_='Design a bracelet with {n}',
  ex='Example: {n} beads, {p}. Open it in the designer, then swap, add or remove beads until it is yours.', open='Open this design', blank='Open the designer',
  how='How your bracelet is made', more='More crystals', allc='All crystals', natural='Every natural bead looks slightly different from the photo.',
  steps=['Choose beads on the virtual plate and set your wrist size; the plate tells you how many you need.', 'We string your bracelet by hand once you order. Stringing takes 3–5 working days, then we ship it and send you the tracking number. It arrives within 30 days of your order at the latest.',
         'We ship to the EU, the USA, mainland China, East and Southeast Asia: {fee}, free from {free}. We cover import duties and taxes.'],
  legal=('Shipping &amp; returns', 'Withdrawal', 'Terms', 'Privacy', 'Imprint')),
'de': dict(home='OMGem!', nav=('Gestalten', 'Kristalle', 'Community'), crystals='Kristall-Lexikon', care='Pflege', origin='Herkunft und Bedeutung', facts='Auf einen Blick',
  fam='Material', hard='Mohshärte', size='Perlengröße', from_='Preis pro Perle', upto='ab {a}', beads='Diese Perlen kannst du wählen', with_='Armband mit {n} selbst gestalten',
  ex='Beispiel: {n} Perlen, {p}. Öffne es im Designer und tausche, ergänze oder entferne Perlen, bis es deins ist.', open='Dieses Design öffnen', blank='Designer öffnen',
  how='So entsteht dein Armband', more='Weitere Kristalle', allc='Alle Kristalle', natural='Jede Naturperle sieht etwas anders aus als auf dem Foto.',
  steps=['Wähle Perlen auf dem virtuellen Teller und gib deinen Handgelenkumfang an; der Teller zeigt dir, wie viele du brauchst.', 'Nach deiner Bestellung fädeln wir dein Armband von Hand. Das dauert 3–5 Werktage, dann verschicken wir es und senden dir die Sendungsnummer. Es kommt spätestens 30 Tage nach deiner Bestellung an.',
         'Wir liefern in die EU, die USA, nach Festlandchina, Ost- und Südostasien: {fee}, ab {free} kostenlos. Alle Preise inkl. MwSt., Einfuhrabgaben übernehmen wir.'],
  legal=('Versand &amp; Rückgabe', 'Widerruf', 'AGB', 'Datenschutz', 'Impressum')),
'zh': dict(home='噢！我的水晶！', nav=('定制手串', '水晶百科', '灵感社区'), crystals='水晶百科', care='保养', origin='来历与寓意', facts='基本信息',
  fam='材质', hard='莫氏硬度', size='珠子尺寸', from_='单颗价格', upto='{a} 起', beads='可选的珠子', with_='定制一条{n}手串',
  ex='示例：{n} 颗，{p}。在定制台打开后，可以随意换珠、加珠、减珠，改成你自己的。', open='打开这个设计', blank='打开定制台',
  how='你的手串怎么做出来', more='更多水晶', allc='全部水晶', natural='天然珠子每颗都和照片略有不同。',
  steps=['在虚拟托盘上选珠子，填好手围，托盘会告诉你需要几颗。', '下单后由我们手工串制，需要 3–5 个工作日，发货后会把物流单号发给你，下单后最晚 30 天内送达。', '配送欧盟、美国、中国大陆、东亚和东南亚：运费 {fee}，满 {free} 包邮。进口税费由我们承担。'],
  legal=('配送与退换', '撤销须知', '服务条款', '隐私政策', '公司信息')),
}

def ring(ids, label):
    n, R = len(ids), 38
    r = R * math.sin(math.pi / n)
    out = []
    for i, v in enumerate(ids):
        a = 2 * math.pi * i / n - math.pi / 2
        x, y = 50 + R * math.cos(a), 50 + R * math.sin(a)
        out.append(f'<image href="/beads/{BYVID[v]["img"]}.webp" x="{x - r:.2f}" y="{y - r:.2f}" width="{2 * r:.2f}" height="{2 * r:.2f}" transform="rotate({math.degrees(a) + 90:.0f} {x:.2f} {y:.2f})"/>')
    return f'<svg class="ring" viewBox="0 0 100 100" role="img" aria-label="{esc(label)}">{"".join(out)}</svg>'

def steps(l):
    u = UI[l]
    return f'<h2>{u["how"]}</h2><ol class="steps">' + ''.join('<li>' + s.format(fee=money(FEE, l), free=money(FREE, l)) + '</li>' for s in u['steps']) + '</ol>'

def total(ids): return sum(BYVID[i]['price'] for i in ids)

PAGES = []
def page(kind, l, s, title, desc, body, crumbs, img):
    path, u = url(kind, l, s), UI[l]
    alts = [(x, url(kind, x, s)) for x in LANGS]
    ld = {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': i + 1, 'name': n, 'item': SITE + h} for i, (n, h) in enumerate(crumbs)]}
    names = dict(en='EN', de='DE', zh='中文')
    nav = ''.join(f'<a href="{url(k, l)}"{" aria-current=page" if k == kind and not s else ""}>{n}</a>' for k, n in zip(('design', 'crystals', 'community'), u['nav']))
    # a stone's page is shared with its own bead, every other page with the shop picture
    share = f'<meta property="og:image" content="{SITE}/beads/{img}.png">' if s and s is not CARE else f'<meta property="og:image" content="{SITE}/share.jpg">\n<meta property="og:image:type" content="image/jpeg">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta name="twitter:card" content="summary_large_image">'
    doc = f'''<!DOCTYPE html>
<html lang="{HL[l]}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="{SITE}{path}">
{chr(10).join(f'<link rel="alternate" hreflang="{HL[x]}" href="{SITE}{h}">' for x, h in alts)}
<link rel="alternate" hreflang="x-default" href="{SITE}{alts[0][1]}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="OMGem!">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{SITE}{path}">
{share}
<link rel="stylesheet" href="/fonts/fonts.css?v=2"><link rel="stylesheet" href="/fonts/cjk.css?v=1" media="print" onload="this.media='all'">
<link rel="stylesheet" href="/fonts/brand.css">
<link rel="stylesheet" href="/pages.css?v=1">
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
</head>
<body>
<header><div class="in"><a class="logo" href="/?lang={l}#home">{u["home"]}</a><nav>{nav}</nav>
<div class="lang">{''.join(f'<a href="{h}" hreflang="{HL[x]}" lang="{HL[x]}"{" aria-current=true" if x == l else ""}>{names[x]}</a>' for x, h in alts)}</div></div></header>
<main>
{'<p class="crumbs">' + ' › '.join(f'<a href="{h}">{esc(n)}</a>' for n, h in crumbs[:-1]) + ' › ' + esc(crumbs[-1][0]) + '</p>' if s else ''}
{body}
</main>
<footer><nav>{''.join(f'<a href="/{f}?lang={l}">{n}</a>' for f, n in zip(('versand', 'widerruf', 'agb', 'datenschutz', 'impressum'), u['legal']))}</nav><p>© OMGem!</p></footer>
<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{{"token": "bcbada0010b44473bce31b11dccd508f"}}'></script>
</body>
</html>
'''
    f = ROOT / path.strip('/') / 'index.html'
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(doc, encoding='utf-8', newline='\n')
    PAGES.append((path, alts, l, kind, s))

def tile(s, l):
    img = f'<img src="/beads/{M[s["beads"].split()[0]]["img"]}.webp" alt="" loading="lazy" width="96" height="96">' if 'beads' in s else '<span class="star">✦</span>'
    return f'<a href="{url("crystals", l, s)}">{img}<span>{esc(TXT[l][s["k"]]["short"])}</span></a>'

plain = lambda s: html.unescape(re.sub(r'<[^>]+>', '', s))
def cut(s, n=155):
    if len(s) <= n: return s
    return s[:n - 1].rsplit(' ', 1)[0].rstrip(' ,;:–') + '…'

for l in LANGS:
    u, i = UI[l], IX[l]
    hub = (u['crystals'], url('crystals', l))
    home = ('OMGem!', f'/?lang={l}' if l != 'en' else '/')
    for n, s in enumerate(S):
        T, bs = TXT[l][s['k']], [M[b] for b in s['beads'].split()]
        a, b, c = (M[x]['id'] for x in s['mix'].split())
        ids = [a, a, b, a, c, a] * 3
        name = T['short']
        wname = s.get('with_de', name) if l == 'de' else (name[0].lower() + name[1:] if l == 'en' and s['k'] != 'jade' else name)
        lo = min(x['price'] for x in bs)
        title = {'en': f'{name} bracelet: design your own, meaning & care | OMGem!',
                 'de': f'Armband mit {wname} selbst gestalten – Bedeutung & Pflege | OMGem!',
                 'zh': f'{name}手串定制：寓意与保养 | 噢！我的水晶！'}[l]
        lead = {'en': f'Design your own bracelet with {wname}, from {money(lo, l)} per bead. ', 'de': f'Armband mit {wname} selbst gestalten, ab {money(lo, l)} pro Perle. ', 'zh': f'自己设计{name}手串，单颗 {money(lo, l)} 起。'}[l]
        rows = [(u['fam'], s['m'][i])] + ([(u['hard'], num(s['h'], l))] if s['h'] else []) + \
               [(u['size'], ', '.join(f'{x} mm' for x in sorted({x['mm'] for x in bs}))), (u['from_'], money(lo, l) if len({x['price'] for x in bs}) == 1 else u['upto'].format(a=money(lo, l)))]
        near = [S[(n + d) % len(S)] for d in range(1, 7)]
        body = f'''<section class="top"><div><h1>{esc(T["long"])}</h1>
<h2 class="k">{u["origin"]}</h2>
<p class="lead">{T["text"]}</p>
<h2 class="k">{u["care"]}</h2>
<p>{T["care"]}</p></div>
<div class="hero"><img src="/beads/{bs[0]["img"]}.webp" alt="{esc(bs[0][l])}" width="240" height="240"></div></section>
<h2>{u["facts"]}</h2>
<dl>{''.join(f'<div><dt>{k}</dt><dd>{v}</dd></div>' for k, v in rows)}</dl>
<section class="make"><div>{ring(ids, u["with_"].format(n=wname))}</div><div><h2>{esc(u["with_"].format(n=wname))}</h2>
<p>{esc(s["tip"][i])}</p><p>{u["ex"].format(n=len(ids), p=money(total(ids), l))}</p>
<p class="go"><a class="btn" href="{shop_url(l, ids)}">{u["open"]}</a></p></div></section>
<h2>{u["beads"]}</h2>
<ul class="beads">{''.join(f'<li><img src="/beads/{x["img"]}.webp" alt="{esc(x[l])}" loading="lazy" width="96" height="96"><b>{esc(x[l])}</b><span>{x["mm"]} mm · {money(x["price"], l)}</span></li>' for x in bs)}</ul>
<p class="small">{u["natural"]}</p>
{steps(l)}
<h2>{u["more"]}</h2>
<div class="tiles">{''.join(tile(x, l) for x in near)}</div>
<p><a href="{hub[1]}">{u["allc"]}</a></p>
<p class="note">{TXT[l]["note"]}</p>'''
        page('crystals', l, s, title, cut(lead + plain(T['text'])), body, [home, hub, (name, url('crystals', l, s))], bs[0]['img'])
    # care
    T = TXT[l]['pflege']
    t = {'en': 'How to care for a crystal bracelet', 'de': 'Kristall-Armband richtig pflegen', 'zh': '水晶手串怎么保养'}[l]
    d = {'en': 'Showering, sunlight, storage and cleaning: how to keep a crystal or natural stone bracelet beautiful, with the hardness of each stone.',
         'de': 'Duschen, Sonne, Aufbewahrung und Reinigung: So bleibt dein Armband aus Kristallen und Natursteinen schön – mit der Härte jedes Steins.',
         'zh': '洗澡、日晒、存放和清洁：水晶和天然石手串的日常保养方法，附每种石头的硬度。'}[l]
    tab = ''.join(f'<tr><th><a href="{url("crystals", l, s)}">{esc(TXT[l][s["k"]]["short"])}</a></th><td>{num(s["h"], l) or "–"}</td><td>{TXT[l][s["k"]]["care"]}</td></tr>' for s in S)
    page('crystals', l, CARE, t + ' | OMGem!', d, f'<h1>{t}</h1>{T["text"]}<div class="tw"><table><thead><tr><th>{u["nav"][1]}</th><th>{u["hard"]}</th><th>{u["care"]}</th></tr></thead><tbody>{tab}</tbody></table></div>', [home, hub, (T['short'], url('crystals', l, CARE))], 'amu')
    # hub
    t = {'en': 'Crystal guide: meaning, origin and care of 25 stones', 'de': 'Kristall-Lexikon: Bedeutung, Herkunft und Pflege von 25 Steinen', 'zh': '水晶百科：25 种水晶和天然石的寓意、来历与保养'}[l]
    d = {'en': 'What amethyst, rose quartz, aquamarine and 22 other stones have stood for, where they come from, how to care for them, and how to design a bracelet with them.',
         'de': 'Wofür Amethyst, Rosenquarz, Aquamarin und 22 weitere Steine stehen, woher sie kommen, wie du sie pflegst und wie du daraus dein Armband gestaltest.',
         'zh': '紫水晶、粉晶、海蓝宝等 25 种石头的寓意、来历和保养方法，以及怎样用它们设计自己的手串。'}[l]
    assert len(S) == 25
    page('crystals', l, None, t + ' | OMGem!', d, f'<h1>{u["crystals"]}</h1><p class="lead">{TXT[l]["intro"]}</p><div class="tiles">{"".join(tile(s, l) for s in S + [CARE])}</div><p class="note">{TXT[l]["note"]}</p>', [home, hub], 'amu')
    # design
    t, h1, d, lead, pick, sizes, gift = {
      'en': ('Design your own crystal bracelet online', 'Design your own crystal bracelet', 'Choose from over 60 crystals and natural stones, see your bracelet as you build it and set your wrist size. Strung by hand and shipped to the EU, the USA and Asia.',
             'Put real crystal and stone beads on a virtual plate, move them around and see the price as you go. There is no minimum of any stone and no fixed pattern.', 'Start with a stone', 'Which bead size?',
             'Most of our beads are 10 mm, the size most people find easy to wear. 8 mm looks finer, 12 mm bolder. The designer shows how each one looks on your wrist.'),
      'de': ('Edelstein-Armband selbst gestalten – online zusammenstellen', 'Edelstein-Armband selbst gestalten', 'Stelle dein Armband aus über 60 Kristallen und Natursteinen selbst zusammen, passend zu deinem Handgelenk. Von Hand gefädelt, Versand in die EU, die USA und nach Asien.',
             'Lege Kristall- und Natursteinperlen auf einen virtuellen Teller, verschiebe sie und sieh sofort den Preis. Es gibt keine Mindestmenge pro Stein und kein festes Muster.', 'Beginne mit einem Stein', 'Welche Perlengröße?',
             'Die meisten unserer Perlen haben 10 mm, eine gut tragbare Größe. 8 mm wirken feiner, 12 mm kräftiger. Der Designer zeigt dir, wie sie an deinem Handgelenk aussehen.'),
      'zh': ('在线定制水晶手串', '定制你自己的水晶手串', '从 60 多种水晶和天然石里挑选，边搭配边看效果，按手围定制。手工串制，配送欧盟、美国和亚洲。',
             '把水晶和天然石珠子放到虚拟托盘上，随意移动，价格实时显示。每种珠子没有起订量，也没有固定款式。', '从一种石头开始', '选多大的珠子？',
             '我们的珠子大多是 10 mm，日常好戴。8 mm 更秀气，12 mm 更有存在感。定制台会显示它们在你手腕上的效果。')}[l]
    main = DESIGNS[0][1]
    body = f'''<section class="top"><div><h1>{h1}</h1><p class="lead">{lead}</p><p class="go"><a class="btn" href="{shop_url(l)}">{u["blank"]}</a></p></div><div>{ring(main, DESIGNS[0][0])}</div></section>
{steps(l)}
<h2>{pick}</h2><div class="tiles">{''.join(tile(s, l) for s in S)}</div>
<h2>{sizes}</h2><p>{gift}</p>'''
    page('design', l, None, t + ' | OMGem!', d, body, [home, (u['nav'][0], url('design', l))], 'amu')
    # community
    t, h1, d, lead, copy, allb, how, htxt = {
      'en': ('Crystal bracelet ideas and designs', 'Bracelet ideas', 'Crystal bracelet designs to copy or change: see the stones and the price, open one in the designer and make it yours.',
             'Pick a design you like, open it with one click and change any bead you want.', 'Copy this design', 'See all community designs', 'Share your own design',
             'Save a bracelet in the designer and publish it to the community, with a photo if you like. Others can then copy it with one click or try it on.'),
      'de': ('Ideen für Kristall-Armbänder', 'Ideen für dein Armband', 'Armband-Designs aus Kristallen zum Nachmachen und Verändern: Steine und Preis ansehen, im Designer öffnen und anpassen.',
             'Such dir ein Design aus, öffne es mit einem Klick und tausche jede Perle, die du möchtest.', 'Design übernehmen', 'Alle Designs der Community ansehen', 'Eigenes Design teilen',
             'Speichere ein Armband im Designer und veröffentliche es in der Community, gern mit Foto. Andere können es dann mit einem Klick übernehmen oder anprobieren.'),
      'zh': ('水晶手串搭配灵感', '手串搭配灵感', '可以直接照着做、也可以随意改的水晶手串设计：看用料和价格，一键打开，改成自己的。',
             '挑一个喜欢的设计，一键打开，想换哪颗就换哪颗。', '一键同款', '查看社区全部设计', '分享你的设计',
             '在定制台保存手串后，可以发布到社区，也可以附上实拍照片。别人能一键同款或在线试戴。')}[l]
    cards = ''
    for n, ids in DESIGNS:
        used = list(dict.fromkeys(ids))
        cards += f'<article class="card">{ring(ids, n)}<h2>{n}</h2><p>{esc(" · ".join(BYVID[x][l] for x in used))}</p><p><b>{money(total(ids), l)}</b> · {len(ids)} {"颗" if l == "zh" else "Perlen" if l == "de" else "beads"}</p><a class="btn" href="{shop_url(l, ids)}">{copy}</a></article>'
    page('community', l, None, t + ' | OMGem!', d, f'<h1>{h1}</h1><p class="lead">{lead}</p><div class="cards">{cards}</div><p><a href="/?lang={l}#inspo">{allb}</a></p><h2>{how}</h2><p>{htxt}</p>{steps(l)}', [home, (u['nav'][2], url('community', l))], 'lv8')

# ---------------------------------------------------------------- old guide.html links and sitemap
amap = {s['k']: [url('crystals', l, s) for l in LANGS] for s in S + [CARE]}
(ROOT / 'guide.html').write_text(f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Crystal guide · OMGem!</title>
<link rel="canonical" href="{SITE}/crystals/">
<script>/* The guide moved to one page per crystal. Written by tools/pages/build_pages.py */
(function(){{var M={json.dumps(amap)},L=['en','de','zh'],H={json.dumps([url('crystals', l) for l in LANGS])},h=location.hash.slice(1),m=/-(en|zh)$/.exec(h),l=new URLSearchParams(location.search).get('lang')||(m&&m[1]);
try{{l=l||localStorage.getItem('bead-lang')}}catch(e){{}}
var i=Math.max(0,L.indexOf(l)),k=h.replace(/-(en|zh)$/,'');location.replace(M.hasOwnProperty(k)?M[k][i]:H[i])}})()</script>
<noscript><meta http-equiv="refresh" content="0;url=/crystals/"></noscript>
</head>
<body><p><a href="/crystals/">Crystal guide</a></p></body>
</html>
''', encoding='utf-8', newline='\n')

ALL = ['en', 'de', 'zh', 'fr', 'it', 'es', 'pl', 'ru', 'uk', 'ja', 'ko']
hu = lambda l: SITE + '/' + ('' if l == 'en' else f'?lang={l}')
alt = lambda pairs: ''.join(f'\n    <xhtml:link rel="alternate" hreflang="{h}" href="{x}"/>' for h, x in pairs)
out = [f'  <url><loc>{hu(l)}</loc>' + alt([(HL.get(x, x), hu(x)) for x in ALL] + [('x-default', hu('en'))]) + '\n  </url>' for l in ALL]
out += [f'  <url><loc>{SITE}{p}</loc>' + alt([(HL[x], SITE + h) for x, h in alts] + [('x-default', SITE + alts[0][1])]) + '\n  </url>' for p, alts, *_ in PAGES]
out += [f'  <url><loc>{SITE}/{f}</loc></url>' for f in ('versand', 'agb', 'widerruf', 'impressum')]  # datenschutz is noindex, so it stays out
(ROOT / 'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' + '\n'.join(out) + '\n</urlset>\n', encoding='utf-8', newline='\n')

# the shop links to these pages through this map
line = 'const CPAGE=' + json.dumps({k: [v[0].split('/')[-2], v[1].split('/')[-2]] for k, v in amap.items()}, separators=(',', ':')) + ';'
new, n = re.subn(r'(?m)^const CPAGE=.*$', lambda m: line, shop)
assert n == 1, 'CPAGE line missing in index.html'
if new != shop: (ROOT / 'index.html').write_bytes(new.encode('utf-8'))
print(len(PAGES), 'pages')
