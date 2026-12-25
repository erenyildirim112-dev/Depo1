// Yükleniyor ekranı: açılışta en az 0,8 sn görünür, sayfa hazır olunca (en geç 2,5 sn) kaybolur.
// Site içi bir bağlantıya tıklanınca hemen yeniden belirir ve halka yeni sayfa açılana kadar döner.
(()=>{const yk=document.getElementById('yk');if(!yk)return;let k=0,yedek=null;
  const kapat=()=>{if(k)return;k=1;yk.classList.add('bitti')};
  const hazir=()=>setTimeout(kapat,Math.max(0,800-performance.now()));
  if(document.readyState==='complete')hazir();else addEventListener('load',hazir,{once:true});
  setTimeout(kapat,2500);
  const ac=()=>{k=0;yk.style.animation='none';yk.classList.remove('bitti');clearTimeout(yedek);yedek=setTimeout(kapat,8000)};
  addEventListener('pageshow',e=>{if(e.persisted){clearTimeout(yedek);k=0;kapat()}});
  document.addEventListener('click',e=>{
    if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    const a=e.target.closest('a[href]');if(!a||a.target==='_blank'||a.hasAttribute('download'))return;
    const u=new URL(a.href,location.href);
    if(u.origin!==location.origin||!/^https?:$/.test(u.protocol))return;
    if(u.pathname===location.pathname&&u.search===location.search)return; // aynı sayfa / #bölüm
    ac();
  });
})();
{
/* Eski tek sayfa adresleri (#hizmetler gibi) yeni sayfalara yönlensin */
const OLD={'hizmetler':'hizmetler/','zaffe-show':'zaffe-show/','galeri':'galeri/','nasil-calisiyoruz':'nasil-calisiyoruz/','sss':'sss/','iletisim':'iletisim/'};
const h=location.hash.slice(1);
const nav=document.querySelector('nav a');
if(OLD[h]&&nav&&nav.getAttribute('aria-current')==='page'){const base=location.pathname.replace(/[^/]*$/,'');location.replace(base+OLD[h]);}

/* Telefonda açılır menü */
const hd=document.querySelector('header'),bg=document.querySelector('.burger');
if(hd&&bg){
  const set=o=>{hd.classList.toggle('open',o);bg.setAttribute('aria-expanded',o);bg.setAttribute('aria-label',o?'Menüyü kapat':'Menüyü aç')};
  bg.addEventListener('click',()=>set(!hd.classList.contains('open')));
  /* menüde bir bağlantıya ya da boş bir yere dokununca kapanır */
  document.getElementById('menu').addEventListener('click',e=>{if(e.target.closest('a')||!e.target.closest('a,button'))set(false)});
  hd.querySelector('.top').addEventListener('click',e=>{if(hd.classList.contains('open')&&!e.target.closest('a,button'))set(false)});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&hd.classList.contains('open')){set(false);bg.focus()}});
}

