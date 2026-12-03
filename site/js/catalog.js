'use strict';
window.MadarCatalog.load().catch(()=>({apps:[]})).then(cat=>{
const catalog=(cat&&cat.apps)||[];
const $=id=>document.getElementById(id);
const list=$('list'),tabsEl=$('tabs'),q=$('q'),more=$('more'),back=$('back');
const PAGE=60;
const num=n=>new Intl.NumberFormat('ar-SA').format(n);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl=v=>{try{const u=new URL(v);return u.protocol==='https:'?u.href:''}catch{return''}};
const clean=n=>{const o=String(n||'');return o.replace(/\s*\([^)]*(?:\d|patched|ipavault|nfb|testflight|tweak)[^)]*\)/ig,'').replace(/\s*(?:[-–]|·)\s*(?:patched|not patched|ipavault|testflight|nfb|tubevault).*$/i,'').replace(/\s+v?\d+(?:\.\d+){1,}(?:[_-][\w.-]+)?$/i,'').trim()||o};
const LTR=x=>'\u2066'+x+'\u2069';
const size=n=>n>=1073741824?(n/1073741824).toFixed(2)+' GB':n>=1048576?Math.round(n/1048576)+' MB':Math.max(1,Math.round(n/1024))+' KB';
const ver=v=>v&&v!=='—'?String(v).slice(0,16):'';
const icon=(a,cls='ico')=>{const u=safeUrl(a.icon),l=esc(clean(a.name).trim().slice(0,1).toUpperCase());
  return u?`<img class="${cls}" src="${esc(u)}" alt="" loading="lazy" decoding="async" data-l="${l}">`:`<span class="${cls} fb">${l}</span>`};
document.addEventListener('error',e=>{const i=e.target;if(i.tagName==='IMG'&&i.dataset.l!==undefined){const s=document.createElement('span');s.className=i.className+' fb';s.textContent=i.dataset.l;i.replaceWith(s)}},true);
const counts=new Map();catalog.forEach(a=>counts.set(a.category,(counts.get(a.category)||0)+1));
const order=['الألعاب','تواصل','ترفيه','صور وفيديو','موسيقى','إنتاجية','أدوات','صحة ولياقة','تعليم','سفر وملاحة','تسوق','أخرى'];
let active='الكل',limit=PAGE,result=[],lastFocus=null;
$('total').textContent=num(catalog.length)+' تطبيق';
const tabs=[['الكل',catalog.length],['التطبيقات',catalog.filter(a=>a.category!=='الألعاب').length],...order.filter(c=>counts.has(c)).map(c=>[c,counts.get(c)])];
tabsEl.classList.remove('sk');tabsEl.innerHTML=tabs.map(([l,n])=>`<button class="tab${l==='الكل'?' on':''}" type="button" role="tab" aria-selected="${l==='الكل'}" data-f="${esc(l)}">${esc(l)}<b>${num(n)}</b></button>`).join('');
const signHref=a=>'signing.html?app='+encodeURIComponent(a.id);
function row(a){
  const v=ver(a.version);
  return `<div class="row" role="button" tabindex="0" data-id="${esc(a.id)}">${icon(a)}<span class="info"><span class="name">${esc(clean(a.name))}</span><span class="sub">${esc(a.category)}${v?` · <span dir="ltr">${esc(v)}</span>`:''}</span></span><a class="pill" href="${signHref(a)}" data-sign aria-label="تثبيت ${esc(clean(a.name))}">تثبيت</a></div>`;
}
function match(a,s){
  if(active!=='الكل'&&!(active==='التطبيقات'?a.category!=='الألعاب':a.category===active))return false;
  return !s||`${a.name} ${a.category} ${a.developer} ${a.bundle}`.toLowerCase().includes(s);
}
function meta(){
  $('promo').hidden=!!q.value.trim()||active!=='الكل';
  $('empty').style.display=result.length?'none':'block';
  list.style.display=result.length?'':'none';
  more.style.display=result.length>limit?'block':'none';
  more.textContent='المزيد · '+num(result.length-limit);
}
function render(){list.removeAttribute('aria-busy');list.classList.add('in');result=catalog.filter(a=>match(a,q.value.trim().toLowerCase()));list.innerHTML=result.slice(0,limit).map(row).join('');meta()}
function appendMore(){const f=limit;limit+=PAGE;list.insertAdjacentHTML('beforeend',result.slice(f,limit).map(row).join(''));meta()}
function open(id){
  const a=catalog.find(x=>x.id===id);if(!a)return;
  $('sIcon').innerHTML=icon(a);
  $('sTitle').textContent=clean(a.name);
  $('sSub').textContent=a.developer||'';
  const c=[['الفئة',a.category]];const v=ver(a.version);if(v)c.push(['الإصدار',LTR(v)]);if(a.minOS)c.push(['iOS',LTR(a.minOS+'+')]);if(a.size)c.push(['الحجم',LTR(size(a.size))]);
  $('sChips').innerHTML=c.map(([k,x])=>`<div><small>${esc(k)}</small><b>${esc(x)}</b></div>`).join('');
  $('sDesc').textContent=(a.description||'').slice(0,300);
  $('sSign').href=signHref(a);
  const l=safeUrl(a.url);$('sSrc').href=l||'https://fastsign.dev/repo.json';
  lastFocus=document.activeElement;back.classList.add('open');document.body.style.overflow='hidden';$('x').focus({preventScroll:true});
}
function close(){if(!back.classList.contains('open'))return;back.classList.remove('open');document.body.style.overflow='';lastFocus&&lastFocus.focus&&lastFocus.focus({preventScroll:true})}
tabsEl.addEventListener('click',e=>{const b=e.target.closest('[data-f]');if(!b)return;active=b.dataset.f;limit=PAGE;
  tabsEl.querySelectorAll('.tab').forEach(x=>{const on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-selected',on)});
  b.scrollIntoView({block:'nearest',inline:'nearest'});render()});
let t;q.addEventListener('input',()=>{clearTimeout(t);t=setTimeout(()=>{limit=PAGE;render()},120)});
more.addEventListener('click',appendMore);
list.addEventListener('click',e=>{if(e.target.closest('[data-sign]'))return;const r=e.target.closest('[data-id]');if(r)open(r.dataset.id)});
list.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('.row')){e.preventDefault();open(e.target.dataset.id)}});
$('x').addEventListener('click',close);back.addEventListener('click',e=>{if(e.target===back)close()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
render();
});
