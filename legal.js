// Language switch for the legal pages: ?lang=, else the language picked in the shop, else the one the shop chose by region, else English.
(function(){
  const T={de:document.body.dataset.titleDe,en:document.body.dataset.titleEn,zh:document.body.dataset.titleZh};
  const N={de:['Versand & Rückgabe','Widerruf','AGB','Datenschutz','Impressum'],en:['Shipping & returns','Withdrawal','Terms','Privacy','Imprint'],zh:['配送与退换','撤销须知','服务条款','隐私政策','公司信息'],fr:['Livraison & retours','Rétractation','CGV','Confidentialité','Mentions légales'],it:['Spedizione e resi','Recesso','Condizioni','Privacy','Note legali'],pl:['Wysyłka i zwroty','Odstąpienie','Regulamin','Prywatność','Nota prawna'],ru:['Доставка и возврат','Отказ','Условия','Конфиденциальность','Выходные данные'],uk:['Доставка й повернення','Відмова','Умови','Конфіденційність','Вихідні дані'],ja:['配送と返品','契約の撤回','利用規約','プライバシー','運営者情報'],ko:['배송 및 반품','청약철회','이용약관','개인정보','사업자 정보'],es:['Envío y devoluciones','Desistimiento','Condiciones','Privacidad','Aviso legal']};
  let lang=new URLSearchParams(location.search).get('lang');
  try{lang=lang||localStorage.getItem('bead-lang')||localStorage.getItem('bead-auto')}catch(e){}
  lang=lang||'en';
  function set(l,keep){if(!N[l])l='de';const c=T[l]!==undefined&&['de','en','zh'].includes(l)?l:'en';/* fr, it, es read the English text */
    document.documentElement.lang=c==='zh'?'zh-CN':c;
    document.querySelectorAll('[data-l]').forEach(a=>a.classList.toggle('on',a.dataset.l===c));
    document.querySelectorAll('[data-set]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.set===c));
    document.querySelectorAll('nav.legal a').forEach((a,i)=>a.textContent=N[l][i]);
    if(T[c])document.title=T[c];
    if(keep)try{localStorage.setItem('bead-lang',l)}catch(e){}/* only a language the visitor picked */
    const h=location.hash.slice(1),tg=h&&(document.getElementById(c==='de'?h:h+'-'+c)||document.getElementById(h));
    if(tg&&tg.offsetParent)tg.scrollIntoView()}
  document.querySelectorAll('[data-set]').forEach(b=>b.onclick=()=>set(b.dataset.set,true));
  set(lang,new URLSearchParams(location.search).has('lang'));
})();