/* Ana sayfa kayan görseller */
const sld=document.querySelector('.slider');
if(sld){
  const S=[...sld.querySelectorAll('.sl')],D=[...sld.querySelectorAll('.sldots button')],pz=sld.querySelector('.slpause');
  const SURE=6500,az=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let i=0,t=null,kalan=SURE,bas=0,durdu=az,elle=az;
  sld.style.setProperty('--sure',SURE+'ms');
  const gercek=s=>s.querySelectorAll('img[data-src]').forEach(im=>{im.sizes=im.dataset.sizes;im.srcset=im.dataset.srcset;im.src=im.dataset.src;im.removeAttribute('data-src')});
  const hepsi=()=>S.forEach(gercek);
  if(document.readyState==='complete')setTimeout(hepsi,300);else addEventListener('load',()=>setTimeout(hepsi,300),{once:true});
  const goster=n=>{
    i=(n+S.length)%S.length;gercek(S[i]);
    S.forEach((s,k)=>{s.classList.toggle('on',k===i);k===i?s.removeAttribute('aria-hidden'):s.setAttribute('aria-hidden','true');s.inert=k!==i});
    D.forEach((d,k)=>{if(k===i){d.setAttribute('aria-current','true');const b=d.querySelector('i');b.style.animation='none';b.offsetWidth;b.style.animation=''}else d.removeAttribute('aria-current')});
    kalan=SURE;zamanla();
  };
  const zamanla=()=>{clearTimeout(t);if(durdu)return;bas=Date.now();t=setTimeout(()=>goster(i+1),kalan)};
  const dur=()=>{if(durdu)return;durdu=true;clearTimeout(t);kalan-=Date.now()-bas;sld.classList.add('dur')};
  const devam=()=>{if(elle||!durdu)return;durdu=false;sld.classList.remove('dur');zamanla()};
  S.forEach((s,k)=>{s.inert=k!==0});
  sld.querySelector('.sol').addEventListener('click',()=>goster(i-1));
  sld.querySelector('.sag').addEventListener('click',()=>goster(i+1));
  D.forEach((d,k)=>d.addEventListener('click',()=>goster(k)));
  const pzYaz=()=>{pz.textContent=elle?'▶':'❚❚';pz.setAttribute('aria-label',elle?'Kaydırmayı başlat':'Kaydırmayı durdur');sld.classList.toggle('sabit',elle)};
  pz.addEventListener('click',()=>{elle=!elle;if(elle){dur()}else{durdu=true;devam()}pzYaz()});
  pzYaz();
  const fare=matchMedia('(hover:hover) and (pointer:fine)');
  sld.addEventListener('mouseenter',()=>{if(fare.matches)dur()});
  sld.addEventListener('mouseleave',()=>{if(fare.matches)devam()});
  sld.addEventListener('focusin',dur);
  sld.addEventListener('focusout',e=>{if(!sld.contains(e.relatedTarget))devam()});
  document.addEventListener('visibilitychange',()=>document.hidden?dur():devam());
  sld.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')goster(i-1);if(e.key==='ArrowRight')goster(i+1)});
  let x0=null,y0=0;
  sld.addEventListener('touchstart',e=>{x0=e.touches[0].clientX;y0=e.touches[0].clientY},{passive:true});
  sld.addEventListener('touchend',e=>{if(x0===null)return;const dx=e.changedTouches[0].clientX-x0,dy=e.changedTouches[0].clientY-y0;x0=null;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy))goster(i+(dx<0?1:-1))});
  if(az)sld.classList.add('dur','sabit');
  zamanla();
}

/* Aşağı kaydırınca üst bant yukarı gizlenir, yukarı kaydırınca geri gelir */
if(hd){
  let sonY=scrollY,biriken=0,bekle=false;
  const kontrol=()=>{
    bekle=false;const y=Math.max(0,scrollY),d=y-sonY;sonY=y;
    const acik=hd.classList.contains('open')||hd.classList.contains('hz')||document.body.classList.contains('arada')||hd.contains(document.activeElement)&&document.activeElement.matches(':focus-visible');
    if(y<hd.offsetHeight+10||acik){hd.classList.remove('gizle');biriken=0;return}
    if(Math.sign(d)!==Math.sign(biriken))biriken=0;
    biriken+=d;
    if(biriken>12)hd.classList.add('gizle');
    else if(biriken<-12)hd.classList.remove('gizle');
  };
  addEventListener('scroll',()=>{if(!bekle){bekle=true;requestAnimationFrame(kontrol)}},{passive:true});
}

