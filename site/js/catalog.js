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
const ICO={"الكل": "<path d=\"M12 3.5c.6 3.9 2.1 5.4 6 6-3.9.6-5.4 2.1-6 6-.6-3.9-2.1-5.4-6-6 3.9-.6 5.4-2.1 6-6z\"/><path d=\"M18.5 15.5c.3 1.6.9 2.2 2.5 2.5-1.6.3-2.2.9-2.5 2.5-.3-1.6-.9-2.2-2.5-2.5 1.6-.3 2.2-.9 2.5-2.5z\"/>", "التطبيقات": "<rect x=\"3.5\" y=\"3.5\" width=\"7\" height=\"7\" rx=\"2.2\"/><rect x=\"13.5\" y=\"3.5\" width=\"7\" height=\"7\" rx=\"2.2\"/><rect x=\"3.5\" y=\"13.5\" width=\"7\" height=\"7\" rx=\"2.2\"/><rect x=\"13.5\" y=\"13.5\" width=\"7\" height=\"7\" rx=\"2.2\"/>", "الألعاب": "<path d=\"M7.5 7h9a4.5 4.5 0 0 1 4.4 5.4l-.8 4a2.6 2.6 0 0 1-4.4 1.3L13.6 16h-3.2l-2.1 1.7a2.6 2.6 0 0 1-4.4-1.3l-.8-4A4.5 4.5 0 0 1 7.5 7z\"/><path d=\"M8 10.2v3M6.5 11.7h3\"/><circle cx=\"15.5\" cy=\"11\" r=\".6\" fill=\"currentColor\"/><circle cx=\"17\" cy=\"12.8\" r=\".6\" fill=\"currentColor\"/>", "تواصل": "<path d=\"M20 11.5c0 4-3.6 7-8 7-1.1 0-2.2-.2-3.1-.5L4.5 19.5l1.2-3.4C4.6 14.8 4 13.2 4 11.5c0-4 3.6-7 8-7s8 3 8 7z\"/>", "ترفيه": "<rect x=\"3\" y=\"5\" width=\"18\" height=\"12.5\" rx=\"3\"/><path d=\"m10.5 9 4 2.25-4 2.25z\"/><path d=\"M8.5 20.5h7\"/>", "صور وفيديو": "<path d=\"M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.4-2h5l1.4 2h1.6A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z\"/><circle cx=\"12\" cy=\"12.3\" r=\"3.4\"/>", "موسيقى": "<path d=\"M9 18V6.2l10-2.2v11.8\"/><circle cx=\"6.5\" cy=\"18\" r=\"2.5\"/><circle cx=\"16.5\" cy=\"15.8\" r=\"2.5\"/>", "إنتاجية": "<rect x=\"4\" y=\"3.5\" width=\"16\" height=\"17\" rx=\"3\"/><path d=\"m8 9 1.6 1.6L12.5 7.7M8 15l1.6 1.6 2.9-2.9M14.5 9.5H16M14.5 15.5H16\"/>", "أدوات": "<path d=\"M14.6 6.3a4 4 0 0 0-5.3 5.3l-5 5a1.9 1.9 0 0 0 2.7 2.7l5-5a4 4 0 0 0 5.3-5.3l-2.4 2.4-2.3-.4-.4-2.3z\"/>", "صحة ولياقة": "<path d=\"M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z\"/><path d=\"M7 12h2.4l1.3-2 2 4 1.3-2H17\"/>", "تعليم": "<path d=\"M2.5 9.5 12 5l9.5 4.5L12 14z\"/><path d=\"M6.5 11.5v4.2c0 1.3 2.5 2.8 5.5 2.8s5.5-1.5 5.5-2.8v-4.2M21.5 9.5v5\"/>", "سفر وملاحة": "<circle cx=\"12\" cy=\"12\" r=\"8.5\"/><path d=\"m15.5 8.5-2 5-5 2 2-5z\"/>", "تسوق": "<path d=\"M5 8h14l-1 11.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19.5z\"/><path d=\"M9 10V7a3 3 0 0 1 6 0v3\"/>", "أخرى": "<circle cx=\"6\" cy=\"12\" r=\"1.4\"/><circle cx=\"12\" cy=\"12\" r=\"1.4\"/><circle cx=\"18\" cy=\"12\" r=\"1.4\"/>"};
const svg=k=>ICO[k]?`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[k]}</svg>`:'';
const counts=new Map();catalog.forEach(a=>counts.set(a.category,(counts.get(a.category)||0)+1));
const order=['الألعاب','تواصل','ترفيه','صور وفيديو','موسيقى','إنتاجية','أدوات','صحة ولياقة','تعليم','سفر وملاحة','تسوق','أخرى'];
let active='الكل',limit=PAGE,result=[],lastFocus=null;
$('total').textContent=num(catalog.length)+' تطبيق';

const tabs=[['الكل',catalog.length],['التطبيقات',catalog.filter(a=>a.category!=='الألعاب').length],...order.filter(c=>counts.has(c)).map(c=>[c,counts.get(c)])];
tabsEl.classList.remove('sk');tabsEl.innerHTML=tabs.map(([l,n])=>`<button class="tab${l==='الكل'?' on':''}" type="button" role="tab" aria-selected="${l==='الكل'}" data-f="${esc(l)}">${svg(l)}${esc(l)}<b>${num(n)}</b></button>`).join('');
const signHref=a=>'signing.html?app='+encodeURIComponent(a.id);
function row(a){
  const v=ver(a.version);
  return `<div class="row" role="button" tabindex="0" data-id="${esc(a.id)}">${icon(a)}<span class="info"><span class="name">${esc(clean(a.name))}</span><span class="sub">${svg(a.category)}<span class="c">${esc(a.category)}</span>${v?`<i class="dot">·</i><span dir="ltr">${esc(v)}</span>`:''}</span></span><a class="pill" href="${signHref(a)}" data-sign aria-label="تثبيت ${esc(clean(a.name))}">تثبيت</a></div>`;
}
function match(a,s){
  if(active!=='الكل'&&!(active==='التطبيقات'?a.category!=='الألعاب':a.category===active))return false;
  return !s||`${a.name} ${a.category} ${a.developer} ${a.bundle}`.toLowerCase().includes(s);
}
function meta(){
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
const rail=$('rail');
if(rail){const fresh=catalog.map((a,i)=>[a,i]).filter(([a])=>a.date).sort((x,y)=>String(y[0].date).localeCompare(String(x[0].date))||x[1]-y[1]).slice(0,10).map(x=>x[0]);
  if(fresh.length){rail.removeAttribute('aria-busy');rail.innerHTML=fresh.map(a=>`<div class="fc lux" role="button" tabindex="0" data-id="${esc(a.id)}">${icon(a)}<span class="nm">${esc(clean(a.name))}</span><span class="ct">${esc(a.category)}</span><a class="pill" href="${signHref(a)}" data-sign aria-label="تثبيت ${esc(clean(a.name))}">تثبيت</a></div>`).join('')}
  else $('feat').hidden=true;
  rail.addEventListener('click',e=>{if(e.target.closest('[data-sign]'))return;const r=e.target.closest('[data-id]');if(r)open(r.dataset.id)});
  rail.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('.fc')){e.preventDefault();open(e.target.dataset.id)}});}
render();
});
