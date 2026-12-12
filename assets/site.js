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

/* Teklif formu: talebi teklif programına gönderir */
const f=document.getElementById('f');
if(f){
  const WA='905518811150',wa=t=>`https://wa.me/${WA}?text=${encodeURIComponent(t)}`;
  const $=id=>document.getElementById(id),hz=$('hz'),picks=[...hz.querySelectorAll('.pick')];
  const KEYS=['ad','tel','eposta','tur','tarih','saat','sehir','yer','not'];
  const kanal=()=>(f.querySelector('input[name=kanal]:checked')||{}).value||'eposta';
  const fmt=d=>{if(!d)return'';const[y,m,g]=d.split('-');return`${g}.${m}.${y}`};
  const secili=()=>picks.filter(p=>p.querySelector('.pk input').checked&&!p.classList.contains('off')).map(p=>({
    id:p.dataset.sid,ad:p.querySelector('.pk span').textContent,kadro:p.querySelector('[data-k]').value,
    sure:+p.querySelector('[data-s]').value,sureAd:p.querySelector('[data-s]').selectedOptions[0].textContent}));
  const sehirUygula=()=>{const c=$('sehir').value;for(const p of picks){const off=!!c&&c!=='Diğer'&&!p.dataset.cities.split('|').includes(c);
    p.classList.toggle('off',off);const cb=p.querySelector('.pk input');cb.disabled=off;p.querySelector('.po').hidden=off||!cb.checked}};
  const kanalUygula=()=>{$('epw').hidden=kanal()!=='eposta'};
  const kaydet=()=>{try{const o={kanal:kanal(),hz:picks.map(p=>({c:p.querySelector('.pk input').checked,k:p.querySelector('[data-k]').value,s:p.querySelector('[data-s]').value}))};
    for(const k of KEYS)o[k]=$(k).value;localStorage.setItem('bs-talep',JSON.stringify(o))}catch(e){}};
  try{const o=JSON.parse(localStorage.getItem('bs-talep')||'null');if(o){for(const k of KEYS)if(o[k])$(k).value=o[k];
    const r=f.querySelector(`input[name=kanal][value="${o.kanal}"]`);if(r)r.checked=true;
    (o.hz||[]).forEach((x,i)=>{const p=picks[i];if(!p)return;p.querySelector('.pk input').checked=!!x.c;p.querySelector('[data-k]').value=x.k;p.querySelector('[data-s]').value=x.s;p.querySelector('.po').hidden=!x.c})}}catch(e){}
  const q=new URLSearchParams(location.search).get('hizmet');
  if(q){const p=picks.find(x=>x.dataset.sid===q);if(p){p.querySelector('.pk input').checked=true;p.querySelector('.po').hidden=false}}
  hz.addEventListener('change',e=>{const p=e.target.closest('.pick');if(p&&e.target.matches('.pk input'))p.querySelector('.po').hidden=!e.target.checked});
  $('sehir').addEventListener('change',sehirUygula);
  $('kanal').addEventListener('change',kanalUygula);
  f.addEventListener('input',kaydet);f.addEventListener('change',kaydet);
  sehirUygula();kanalUygula();

  const metin=d=>{const L=['Merhaba, etkinliğim için teklif almak istiyorum.','Ad: '+d.ad,'Telefon: '+d.tel,'Etkinlik: '+d.tur,'Tarih: '+fmt(d.tarih)+(d.saat?' '+d.saat:''),
    'Şehir / mekan: '+[d.sehir,d.yer].filter(Boolean).join(', ')];
    for(const h of d.hizmetler)L.push('• '+h.ad+': '+h.kadro+' – '+h.sureAd);
    if(d.not)L.push('Not: '+d.not);return L.join('\n')};
  const hata=t=>{const e=$('hata');e.textContent=t;e.hidden=!t;if(t)e.scrollIntoView({block:'center'})};
  const bitti=(html)=>{f.hidden=true;const t=$('tamam');t.innerHTML=html;t.hidden=false;t.focus();t.scrollIntoView({block:'start'})};
  const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  f.addEventListener('submit',async e=>{
    e.preventDefault();hata('');
    const d={kanal:kanal(),hizmetler:secili(),web:$('web').value};for(const k of KEYS)d[k]=$(k).value.trim();
    const tel=d.tel.replace(/\D/g,'');
    if(!d.ad)return hata('Lütfen adınızı yazın.');
    if(tel.length<10)return hata('Lütfen WhatsApp numaranızı yazın.');
    if(!d.tur)return hata('Lütfen etkinlik türünü seçin.');
    if(!d.tarih)return hata('Lütfen etkinlik tarihini seçin.');
    if(d.tarih<new Date().toISOString().slice(0,10))return hata('Etkinlik tarihi geçmiş bir gün olamaz.');
    if(!d.sehir)return hata('Lütfen şehri seçin.');
    if(!d.hizmetler.length)return hata('Lütfen en az bir hizmet seçin.');
    if(d.kanal==='eposta'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.eposta))return hata('Lütfen geçerli bir e-posta adresi yazın.');
    if(!$('kvkk').checked)return hata('Devam etmek için kişisel verilerle ilgili onay kutusunu işaretleyin.');
    if(d.kanal!=='eposta')d.eposta='';
    const ep=f.dataset.endpoint,b=$('gonder');
    if(!ep){location.href=wa(metin(d));return}
    b.disabled=true;b.textContent='Gönderiliyor…';
    try{
      const r=await fetch(ep,{method:'POST',body:JSON.stringify(d)});const j=await r.json();
      if(!j.ok)throw new Error(j.hata||'');
      try{localStorage.removeItem('bs-talep')}catch(e){}
      const yazin=`<a class="btn wa" href="${esc(wa('Merhaba, '+(j.no?j.no+' numaralı ':'')+'teklifim için rezervasyon yapmak istiyorum.'))}">WhatsApp'tan bize yazın</a>`;
      bitti(`<h2>Talebiniz alındı${j.no?' <small>('+esc(j.no)+')</small>':''}</h2><p>${esc(j.mesaj||'Teklifiniz en kısa sürede size iletilecek.')}</p><p><b>Kesin rezervasyon için</b> teklifinizi aldıktan sonra WhatsApp'tan bize yazın. Rezervasyonunuz tarih uygunluğunu onaylamamız ve kapora ödemesiyle kesinleşir.</p><div class="cta">${yazin}</div>`);
    }catch(err){
      b.disabled=false;b.textContent='Teklif iste';
      hata((err&&err.message&&err.message.length<160?err.message+' ':'Talebiniz şu an gönderilemedi. ')+'İsterseniz aynı bilgileri WhatsApp\'tan iletebilirsiniz.');
      const a=document.createElement('a');a.className='btn wa';a.style.marginTop='10px';a.href=wa(metin(d));a.textContent="Bilgileri WhatsApp'tan gönder";$('hata').appendChild(document.createElement('br'));$('hata').appendChild(a);
    }
  });
}
}
