{
/* Eski tek sayfa adresleri (#hizmetler gibi) yeni sayfalara yönlensin */
const OLD={'hizmetler':'hizmetler/','zaffe-show':'zaffe-show/','galeri':'galeri/','nasil-calisiyoruz':'nasil-calisiyoruz/','sss':'sss/','iletisim':'iletisim/'};
const h=location.hash.slice(1);
const nav=document.querySelector('nav a');
if(OLD[h]&&nav&&nav.getAttribute('aria-current')==='page'){const base=location.pathname.replace(/[^/]*$/,'');location.replace(base+OLD[h]);}

/* Aynı anda tek video: biri başlayınca diğerleri durur */
document.addEventListener('play',e=>{if(e.target.tagName!=='VIDEO')return;for(const v of document.querySelectorAll('video'))if(v!==e.target&&!v.paused)v.pause()},true);

/* Fotoğraf büyütme */
const lb=document.getElementById('lb');
if(lb){
  const lbi=lb.querySelector('img');let list=[],i=0,last=null;
  const show=()=>{const im=list[i].querySelector('img');lbi.src=im.currentSrc||im.src;lbi.alt=im.alt};
  document.addEventListener('click',e=>{const b=e.target.closest('[data-k]');if(!b)return;last=b;
    list=[...b.parentElement.querySelectorAll('[data-k]')];i=list.indexOf(b);show();lb.hidden=false;lb.querySelector('.x').focus()});
  const step=d=>{i=(i+d+list.length)%list.length;show()};
  const close=()=>{lb.hidden=true;if(last)last.focus()};
  lb.querySelector('.x').addEventListener('click',close);
  lb.querySelector('.pv').addEventListener('click',()=>step(-1));
  lb.querySelector('.nx').addEventListener('click',()=>step(1));
  lb.addEventListener('click',e=>{if(e.target===lb)close()});
  document.addEventListener('keydown',e=>{if(lb.hidden)return;if(e.key==='Escape')close();if(e.key==='ArrowLeft')step(-1);if(e.key==='ArrowRight')step(1)});
  let tx=0;lb.addEventListener('touchstart',e=>{tx=e.touches[0].clientX},{passive:true});
  lb.addEventListener('touchend',e=>{const d=e.changedTouches[0].clientX-tx;if(Math.abs(d)>50)step(d<0?1:-1)});
}

/* Teklif formu: WhatsApp mesajı hazırlar */
const f=document.getElementById('f');
if(f){
  const WA='905518811150',wa=t=>`https://wa.me/${WA}?text=${encodeURIComponent(t)}`;
  const $=id=>document.getElementById(id),hz=$('hz');
  const fmt=d=>{if(!d)return'';const[y,m,g]=d.split('-');return`${g}.${m}.${y}`};
  const sel=()=>[...hz.querySelectorAll('input:checked')].map(i=>i.value);
  const msg=()=>{
    const L=['Merhaba, etkinliğim için teklif almak istiyorum.'],v=id=>$(id).value.trim();
    if(v('ad'))L.push('Ad: '+v('ad'));
    if(v('tur'))L.push('Etkinlik: '+v('tur'));
    if(v('tarih'))L.push('Tarih: '+fmt(v('tarih')));
    const yer=[v('sehir'),v('yer')].filter(Boolean).join(', ');if(yer)L.push('Şehir / mekan: '+yer);
    if(sel().length)L.push('Hizmet: '+sel().join(', '));
    if(v('not'))L.push('Not: '+v('not'));
    return L.join('\n');
  };
  const KEYS=['ad','tur','tarih','sehir','yer','not'];
  const upd=()=>{const m=msg();$('prev').textContent=m;$('send').href=wa(m);
    try{const o={hz:sel()};for(const k of KEYS)o[k]=$(k).value;localStorage.setItem('bs-form',JSON.stringify(o))}catch(e){}};
  try{const s=JSON.parse(localStorage.getItem('bs-form')||'null');if(s){for(const k of KEYS)if(s[k])$(k).value=s[k];
    for(const i of hz.querySelectorAll('input'))i.checked=(s.hz||[]).includes(i.value)}}catch(e){}
  f.addEventListener('input',upd);f.addEventListener('change',upd);f.addEventListener('submit',e=>e.preventDefault());
  $('copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(msg());$('copy').textContent='Kopyalandı'}catch(e){$('copy').textContent='Kopyalanamadı, metni seçin'}setTimeout(()=>$('copy').textContent='Mesajı kopyala',2000)});
  upd();
}
}