/* Hizmetler açılır kanadı */
const hzb=document.querySelector('.hzb'),hzm=document.getElementById('hzm');
if(hd&&hzb&&hzm){
  const burgerModu=()=>bg&&getComputedStyle(bg).display!=='none';
  const hz=o=>{hd.classList.toggle('hz',o);hzb.setAttribute('aria-expanded',o)};
  let t=null;
  hzb.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();clearTimeout(t);hz(!hd.classList.contains('hz'));if(burgerModu()&&hd.classList.contains('hz'))hzm.querySelector('.hzgeri').focus()});
  hzm.querySelector('.hzgeri').addEventListener('click',()=>{hz(false);hzb.focus()});
  hzm.addEventListener('click',e=>{if(e.target.closest('a')){hz(false);if(hd.classList.contains('open'))bg.click()}});
  /* Faresi olan ekranlarda üzerine gelince açılır */
  const fare=matchMedia('(hover:hover) and (pointer:fine)');
  hzb.addEventListener('mouseenter',()=>{if(fare.matches&&!burgerModu()){clearTimeout(t);t=setTimeout(()=>hz(true),120)}});
  hd.addEventListener('mouseleave',()=>{if(fare.matches&&!burgerModu()){clearTimeout(t);t=setTimeout(()=>hz(false),250)}});
  hd.addEventListener('mouseenter',()=>{if(hd.classList.contains('hz'))clearTimeout(t)});
  /* kanattaki boş bir yere dokununca kapanır */
  hzm.addEventListener('click',e=>{if(!e.target.closest('a,button')){hz(false);if(hd.classList.contains('open'))bg.click()}});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&hd.classList.contains('hz')){hz(false);hzb.focus()}});
  /* menü kapanınca kanat da kapansın */
  new MutationObserver(()=>{if(!hd.classList.contains('open')&&burgerModu())hz(false)}).observe(hd,{attributes:true,attributeFilter:['class']});
}

