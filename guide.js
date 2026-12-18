// Crystal guide: turns each <h2 id> entry into a card with the bead photos of that stone family,
// builds a photo index from the .toc links, and highlights the entry the shop linked to (#quarz etc.).
// The bead ids match beads/*.png and the shop's GUIDE map in index.html. Runs before legal.js.
(function(){
  const IMG={quarz:'wq10 wqp wa14 wph lx34',rose:'pq10 sb8 lx01 lx02 lx03',amethyst:'lv8 amu lx04 lx05 lx06',citrin:'lq lx10 lx11',
    rutil:'gr8 lx28 lx30 lx31 lx32 lx33',rauch:'sm8 sml',phantom:'lx19 lx20 lx21 lx22 lx23 lx24',super7:'lx25 lx26 lx27',
    garten:'lx13 lx14 lx15 lx16 lx17 lx18',mond:'ms8 gms ln06',obsidian:'gob ln07 ln08',aqua:'lx07 lx08 lx09',kyanit:'kya',
    achat:'ny8',sonne:'sun ln05',tiger:'te8 ln03',amazonit:'tq8',prehnit:'pr8',kunzit:'kun',lepidolith:'ln10',fluorit:'ln04',
    seraphinit:'ln09',jade:'ln01 ln02 ln11 lx12',zinnober:'ln12',holz:'lw01',pflege:''};
  const key=id=>id.replace(/-(en|zh)$/,'');
  const img=(b,cls)=>`<img class="${cls}" src="beads/${b}.png" alt="" loading="lazy" width="64" height="64">`;
  document.querySelectorAll('article[data-l]').forEach(art=>{
    // photo index
    const toc=art.querySelector('.toc');
    if(toc){toc.classList.add('idx');toc.querySelectorAll('a').forEach(a=>{const k=key(a.getAttribute('href').slice(1)),first=(IMG[k]||'').split(' ')[0];
      a.innerHTML=(first?img(first,'ix'):'<span class="ix care-ix">✦</span>')+`<span>${a.textContent}</span>`})}
    // cards
    art.querySelectorAll('h2[id]').forEach(h=>{const k=key(h.id);if(!(k in IMG))return;
      const card=document.createElement('section');card.className='stone';card.dataset.k=k;h.before(card);
      let n=h.nextElementSibling;const body=[h];while(n&&n.tagName!=='H2'&&!n.classList.contains('cta')){body.push(n);n=n.nextElementSibling}
      const ims=IMG[k]?IMG[k].split(' '):[];
      card.innerHTML=(ims.length?`<div class="hero">${img(ims[0],'big')}</div>`:'')+'<div class="txt"></div>';
      const txt=card.querySelector('.txt');body.forEach(x=>txt.appendChild(x));
      if(ims.length>1)txt.insertAdjacentHTML('beforeend',`<div class="strip">${ims.map(b=>img(b,'sm')).join('')}</div>`);
      card.id=h.id;h.removeAttribute('id')});
  });
  // highlight the entry opened from the shop
  function hi(){const h=location.hash.slice(1);if(!h)return;document.querySelectorAll('.stone.hi').forEach(x=>x.classList.remove('hi'));
    document.querySelectorAll(`.stone[data-k="${key(h)}"]`).forEach(x=>x.classList.add('hi'))}
  addEventListener('hashchange',hi);hi();
  // jump again once photos have loaded and the layout is final
  addEventListener('load',()=>{const h=location.hash.slice(1);if(!h)return;const c=[...document.querySelectorAll(`.stone[data-k="${key(h)}"]`)].find(x=>x.offsetParent);if(c)c.scrollIntoView({behavior:'instant',block:'start'})});
})();
