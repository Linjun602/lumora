// Language switch for the legal pages: ?lang=, else the shop's saved language, else the browser's.
(function(){
  const T={de:document.body.dataset.titleDe,en:document.body.dataset.titleEn,zh:document.body.dataset.titleZh};
  const N={de:['Versand & Rückgabe','Datenschutz','Impressum'],en:['Shipping & returns','Privacy','Imprint'],zh:['配送与退换','隐私政策','公司信息']};
  let lang=new URLSearchParams(location.search).get('lang');
  try{lang=lang||localStorage.getItem('bead-lang')}catch(e){}
  const nl=(navigator.language||'').toLowerCase();
  lang=lang||(nl.startsWith('zh')?'zh':nl.startsWith('de')?'de':'en');
  function set(l){if(!['de','en','zh'].includes(l))l='de';
    document.documentElement.lang=l==='zh'?'zh-CN':l;
    document.querySelectorAll('[data-l]').forEach(a=>a.classList.toggle('on',a.dataset.l===l));
    document.querySelectorAll('[data-set]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.set===l));
    document.querySelectorAll('nav.legal a').forEach((a,i)=>a.textContent=N[l][i]);
    if(T[l])document.title=T[l];
    try{localStorage.setItem('bead-lang',l)}catch(e){}
    const h=location.hash.slice(1),tg=h&&(document.getElementById(l==='de'?h:h+'-'+l)||document.getElementById(h));
    if(tg&&tg.offsetParent)tg.scrollIntoView()}
  document.querySelectorAll('[data-set]').forEach(b=>b.onclick=()=>set(b.dataset.set));
  set(lang);
})();