/* Site içi arama */
const ara=document.getElementById('ara'),arab=document.querySelector('.arab');
if(ara&&arab){
  const kok=new URL('../',document.currentScript.src).href;
  const inp=ara.querySelector('input'),lst=ara.querySelector('.aral'),dur=ara.querySelector('.arad'),ono=ara.querySelector('.arao');
  const TR={'ç':'c','ğ':'g','ı':'i','ö':'o','ş':'s','ü':'u','â':'a','î':'i','û':'u'};
  /* harf sayısı korunur: sonuçta eşleşen yeri asıl metinde bulabilmek için */
  const nrm=t=>t.toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g,c=>TR[c]).replace(/[^a-z0-9]/g,' ');
  let veri=null,yuk=null,son=null;
  const yukle=()=>yuk||(yuk=fetch(kok+'assets/ara.json').then(r=>r.json()).then(d=>{veri=d.map(e=>({...e,nt:nrm(e.t),nd:nrm(e.d),nx:nrm(e.x)}))}));
  const kac=t=>t.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const isaretle=(t,ks)=>{const n=nrm(t);const r=[];for(const k of ks){let i=n.indexOf(k);while(i>-1){r.push([i,i+k.length]);i=n.indexOf(k,i+k.length)}}
    r.sort((a,b)=>a[0]-b[0]);let o='',p=0;for(const [a,b] of r){if(a<p)continue;o+=kac(t.slice(p,a))+'<mark>'+kac(t.slice(a,b))+'</mark>';p=b}return o+kac(t.slice(p))};
  const kesit=(e,ks)=>{let t=e.d,n=e.nd;const ilk=ks.map(k=>n.indexOf(k)).filter(i=>i>-1);
    if(!ilk.length&&e.x){const j=ks.map(k=>e.nx.indexOf(k)).filter(i=>i>-1);if(j.length){const m=Math.min(...j),b=Math.max(0,e.x.lastIndexOf(' ',Math.max(0,m-60))+1);t=(b?'…':'')+e.x.slice(b,b+190)+'…'}}
    return isaretle(t,ks)};
  const bul=()=>{
    const q=inp.value.trim();const ks=nrm(q).split(/\s+/).filter(k=>k.length>1||/\d/.test(k));
    ono.hidden=!!q;lst.innerHTML='';
    if(!ks.length){dur.textContent='';return}
    if(!veri){dur.textContent='Yükleniyor…';yukle().then(bul,()=>{dur.textContent='Arama şu an yüklenemedi. Lütfen sayfayı yenileyin.'});return}
    const sonuc=[];
    for(const e of veri){let p=0,tam=true;
      for(const k of ks){const re=new RegExp('(^|\\s)'+k);let s=0;
        if(e.nt.includes(k))s+=re.test(e.nt)?12:8;
        if(e.nd.includes(k))s+=re.test(e.nd)?4:2;
        if(e.nx.includes(k))s+=re.test(e.nx)?2:1;
        if(!s){tam=false;break}p+=s}
      if(tam)sonuc.push([p+(e.k?0:1),e])}
    sonuc.sort((a,b)=>b[0]-a[0]);
    dur.textContent=sonuc.length?`${sonuc.length} sonuç bulundu`:'';
    if(!sonuc.length){lst.innerHTML=`<li class="yok">“${kac(q)}” için sonuç bulamadık. Başka bir kelime deneyebilir ya da bize <a href="${kok}iletisim/">hızlı teklif formundan</a> veya WhatsApp'tan ulaşabilirsiniz.</li>`;return}
    lst.innerHTML=sonuc.slice(0,12).map(([,e])=>`<li><a href="${kok}${e.u}">${e.k?`<small>${e.k}</small>`:''}<b>${isaretle(e.t,ks)}</b><span>${kesit(e,ks)}</span></a></li>`).join('');
  };
  const ac=()=>{son=document.activeElement;if(hd)hd.classList.remove('open','hz');ara.hidden=false;document.body.classList.add('arada');arab.setAttribute('aria-expanded','true');yukle();setTimeout(()=>inp.focus(),30);bul()};
  const kapa=()=>{ara.hidden=true;document.body.classList.remove('arada');arab.setAttribute('aria-expanded','false');if(son)son.focus()};
  arab.setAttribute('aria-expanded','false');
  arab.addEventListener('click',ac);
  ara.querySelector('.arax').addEventListener('click',kapa);
  ara.addEventListener('click',e=>{if(e.target===ara)kapa()});
  inp.addEventListener('input',bul);
  ara.querySelector('form').addEventListener('submit',e=>{e.preventDefault();const a=lst.querySelector('a');if(a)location.href=a.href});
  ono.addEventListener('click',e=>{const b=e.target.closest('button');if(b){inp.value=b.textContent;bul();inp.focus()}});
  lst.addEventListener('click',e=>{const a=e.target.closest('a');if(a&&a.hash&&a.pathname===location.pathname){kapa();setTimeout(acSSS,0)}});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!ara.hidden){kapa();return}
    if(e.key==='/'&&ara.hidden&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)){e.preventDefault();ac()}});
}
/* SSS bağlantısıyla gelinince ilgili soru açık gelsin */
function acSSS(){const d=location.hash&&document.getElementById(decodeURIComponent(location.hash.slice(1)));if(d&&d.tagName==='DETAILS'){d.open=true;d.scrollIntoView({block:'center'})}}
acSSS();addEventListener('hashchange',acSSS);

/* Menü ya da kanat açıkken sayfadaki boşluğa dokunulursa önce menü kapanır; alttaki bağlantı açılmaz */
if(hd){
  let yut=false,zt=null;
  document.addEventListener('pointerdown',e=>{
    if(hd.contains(e.target)||!(hd.classList.contains('open')||hd.classList.contains('hz')))return;
    const b=hd.querySelector('.burger');
    hd.classList.contains('open')&&b?b.click():hd.classList.remove('hz');
    const hb=hd.querySelector('.hzb');if(hb)hb.setAttribute('aria-expanded','false');
    if(e.pointerType==='mouse')return;
    yut=true;clearTimeout(zt);zt=setTimeout(()=>{yut=false},700);
  },true);
  document.addEventListener('click',e=>{if(yut&&!hd.contains(e.target)){e.preventDefault();e.stopPropagation();yut=false}},true);
}

/* Aynı anda tek video: biri başlayınca diğerleri durur */
document.addEventListener('play',e=>{if(e.target.tagName!=='VIDEO')return;for(const v of document.querySelectorAll('video'))if(v!==e.target&&!v.paused)v.pause()},true);

