// Language switch for the legal pages: ?lang=, else the shop's saved language, else the browser's.
(function(){
  const T={de:document.body.dataset.titleDe,en:document.body.dataset.titleEn,zh:document.body.dataset.titleZh};
  const N={de:['Versand & Rückgabe','Widerruf','AGB','Datenschutz','Impressum'],en:['Shipping & returns','Withdrawal','Terms','Privacy','Imprint'],zh:['配送与退换','撤销须知','服务条款','隐私政策','公司信息'],fr:['Livraison & retours','Rétractation','CGV','Confidentialité','Mentions légales'],it:['Spedizione e resi','Recesso','Condizioni','Privacy','Note legali'],pl:['Wysyłka i zwroty','Odstąpienie','Regulamin','Prywatność','Nota prawna'],ru:['Доставка и возврат','Отказ','Условия','Конфиденциальность','Выходные данные'],uk:['Доставка й повернення','Відмова','Умови','Конфіденційність','Вихідні дані'],es:['Envío y devoluciones','Desistimiento','Condiciones','Privacidad','Aviso legal']};
  let lang=new URLSearchParams(location.search).get('lang');
  try{lang=lang||localStorage.getItem('bead-lang')}catch(e){}
  const nl=(navigator.language||'').toLowerCase();
  lang=lang||(['zh','de','fr','it','es','pl','ru','uk'].find(x=>nl.startsWith(x))||'en');
  function set(l){if(!N[l])l='de';const c=T[l]!==undefined&&['de','en','zh'].includes(l)?l:'en';/* fr, it, es read the English text */
    document.documentElement.lang=c==='zh'?'zh-CN':c;
    document.querySelectorAll('[data-l]').forEach(a=>a.classList.toggle('on',a.dataset.l===c));
    document.querySelectorAll('[data-set]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.set===c));
    document.querySelectorAll('nav.legal a').forEach((a,i)=>a.textContent=N[l][i]);
    if(T[c])document.title=T[c];
    try{localStorage.setItem('bead-lang',l)}catch(e){}
    const h=location.hash.slice(1),tg=h&&(document.getElementById(c==='de'?h:h+'-'+c)||document.getElementById(h));
    if(tg&&tg.offsetParent)tg.scrollIntoView()}
  document.querySelectorAll('[data-set]').forEach(b=>b.onclick=()=>set(b.dataset.set));
  set(lang);
})();