/* Fotoğraf büyütme */
const lb=document.getElementById('lb');
if(lb){
  const lbi=lb.querySelector('img'),lbv=lb.querySelector('video');let list=[],i=0,last=null;
  const durV=()=>{if(lbv&&!lbv.hidden){lbv.pause();lbv.removeAttribute('src');lbv.load();lbv.hidden=true}};
  const show=()=>{const b=list[i],im=b.querySelector("img");
    if(b.dataset.v&&lbv){lbi.hidden=true;lbv.hidden=false;lbv.poster=im.src;lbv.src=b.dataset.v;lbv.setAttribute('aria-label',im.alt);lbv.play().catch(()=>{});lb.setAttribute('aria-label','Video')}
    else{durV();lbi.hidden=false;lbi.src=im.dataset.b||im.currentSrc||im.src;lbi.alt=im.alt;lb.setAttribute('aria-label','Fotoğraf')}};
  document.addEventListener('click',e=>{const b=e.target.closest('[data-k]');if(!b)return;last=b;
    list=[...b.parentElement.querySelectorAll('[data-k]')];i=list.indexOf(b);show();lb.hidden=false;lb.querySelector('.x').focus()});
  const step=d=>{if(list.length<2)return;i=(i+d+list.length)%list.length;show()};
  const close=()=>{durV();lb.hidden=true;if(last)last.focus()};
  lb.querySelector('.x').addEventListener('click',close);
  lb.querySelector('.pv').addEventListener('click',()=>step(-1));
  lb.querySelector('.nx').addEventListener('click',()=>step(1));
  lb.addEventListener('click',e=>{if(e.target===lb)close()});
  document.addEventListener('keydown',e=>{if(lb.hidden)return;if(e.key==='Escape')close();if(e.key==='ArrowLeft')step(-1);if(e.key==='ArrowRight')step(1)});
  let tx=0;lb.addEventListener('touchstart',e=>{tx=e.touches[0].clientX},{passive:true});
  lb.addEventListener('touchend',e=>{if(e.target===lbv)return;const d=e.changedTouches[0].clientX-tx;if(Math.abs(d)>50)step(d<0?1:-1)});
}

/* Galeri: hizmet sekmeleri ve tek mesajla teklif listesi */
const gs=document.querySelector('.gsay');
if(gs){
  gs.classList.add('js');
  const T=[...gs.querySelectorAll('.gt')],P=[...gs.querySelectorAll('.gp')],tw=gs.querySelector('.gtw'),sk=gs.querySelector('.gtabs');
  const bar=gs.querySelector('.gbar'),bn=bar.querySelector(".gbn"),bc=bar.querySelector(".gbc"),wb=bar.querySelector(".gbg");
  const AD={};gs.querySelectorAll('.gsec').forEach(b=>AD[b.dataset.id]=b.dataset.n);
  // sekme çubuğu, görünen üst bandın hemen altına yapışsın
  if(hd){const ust=()=>gs.style.setProperty('--gt',hd.classList.contains('gizle')?'0px':hd.offsetHeight+'px');ust();
    new MutationObserver(ust).observe(hd,{attributes:true,attributeFilter:['class']});addEventListener('resize',ust)}
  // sekme değişince, kullanıcı aşağıdaysa yeni hizmetin başına (sekmelerin hemen altına) gelinir
  const sekmeY=()=>gs.querySelector('.ph').getBoundingClientRect().bottom+scrollY;
  const panelBasi=()=>{const y=sekmeY()-(hd?hd.offsetHeight:0);if(scrollY>y+2)scrollTo({top:y,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})};
  const ac=(id,kaydir)=>{const p=P.find(x=>x.id===id)||P[0];
    P.forEach(x=>x.hidden=x!==p);
    T.forEach(t=>{const on=t.getAttribute('aria-controls')===p.id;t.setAttribute('aria-selected',on);t.tabIndex=on?0:-1;
      if(on)tw.scrollTo({left:t.offsetLeft-(tw.clientWidth-t.offsetWidth)/2,behavior:kaydir?'smooth':'auto'})});
    for(const v of p.querySelectorAll('video'))v.pause();
    if(kaydir)panelBasi();return p};
  const ilk=decodeURIComponent(location.hash.slice(1));
  ac(P.some(p=>p.id===ilk)?ilk:P[0].id,false);
  if(P.some(p=>p.id===ilk))requestAnimationFrame(()=>scrollTo({top:sekmeY()}));
  gs.addEventListener('click',e=>{const a=e.target.closest('a[href^="#"]');if(!a)return;const id=decodeURIComponent(a.getAttribute('href').slice(1));
    if(!P.some(p=>p.id===id))return;e.preventDefault();ac(id,true);history.replaceState(null,'','#'+id)});
  addEventListener('hashchange',()=>{const id=decodeURIComponent(location.hash.slice(1));if(P.some(p=>p.id===id))ac(id,true)});
  tw.addEventListener('keydown',e=>{const n=T.indexOf(document.activeElement);if(n<0)return;
    const k={ArrowRight:1,ArrowLeft:-1}[e.key];if(!k&&e.key!=='Home'&&e.key!=='End')return;e.preventDefault();
    const t=T[e.key==='Home'?0:e.key==='End'?T.length-1:(n+k+T.length)%T.length];t.focus();t.click()});
  // seçilen hizmetler (tarayıcıda saklanır)
  const ANAH='bsTeklifSec';let sec=[];
  try{sec=JSON.parse(localStorage.getItem(ANAH)||'[]').filter(id=>AD[id])}catch(e){}
  const mesaj=()=>'Merhaba, aşağıdaki hizmetler için teklif almak istiyorum:\n\n'+sec.map(id=>'• '+AD[id]+'\n'+bar.dataset.url+'#'+id).join('\n\n')+'\n\nEtkinlik tarihi: \nŞehir / ilçe: ';
  const ciz=()=>{
    gs.querySelectorAll('.gsec').forEach(b=>b.setAttribute('aria-pressed',sec.includes(b.dataset.id)));
    T.forEach(t=>t.classList.toggle('sec',sec.includes(t.getAttribute('aria-controls'))));
    bn.textContent=sec.length;
    bc.innerHTML='';sec.forEach(id=>{const li=document.createElement('li');li.textContent=AD[id];
      const x=document.createElement('button');x.type='button';x.textContent='×';x.dataset.sil=id;x.setAttribute('aria-label',AD[id]+' listeden çıkar');li.append(x);bc.append(li)});
    wb.href='https://wa.me/'+bar.dataset.tel+'?text='+encodeURIComponent(mesaj());
    bar.hidden=!sec.length;document.body.classList.toggle('gsecili',!!sec.length);
    try{localStorage.setItem(ANAH,JSON.stringify(sec))}catch(e){}};
  gs.addEventListener('click',e=>{const b=e.target.closest('.gsec');if(b){const id=b.dataset.id;sec=sec.includes(id)?sec.filter(x=>x!==id):sec.concat(id);ciz();return}
    const x=e.target.closest('[data-sil]');if(x){sec=sec.filter(i=>i!==x.dataset.sil);ciz()}});
  ciz();
}

/* Teklif formu: talebi teklif programına gönderir */
const f=document.getElementById('f');
if(f){
  const WA='905518811150',wa=t=>`https://wa.me/${WA}?text=${encodeURIComponent(t)}`;
  const $=id=>document.getElementById(id),hz=$('hz'),picks=[...hz.querySelectorAll('.pick')];
  const KEYS=['ad','tel','eposta','tur','turx','tarih','saat','sehir','ilce','ilcex','not'];
  const ILCE=JSON.parse($('ilce').dataset.ilce||'{}');
  const kanal=()=>(f.querySelector('input[name=kanal]:checked')||{}).value||'eposta';
  const fmt=d=>{if(!d)return'';const[y,m,g]=d.split('-');return`${g}.${m}.${y}`};
  const secili=()=>picks.filter(p=>p.querySelector('.pk input').checked&&!p.classList.contains('off')).map(p=>({
    id:p.dataset.sid,ad:p.querySelector('.pk span').textContent,kadro:p.querySelector('[data-k]').value,
    sure:+p.querySelector('[data-s]').value,sureAd:p.querySelector('[data-s]').selectedOptions[0].textContent}));
  const ilceDoldur=()=>{const c=$('sehir').value,sel=$('ilce'),eski=sel.value,diger=c==='Diğer';
    $('ilcew').hidden=diger;$('ilcexw').hidden=!diger;
    const L=ILCE[c]||[];sel.innerHTML='';
    const o0=document.createElement('option');o0.value='';o0.textContent=c?'İlçe seçin':'Önce şehri seçin';sel.appendChild(o0);
    for(const x of L){const o=document.createElement('option');o.textContent=x;sel.appendChild(o)}
    sel.value=L.includes(eski)?eski:''};
  const sehirUygula=()=>{const c=$('sehir').value;for(const p of picks){const off=!!c&&c!=='Diğer'&&!p.dataset.cities.split('|').includes(c);
    p.classList.toggle('off',off);const cb=p.querySelector('.pk input');cb.disabled=off;p.querySelector('.po').hidden=off||!cb.checked}ilceDoldur()};
  const turUygula=()=>{$('turxw').hidden=$('tur').value!=='__x'};
  const kanalUygula=()=>{$('epw').hidden=kanal()!=='eposta'};
  const kaydet=()=>{try{const o={kanal:kanal(),hz:picks.map(p=>({c:p.querySelector('.pk input').checked,k:p.querySelector('[data-k]').value,s:p.querySelector('[data-s]').value}))};
    for(const k of KEYS)o[k]=$(k).value;localStorage.setItem('bs-talep',JSON.stringify(o))}catch(e){}};
  try{const o=JSON.parse(localStorage.getItem('bs-talep')||'null');if(o){for(const k of KEYS)if(o[k]&&k!=='ilce')$(k).value=o[k];
    ilceDoldur();if(o.ilce)$('ilce').value=o.ilce;
    const r=f.querySelector(`input[name=kanal][value="${o.kanal}"]`);if(r)r.checked=true;
    (o.hz||[]).forEach((x,i)=>{const p=picks[i];if(!p)return;p.querySelector('.pk input').checked=!!x.c;p.querySelector('[data-k]').value=x.k;p.querySelector('[data-s]').value=x.s;p.querySelector('.po').hidden=!x.c})}}catch(e){}
  const q=new URLSearchParams(location.search).get('hizmet');
  if(q){const p=picks.find(x=>x.dataset.sid===q);if(p){p.querySelector('.pk input').checked=true;p.querySelector('.po').hidden=false}}
  hz.addEventListener('change',e=>{const p=e.target.closest('.pick');if(p&&e.target.matches('.pk input'))p.querySelector('.po').hidden=!e.target.checked});
  $('sehir').addEventListener('change',sehirUygula);
  $('tur').addEventListener('change',turUygula);
  $('kanal').addEventListener('change',kanalUygula);
  f.addEventListener('input',kaydet);f.addEventListener('change',kaydet);
  sehirUygula();turUygula();kanalUygula();

  /* Zorunlu alanların altındaki kırmızı uyarılar */
  const uyar=(key,el,on)=>{const m=f.querySelector(`.req[data-for="${key}"]`);if(m)m.hidden=!on;if(el)el.classList.toggle('bad',on)};
  const ALAN={tur:()=>$('tur').value==='__x'?$('turx'):$('tur'),tarih:()=>$('tarih'),sehir:()=>$('sehir'),ilce:()=>$('sehir').value==='Diğer'?$('ilcex'):$('ilce')};
  const IKI={tur:['tur','turx'],tarih:['tarih'],sehir:['sehir'],ilce:['ilce','ilcex']};
  const temizle=()=>{for(const k in ALAN)if(ALAN[k]().value.trim()){uyar(k,null,false);for(const id of IKI[k])$(id).classList.remove('bad')}};
  f.addEventListener('change',temizle);f.addEventListener('input',temizle);

  const metin=d=>{const L=['Merhaba, etkinliğim için teklif almak istiyorum.','Ad: '+d.ad,'Telefon: '+d.tel,'Etkinlik: '+d.tur,'Tarih: '+fmt(d.tarih)+(d.saat?' '+d.saat:''),
    'Yer: '+[d.yer,d.sehir].filter(Boolean).join(', ')];
    for(const h of d.hizmetler)L.push('• '+h.ad+': '+h.kadro+' – '+h.sureAd);
    if(d.not)L.push('Not: '+d.not);return L.join('\n')};
  const hata=t=>{const e=$('hata');e.textContent=t;e.hidden=!t;if(t)e.scrollIntoView({block:'center'})};
  const bitti=(html)=>{f.hidden=true;const t=$('tamam');t.innerHTML=html;t.hidden=false;t.focus();t.scrollIntoView({block:'start'})};
  const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  f.addEventListener('submit',async e=>{
    e.preventDefault();hata('');
    const v={};for(const k of KEYS)v[k]=$(k).value.trim();
    const d={kanal:kanal(),hizmetler:secili(),web:$('web').value,ad:v.ad,tel:v.tel,eposta:v.eposta,tarih:v.tarih,saat:v.saat,sehir:v.sehir,not:v.not,
      tur:v.tur==='__x'?v.turx:v.tur,yer:v.sehir==='Diğer'?v.ilcex:v.ilce};
    const tel=d.tel.replace(/\D/g,'');
    if(!d.ad)return hata('Lütfen adınızı yazın.');
    if(tel.length<10)return hata('Lütfen WhatsApp numaranızı yazın.');
    const eksik=[['tur',!d.tur],['tarih',!d.tarih],['sehir',!d.sehir],['ilce',!d.yer]].filter(x=>{uyar(x[0],ALAN[x[0]](),x[1]);return x[1]});
    if(eksik.length){const ilk=ALAN[eksik[0][0]]();hata('Etkinlik türü, tarih, şehir ve ilçe seçilmeden teklif oluşturulamaz. Lütfen kırmızı işaretli alanları doldurun.');
      ilk.scrollIntoView({block:'center'});ilk.focus({preventScroll:true});return}
    if(d.tarih<new Date().toISOString().slice(0,10)){uyar('tarih',$('tarih'),true);return hata('Etkinlik tarihi geçmiş bir gün olamaz.')}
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

/* Seçim kutucukları: :has() tanımayan eski tarayıcılarda da seçili olan renkli görünsün */
const cipGuncelle=k=>k.querySelectorAll('label').forEach(l=>{const i=l.querySelector('input');if(i)l.classList.toggle('sec',i.checked)});
document.querySelectorAll('.chips').forEach(cipGuncelle);
document.addEventListener('change',e=>{const k=e.target.closest&&e.target.closest('.chips');if(k)cipGuncelle(k)});

// Telefon "Ara" düğmesi: kaydırınca küçülsün; ilk ekranda ve form doldururken gizlensin
(()=>{const f=document.querySelector('.fcall');if(!f)return;const B=document.body;
 const sl=document.querySelector('.slider');let slGor=false;
 if(sl&&'IntersectionObserver'in window)new IntersectionObserver(e=>{slGor=e[0].intersectionRatio>.35;g()},{threshold:[0,.35,1]}).observe(sl);
 let odak=false;
 document.addEventListener('focusin',e=>{if(e.target.matches('input:not([type=checkbox]):not([type=radio]),select,textarea')){odak=true;g()}});
 document.addEventListener('focusout',()=>{odak=false;setTimeout(g,50)});
 function g(){B.classList.toggle('fgizli',slGor||odak);B.classList.toggle('fkucuk',scrollY>300)}
 addEventListener('scroll',g,{passive:true});g()})();
