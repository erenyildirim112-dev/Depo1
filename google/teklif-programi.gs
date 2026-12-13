/**
 * Bando Show & Zaffe Show — otomatik teklif programı (Google Apps Script)
 *
 * Bu kod bir Google E-Tablosuna bağlı çalışır. Fiyatlar, ayarlar ve gelen talepler
 * o tablodadır; bu dosyada fiyat ya da kişisel bilgi yoktur.
 *
 *  - "Fiyatlar" sayfası: her kadro + süre için şehir şehir fiyat (yol ücreti dahil).
 *    Boş hücre = o şehirde otomatik fiyat yok; talep size "elle teklif" olarak gelir.
 *  - "Ayarlar" sayfası: bildirim e-postası, WhatsApp numarası, kapora, metinler.
 *  - "Talepler" sayfası: gelen her talep ve gönderilen teklif buraya yazılır.
 *
 * Kurulum: KURULUM.md dosyasına bakın. İlk kez "kurulum" işlevini çalıştırın.
 */

const S_FIYAT = 'Fiyatlar', S_AYAR = 'Ayarlar', S_TALEP = 'Talepler';
const SEHIRLER = ['İstanbul', 'Ankara', 'İzmir', 'Bursa', 'Kocaeli', 'Sakarya', 'Tekirdağ', 'Yalova', 'Manisa'];

// Sitedeki hizmet kimlikleri ve adları (build.py ile aynı)
const HIZMET = {
  'gelin-alma-bandosu': 'Gelin Alma Bandosu', 'dugun-bandosu': 'Düğün Bandosu',
  'bando-ekibi': 'Kurumsal Etkinlikler İçin Bando Ekibi',
  'interaktif-orkestra': 'İnteraktif Orkestra', 'zaffe-davul-sov': 'Zaffe Davul Şov', 'duo-trio': 'Duo ve Trio Ekibi',
  'dj': 'DJ', 'saksafon-performansi': "Saksafon Performansı (DJ'inize eşlik olarak)",
  'perkusyon-performansi': "Perküsyon Performansı (DJ'inize eşlik olarak)",
  'davul-zurna': 'Davul Zurna Ekibi', 'zeybek': 'Zeybek Ekibi', 'horon': 'Horon Ekibi'
};
// Fiyatlar sayfasında hizmetin eski adı kaldıysa o da tanınır
const ESKI_AD = { 'bando-ekibi': 'Bando Ekibi', 'zeybek': 'Zeybek', 'horon': 'Horon', 'duo-trio': 'Duo / Trio Ekibi', 'davul-zurna': 'Davul Zurna' };
// Yeni eklenen hizmetlerin Fiyatlar sayfasındaki satırları: [hizmet, kadro, dk, süre adı]
const YENI_SATIRLAR = ['saksafon-performansi', 'perkusyon-performansi'].reduce((a, id) =>
  a.concat([[60, '1 saat']]
    .map(x => [id, id === 'saksafon-performansi' ? 'Saksafon' : 'Perküsyon', x[0], x[1]])), []);

const ACIKLAMA = {
  'gelin-alma-bandosu': 'Repertuvar: Sevilen Türkçe şarkılar, oyun havaları, Ankara ve Roman havaları, halaylar, latin ezgileri.\n\nProgram akışı:\n• Gelin evi önünde damat bey karşılanır, damat tarafı ile eğlence yapılır.\n• Damat bey gelin evine müziklerle uğurlanır ve çift birlikte çıkışta müziklerle karşılanır.\n• Hep birlikte kapı önünde eğlence yapılır, ardından müziklerle uğurlanır.',
  'dugun-bandosu': 'Repertuvar: Sevilen Türkçe şarkılar, oyun havaları, Ankara ve Roman havaları, halaylar ve latin ezgileri.\n\nSaksafon, trompet, davul ve trampet gibi canlı enstrümanlarla düğün girişi, karşılama ve eğlence akışına eşlik eden bando ekibi.',
  'bando-ekibi': 'Repertuvar: Sevilen Türkçe şarkılar, oyun havaları, Ankara ve Roman havaları, halaylar ve latin ezgileri.\n\nKarşılama, kurumsal etkinlik ve açık hava organizasyonlarına uygun, hareketli ve gezici bando ekibi.',
  'interaktif-orkestra': 'Repertuvar: Türkçe pop, yabancı hit parçalar, oyun havaları ve halaylar.\n\nSolist eşliğinde saksafon, trompet ve perküsyonlu (7 kişilik kadroda gitarlı) canlı orkestra. Davetlilerin eşlik ettiği, yüksek enerjili ve interaktif bir sahne sunumudur.',
  'zaffe-davul-sov': 'Işıklı davullarla ritim, ışık ve hareketin birleştiği görsel zaffe şovu. Gelin ve damadın girişinde özel bir karşılama sunar. Darbukalı seçenekte ritme ek bir renk katılır.',
  'duo-trio': 'Çello, keman ve yan flüt ile sunulan zarif canlı müzik. Nikâh, nişan, kokteyl ve kurumsal davet gibi sakin ve şık ortamlara uygundur.',
  'dj': 'Etkinliğin akışına göre hazırlanan, dans ve eğlenceyi canlı tutan profesyonel DJ performansı. Saksafon veya perküsyon eşlikli seçeneklerle sahne enerjisi artırılır.',
  'davul-zurna': 'Geleneksel davul ve zurna ile karşılama, yürüyüş ve oyun anlarına eşlik eden canlı sunum.',
  'saksafon-performansi': "Etkinliğinizdeki DJ'in çaldığı müziğe canlı saksafonla eşlik eden performans; dans anlarının enerjisini yükseltir.",
  'perkusyon-performansi': "Etkinliğinizdeki DJ'in çaldığı müziğe canlı perküsyonla eşlik eden ritim performansı; dans pistini hareketlendirir.",
  'zeybek': 'Zeybek ekibi, etkinliğe yöresel ve görsel bir sahne sunumu getirir.',
  'horon': 'Horon ekibi, hareketli ve katılımı yüksek bir halk oyunu gösterisiyle etkinliğe enerji katar.'
};

// FiyatVerisi dosyasında ACIKLAMA_OZEL varsa hizmet açıklamaları oradan alınır
function aciklama_(id) {
  return (typeof ACIKLAMA_OZEL !== 'undefined' && ACIKLAMA_OZEL[id]) || ACIKLAMA[id];
}

const AYAR_VARSAYILAN = [
  ['Otomatik gönderim', 'Evet', 'Hayır yazarsanız müşteriye teklif gitmez; tüm talepler size elle teklif için gelir.'],
  ['Bildirim e-postası', '', 'Yeni talep bildirimleri bu adrese gelir.'],
  ['WhatsApp numarası', '905518811150', 'Müşterinin size yazacağı numara (90 ile başlayan, boşluksuz).'],
  ['Gönderen adı', 'Bando Show & Zaffe Show', 'E-postalarda görünen gönderen adı.'],
  ['Kapora (₺)', 2000, 'Teklifte yazan kapora tutarı.'],
  ['Kapora, orkestra varsa (₺)', 5000, 'Talepte İnteraktif Orkestra varsa bu kapora kullanılır.'],
  ['Teklif geçerlilik (gün)', 15, 'Teklifin kaç gün geçerli olduğu.'],
  ['Kişi başı günlük talep sınırı', 3, 'Aynı telefon ya da e-postadan 24 saatte en fazla bu kadar otomatik teklif gider.'],
  ['Önemli bilgiler',
   'Fiyatlarımıza ekibimizin ulaşımı dahildir.\n' +
   'Fiyatlarımıza KDV ve stopaj dahil değildir.\n' +
   'Ses ve ışık sistemi mekana aittir. İstenirse ekstra ücretle temin edilebilir.\n' +
   'Ön ödemesi (kapora) alınmayan işlerde rezervasyon yapılmamaktadır. Kapora iadesi yapılmamaktadır.\n' +
   'Rezervasyon için {kapora} kapora Havale/EFT ile alınır.\n' +
   'Bu teklif {gecerlilik} tarihine kadar geçerlidir.',
   'Her satır teklifte ayrı madde olur. {kapora} ve {gecerlilik} kendiliğinden dolar.'],
  ['Rezervasyon notu',
   'Bu teklif bilgilendirme amaçlıdır. Kesin rezervasyon için WhatsApp\'tan bizimle iletişime geçmeniz gerekir. ' +
   'Tarih uygunluğunu onayladıktan sonra rezervasyonunuz kapora ödemesiyle kesinleşir.',
   'Teklifin sonunda vurgulu görünür.'],
  ['Özel istek notu', 'Özel istekleriniz ayrıca değerlendirilecek; gerekirse teklifinizi güncelleyerek size ulaşacağız.',
   'Müşteri özel istek yazdıysa teklife eklenir.']
];

// --------------------------------------------------------------------- tablo
// Program bir tabloya bağlı açıldıysa o tabloyu, script.google.com'dan ayrı açıldıysa
// kurulumda kendi oluşturduğu "Bando Show Teklif Sistemi" tablosunu kullanır.
function tablo_() {
  const bagli = SpreadsheetApp.getActive();
  if (bagli) return bagli;
  const p = PropertiesService.getScriptProperties(), id = p.getProperty('TABLO_ID');
  if (id) return SpreadsheetApp.openById(id);
  const yeni = SpreadsheetApp.create('Bando Show Teklif Sistemi');
  p.setProperty('TABLO_ID', yeni.getId());
  return yeni;
}

// --------------------------------------------------------------------- kurulum
function kurulum() {
  const ss = tablo_();
  let a = ss.getSheetByName(S_AYAR);
  if (!a) {
    a = ss.insertSheet(S_AYAR);
    a.getRange(1, 1, 1, 3).setValues([['Ayar', 'Değer', 'Açıklama']]).setFontWeight('bold');
    a.getRange(2, 1, AYAR_VARSAYILAN.length, 3).setValues(AYAR_VARSAYILAN);
    a.getRange('B3').setValue(Session.getActiveUser().getEmail() || '');
    a.setColumnWidth(1, 220); a.setColumnWidth(2, 420); a.setColumnWidth(3, 420);
    a.getRange('B:C').setWrap(true); a.setFrozenRows(1);
  }
  let f = ss.getSheetByName(S_FIYAT);
  if (!f) {
    f = ss.insertSheet(S_FIYAT);
    f.getRange(1, 1, 1, 4 + SEHIRLER.length).setValues([['Hizmet', 'Kadro', 'Süre (dk)', 'Süre'].concat(SEHIRLER)]).setFontWeight('bold');
    f.setFrozenRows(1); f.setFrozenColumns(2); f.setColumnWidth(2, 360);
    if (typeof FIYAT_VERISI !== 'undefined') fiyatlariYukle_(f, FIYAT_VERISI);
  }
  let t = ss.getSheetByName(S_TALEP);
  if (!t) {
    t = ss.insertSheet(S_TALEP);
    t.getRange(1, 1, 1, 17).setValues([['No', 'Zaman', 'Durum', 'Kanal', 'Ad', 'Telefon', 'E-posta', 'Etkinlik', 'Tarih', 'Saat',
      'Şehir', 'Mekan', 'Hizmetler', 'Özel istek', 'Toplam (₺)', 'Kapora (₺)', 'Teklif metni']]).setFontWeight('bold');
    t.setFrozenRows(1);
  }
  const ilk = ss.getSheetByName('Sayfa1') || ss.getSheetByName('Sheet1');
  if (ilk && ss.getSheets().length > 1 && ilk.getLastRow() === 0) ss.deleteSheet(ilk);
  console.log('Kurulum tamam. Tablo: ' + ss.getUrl());
  return 'Kurulum tamam.';
}

// FIYAT_VERISI ayrı bir dosyada gelir: [[hizmetKimliği, kadro, süreDk, süreAdı, {şehir: fiyat}], ...]
function fiyatlariYukle_(sh, veri) {
  const rows = veri.map(r => [HIZMET[r[0]] || r[0], r[1], r[2], r[3]].concat(SEHIRLER.map(c => r[4][c] || '')));
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).clearContent();
  sh.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
  sh.getRange(2, 5, rows.length, SEHIRLER.length).setNumberFormat('#,##0"₺"');
}

/** Fiyat verisi dosyası değiştiyse Fiyatlar sayfasını yeniden doldurur (eski fiyatlar silinir). */
function fiyatlariYenidenYukle() {
  fiyatlariYukle_(tablo_().getSheetByName(S_FIYAT), FIYAT_VERISI);
}

/**
 * Fiyatlar sayfasını yeni hizmet adlarına göre günceller (fiyatlar silinmez):
 * eski adları yenileriyle değiştirir, yeni hizmetlerin satırlarını boş fiyatla ekler.
 */
function fiyatTablosunuGuncelle() {
  const sh = tablo_().getSheetByName(S_FIYAT);
  const v = sh.getDataRange().getValues();
  let degisen = 0;
  for (let i = 1; i < v.length; i++) {
    for (const id in ESKI_AD) if (String(v[i][0]).trim() === ESKI_AD[id]) { sh.getRange(i + 1, 1).setValue(HIZMET[id]); degisen++; }
  }
  const var_ = v.slice(1).map(r => String(r[0]).trim() + '|' + String(r[1]).trim() + '|' + r[2]);
  const ekle = YENI_SATIRLAR.filter(r => var_.indexOf(HIZMET[r[0]] + '|' + r[1] + '|' + r[2]) < 0)
    .map(r => [HIZMET[r[0]], r[1], r[2], r[3]].concat(new Array(sh.getLastColumn() - 4).fill('')));
  if (ekle.length) {
    const bas = sh.getLastRow() + 1;
    sh.getRange(bas, 1, ekle.length, ekle[0].length).setValues(ekle);
    sh.getRange(bas, 5, ekle.length, sh.getLastColumn() - 4).setNumberFormat('#,##0"₺"');
  }
  console.log('Fiyatlar güncellendi: ' + degisen + ' ad değişti, ' + ekle.length + ' yeni satır eklendi.');
}

// --------------------------------------------------------------------- web uygulaması
function yerMetni_(d) {
  const y = String(d.yer || '').trim(), c = String(d.sehir || '').trim();
  if (!y) return c;
  if (!c || y.toLocaleLowerCase('tr').indexOf(c.toLocaleLowerCase('tr')) >= 0) return y;
  return y + ', ' + c;
}

function doGet() {
  return ContentService.createTextOutput('Bando Show teklif programı çalışıyor.');
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (d.web) return cevap_({ ok: true, mesaj: 'Talebiniz alındı.' }); // bot tuzağı
    const kontrol = dogrula_(d);
    if (kontrol) return cevap_({ ok: false, hata: kontrol });

    const ayar = ayarlar_();
    const no = talepNo_();
    const sinirAsildi = sinir_(d, ayar);
    const h = hesapla_(d, ayar);
    const otomatik = ayar['Otomatik gönderim'] !== 'Hayır' && !h.eksik.length && !sinirAsildi;
    const teklif = teklifMetni_(d, h, ayar, no);
    let durum;

    if (otomatik && d.kanal === 'eposta') {
      MailApp.sendEmail({
        to: d.eposta, name: ayar['Gönderen adı'], replyTo: ayar['Bildirim e-postası'] || undefined,
        subject: 'Etkinlik teklifiniz (' + no + ') – ' + ayar['Gönderen adı'],
        body: teklif, htmlBody: teklifHtml_(d, h, ayar, no)
      });
      durum = 'Teklif e-postayla gönderildi';
    } else if (otomatik) {
      durum = 'WhatsApp: gönderim bekliyor';
    } else {
      durum = sinirAsildi ? 'Elle teklif (talep sınırı)' : (h.eksik.length ? 'Elle teklif (fiyat yok)' : 'Elle teklif (otomatik kapalı)');
      if (d.kanal === 'eposta') {
        MailApp.sendEmail({
          to: d.eposta, name: ayar['Gönderen adı'], replyTo: ayar['Bildirim e-postası'] || undefined,
          subject: 'Talebiniz alındı (' + no + ') – ' + ayar['Gönderen adı'],
          body: 'Sayın ' + d.ad + ',\n\nEtkinlik talebiniz bize ulaştı. Teklifiniz hazırlanıp en kısa sürede size iletilecek.\n\nTalep no: ' + no +
            '\n\nSorularınız için WhatsApp: https://wa.me/' + ayar['WhatsApp numarası'] + '\n\nSaygılarımızla,\n' + ayar['Gönderen adı']
        });
      }
    }

    kaydet_(no, durum, d, h, teklif);
    bildir_(no, durum, d, h, teklif, ayar);

    let mesaj;
    if (otomatik && d.kanal === 'eposta') mesaj = 'Teklifiniz ' + d.eposta + ' adresine gönderildi. Birkaç dakika içinde gelmezse istenmeyen (spam) klasörüne de bakın.';
    else if (d.kanal === 'whatsapp') mesaj = 'Teklifiniz hazırlanıyor ve en kısa sürede ' + d.tel + ' numaralı WhatsApp\'ınıza gönderilecek.';
    else mesaj = 'Teklifiniz hazırlanıp en kısa sürede ' + d.eposta + ' adresine gönderilecek.';
    return cevap_({ ok: true, no: no, mesaj: mesaj });
  } catch (err) {
    console.error(err);
    return cevap_({ ok: false, hata: 'Talebiniz şu an işlenemedi.' });
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

function cevap_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function dogrula_(d) {
  const s = v => typeof v === 'string' ? v.trim() : '';
  ['ad', 'tel', 'eposta', 'tur', 'tarih', 'saat', 'sehir', 'yer', 'not', 'kanal'].forEach(k => d[k] = s(d[k]).slice(0, k === 'not' ? 1500 : 150));
  if (!d.ad) return 'Ad eksik.';
  if (d.tel.replace(/\D/g, '').length < 10) return 'Telefon numarası eksik.';
  if (['eposta', 'whatsapp'].indexOf(d.kanal) < 0) return 'Gönderim kanalı seçilmemiş.';
  if (d.kanal === 'eposta' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.eposta)) return 'E-posta adresi geçersiz.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.tarih)) return 'Tarih eksik.';
  if (!d.tur) return 'Etkinlik türü eksik.';
  if (!d.sehir) return 'Şehir eksik.';
  if (!d.yer) return 'İlçe seçilmeden teklif oluşturulamaz.';
  if (!Array.isArray(d.hizmetler) || !d.hizmetler.length || d.hizmetler.length > 12) return 'Hizmet seçilmemiş.';
  d.hizmetler = d.hizmetler.map(x => ({ id: s(x.id), kadro: s(x.kadro).slice(0, 150), sure: Math.round(+x.sure) || 0 }))
    .filter(x => HIZMET[x.id]);
  if (!d.hizmetler.length) return 'Hizmet seçilmemiş.';
  return '';
}

function ayarlar_() {
  const v = tablo_().getSheetByName(S_AYAR).getDataRange().getValues();
  const o = {};
  v.slice(1).forEach(r => { if (r[0]) o[String(r[0]).trim()] = typeof r[1] === 'string' ? r[1].trim() : r[1]; });
  o['WhatsApp numarası'] = String(o['WhatsApp numarası'] || '').replace(/\D/g, '');
  return o;
}

function talepNo_() {
  const z = Utilities.formatDate(new Date(), 'Europe/Istanbul', 'yyMMdd');
  const t = tablo_().getSheetByName(S_TALEP);
  return 'BS-' + z + '-' + String(t.getLastRow()).padStart(3, '0');
}

function sinir_(d, ayar) {
  const n = +ayar['Kişi başı günlük talep sınırı'] || 3;
  const t = tablo_().getSheetByName(S_TALEP);
  if (t.getLastRow() < 2) return false;
  const bas = Math.max(2, t.getLastRow() - 300);
  const v = t.getRange(bas, 2, t.getLastRow() - bas + 1, 6).getValues(); // Zaman..E-posta
  const gun = Date.now() - 864e5, tel = d.tel.replace(/\D/g, '').slice(-10), ep = d.eposta.toLowerCase();
  const say = v.filter(r => new Date(r[0]).getTime() > gun &&
    (String(r[4]).replace(/\D/g, '').slice(-10) === tel || (ep && String(r[5]).toLowerCase() === ep))).length;
  return say >= n;
}

function hesapla_(d, ayar) {
  const v = tablo_().getSheetByName(S_FIYAT).getDataRange().getValues();
  const bas = v[0].map(x => String(x).trim()), col = bas.indexOf(d.sehir);
  const satirlar = [], eksik = [];
  d.hizmetler.forEach(x => {
    const ad = HIZMET[x.id];
    const adlar = [ad, ESKI_AD[x.id]].filter(Boolean).map(norm_);
    const r = v.find(r => adlar.indexOf(norm_(r[0])) >= 0 && norm_(r[1]) === norm_(x.kadro) && +r[2] === x.sure);
    const fiyat = r && col >= 0 ? sayi_(r[col]) : 0;
    const sureAd = r ? String(r[3]) : (x.sure >= 60 && x.sure % 60 === 0 ? (x.sure / 60) + ' saat' : x.sure + ' dakika');
    if (fiyat > 0) satirlar.push({ id: x.id, ad: ad, kadro: x.kadro, sureAd: sureAd, fiyat: fiyat });
    else eksik.push({ id: x.id, ad: ad, kadro: x.kadro, sureAd: sureAd,
      neden: col < 0 ? 'Fiyatlar sayfasında "' + d.sehir + '" sütunu yok' :
        !r ? 'Fiyatlar sayfasında bu hizmet/kadro/süre satırı bulunamadı' :
        '"' + d.sehir + '" sütunundaki hücre boş ya da sayı değil (' + (r[col] === '' ? 'boş' : String(r[col])) + ')' });
  });
  const toplam = satirlar.reduce((a, x) => a + x.fiyat, 0);
  const ork = d.hizmetler.some(x => x.id === 'interaktif-orkestra');
  const kap = +(ork ? ayar['Kapora, orkestra varsa (₺)'] : ayar['Kapora (₺)']) || 0;
  const kapora = eksik.length ? kap : Math.min(toplam, kap);
  return { satirlar: satirlar, eksik: eksik, toplam: toplam, kapora: kapora };
}

// Karşılaştırma için metni sadeleştirir (büyük/küçük harf, kesme işareti, fazla boşluk)
function norm_(x) {
  return String(x == null ? '' : x).replace(/[’‘`´]/g, "'").replace(/\s+/g, ' ').trim().toLocaleLowerCase('tr');
}
// "20.000", "20000 ₺" gibi yazılmış fiyatları da sayıya çevirir
function sayi_(x) {
  if (typeof x === 'number') return x;
  const t = String(x || '').replace(/[^\d]/g, '');
  return t ? +t : 0;
}

const TL = n => Math.round(n).toLocaleString('tr-TR') + '₺';
const GUNLER = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const TARIH = s => {
  const [y, m, g] = s.split('-').map(Number), t = new Date(Date.UTC(y, m - 1, g, 12));
  return String(g).padStart(2, '0') + '.' + String(m).padStart(2, '0') + '.' + y + ' ' + GUNLER[t.getUTCDay()];
};
function gecerlilik_(ayar) {
  const g = new Date(Date.now() + (+ayar['Teklif geçerlilik (gün)'] || 15) * 864e5);
  return Utilities.formatDate(g, 'Europe/Istanbul', 'dd.MM.yyyy');
}
function bilgiler_(h, ayar, wa) {
  return String(ayar['Önemli bilgiler'] || '').split('\n').map(x => x.trim()).filter(Boolean)
    .map(x => x.replace('{kapora}', wa ? '*' + TL(h.kapora) + '*' : TL(h.kapora)).replace('{gecerlilik}', gecerlilik_(ayar)));
}

function teklifMetni_(d, h, ayar, no) {
  const bar = '━━━━━━━━━━━━━━';
  let s = '🎶 *' + ayar['Gönderen adı'] + '*\n*ETKİNLİK TEKLİFİ*  (' + no + ')\n' + bar + '\n\n';
  s += 'Sayın ' + d.ad + ',\n\nEtkinliğiniz için hazırladığımız teklifi bilgilerinize sunarız.\n\n';
  s += '🎤 *Etkinlik:* ' + d.tur + '\n📅 *Tarih:* ' + TARIH(d.tarih) + '\n';
  if (d.saat) s += '🕒 *Saat:* ' + d.saat + '\n';
  s += '📍 *Yer:* ' + yerMetni_(d) + '\n';
  const ids = [];
  h.satirlar.concat(h.eksik).forEach(x => { if (ids.indexOf(x.id) < 0) ids.push(x.id); });
  ids.forEach(id => { s += '\nℹ️ *' + HIZMET[id] + ' hakkında*\n' + aciklama_(id) + '\n'; });
  const bos = '………₺', tam = !h.eksik.length, k = x => '*' + x + '*';
  s += '\n*Teklif*\n' + h.satirlar.map(x => '▪️ ' + x.ad + ' – ' + x.kadro + ' – ' + x.sureAd + ': *' + TL(x.fiyat) + '*')
    .concat(h.eksik.map(x => '▪️ ' + x.ad + ' – ' + x.kadro + ' – ' + x.sureAd + ': *' + bos + '*')).join('\n\n') + '\n';
  if (h.satirlar.length + h.eksik.length > 1) s += '\n💰 ' + k('Toplam: ' + (tam ? TL(h.toplam) : bos));
  s += '\n✅ ' + k('Kapora: ' + (tam || h.kapora ? TL(h.kapora) : bos)) + '\n🧾 ' + k('Kalan ödeme: ' + (tam ? TL(h.toplam - h.kapora) : bos)) + '\n' + bar + '\n\n';
  if (d.not) s += '📝 *Özel istekleriniz:* ' + d.not + '\n' + (ayar['Özel istek notu'] || '') + '\n\n';
  s += '*Önemli bilgiler*\n' + bilgiler_(h, ayar, true).map(x => '• ' + x).join('\n') + '\n\n';
  s += '📲 *' + (ayar['Rezervasyon notu'] || '') + '*\nWhatsApp: https://wa.me/' + ayar['WhatsApp numarası'] + '\n\n';
  s += 'Bilgilerinize sunar, güzel bir etkinlik dileriz.\n\nSaygılarımızla,\n*' + ayar['Gönderen adı'] + '*';
  return s;
}

function teklifHtml_(d, h, ayar, no) {
  const e = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const br = x => e(x).replace(/\n/g, '<br>');
  const wa = 'https://wa.me/' + ayar['WhatsApp numarası'] + '?text=' + encodeURIComponent('Merhaba, ' + no + ' numaralı teklifim için rezervasyon yapmak istiyorum.');
  const ids = [];
  h.satirlar.forEach(x => { if (ids.indexOf(x.id) < 0) ids.push(x.id); });
  const satir = (a, b, kalin) => '<tr><td style="padding:8px 0;border-top:1px solid #eadfd6">' + a + '</td><td style="padding:8px 0;border-top:1px solid #eadfd6;text-align:right;white-space:nowrap' + (kalin ? ';font-weight:700' : '') + '">' + b + '</td></tr>';
  let tablo = h.satirlar.map(x => satir('<b>' + e(x.ad) + '</b><br><span style="color:#5e4e51">' + e(x.kadro) + ' · ' + e(x.sureAd) + '</span>', TL(x.fiyat), true)).join('');
  if (h.satirlar.length > 1) tablo += satir('<b>Toplam</b>', TL(h.toplam), true);
  tablo += satir('Kapora', TL(h.kapora)) + satir('Kalan ödeme', TL(h.toplam - h.kapora));
  return '<div style="background:#f7f0ec;padding:16px;font-family:Arial,Helvetica,sans-serif;color:#1b1214">' +
    '<div style="max-width:600px;margin:0 auto;background:#fff;border-radius:14px;overflow:hidden">' +
    '<div style="background:#a8102a;color:#fff;padding:22px 24px;border-bottom:4px solid #f0bd3c">' +
    '<div style="font-size:22px;font-weight:700;letter-spacing:.5px">' + e(String(ayar['Gönderen adı']).toLocaleUpperCase('tr')) + '</div>' +
    '<div style="opacity:.9;margin-top:4px">Etkinlik teklifi · ' + e(no) + '</div></div>' +
    '<div style="padding:22px 24px;font-size:15px;line-height:1.55">' +
    '<p>Sayın ' + e(d.ad) + ',</p><p>Etkinliğiniz için hazırladığımız teklifi bilgilerinize sunarız.</p>' +
    '<table style="width:100%;border-collapse:collapse;background:#f7f0ec;border-radius:10px;margin:12px 0"><tr><td style="padding:12px 14px">' +
    '<b>Etkinlik:</b> ' + e(d.tur) + '<br><b>Tarih:</b> ' + e(TARIH(d.tarih)) + (d.saat ? '<br><b>Saat:</b> ' + e(d.saat) : '') +
    '<br><b>Yer:</b> ' + e(yerMetni_(d)) + '</td></tr></table>' +
    '<h3 style="color:#a8102a;margin:18px 0 6px">Teklif</h3><table style="width:100%;border-collapse:collapse">' + tablo + '</table>' +
    (d.not ? '<p style="margin-top:16px"><b>Özel istekleriniz:</b> ' + br(d.not) + '<br><span style="color:#5e4e51">' + e(ayar['Özel istek notu'] || '') + '</span></p>' : '') +
    ids.map(id => '<h3 style="color:#a8102a;margin:18px 0 6px">' + e(HIZMET[id]) + ' hakkında</h3><p style="margin:0;color:#3d3133">' + br(aciklama_(id)) + '</p>').join('') +
    '<h3 style="color:#a8102a;margin:18px 0 6px">Önemli bilgiler</h3><ul style="padding-left:18px;margin:0;color:#3d3133">' +
    bilgiler_(h, ayar).map(x => '<li style="margin:4px 0">' + e(x) + '</li>').join('') + '</ul>' +
    '<div style="background:#fff7e0;border:1px solid #f0bd3c;border-radius:10px;padding:14px;margin:20px 0"><b>' + e(ayar['Rezervasyon notu'] || '') + '</b></div>' +
    '<p style="text-align:center"><a href="' + wa + '" style="display:inline-block;background:#1f9d55;color:#fff;text-decoration:none;font-weight:700;padding:14px 22px;border-radius:999px">WhatsApp\'tan rezervasyon için yazın</a></p>' +
    '<p>Bilgilerinize sunar, güzel bir etkinlik dileriz.<br><br>Saygılarımızla,<br><b>' + e(ayar['Gönderen adı']) + '</b></p>' +
    '</div></div></div>';
}

function kaydet_(no, durum, d, h, teklif) {
  const hz = d.hizmetler.map(x => HIZMET[x.id] + ' – ' + x.kadro + ' – ' + x.sure + ' dk').join('\n');
  tablo_().getSheetByName(S_TALEP).appendRow([no, new Date(), durum, d.kanal === 'eposta' ? 'E-posta' : 'WhatsApp',
    d.ad, "'" + d.tel, d.eposta, d.tur, d.tarih, d.saat, d.sehir, d.yer, hz, d.not, h.toplam, h.kapora, teklif]);
}

function telefon_(v) {
  const p = String(v || '').trim(), d = p.replace(/\D/g, '');
  if (p.charAt(0) === '+') return d;
  if (d.indexOf('00') === 0) return d.slice(2);
  if (d.charAt(0) === '0') return '90' + d.slice(1);
  if (d.length === 10 && d.charAt(0) === '5') return '90' + d;
  return d;
}

function bildir_(no, durum, d, h, teklif, ayar) {
  const kime = ayar['Bildirim e-postası'];
  if (!kime) return;
  const e = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const waMus = 'https://wa.me/' + telefon_(d.tel) + '?text=' + encodeURIComponent(teklif);
  const tablo = tablo_().getUrl();
  let ust;
  if (durum.indexOf('WhatsApp') === 0) ust = '<p style="font-size:16px"><b>Müşteri teklifini WhatsApp\'tan istiyor.</b> Aşağıdaki butona basın; WhatsApp müşterinin numarasıyla ve teklif metni yazılı açılır, Gönder\'e basmanız yeterli.</p>' +
    '<p><a href="' + waMus + '" style="display:inline-block;background:#1f9d55;color:#fff;text-decoration:none;font-weight:700;padding:14px 22px;border-radius:999px">Teklifi WhatsApp\'tan gönder</a></p>';
  else if (durum.indexOf('e-postayla') > 0) ust = '<p style="font-size:16px"><b>Teklif müşteriye e-postayla otomatik gönderildi.</b></p>';
  else {
    const mail = d.eposta ? 'mailto:' + d.eposta + '?subject=' + encodeURIComponent('Etkinlik teklifiniz (' + no + ') – ' + ayar['Gönderen adı']) +
      '&body=' + encodeURIComponent(teklif.replace(/\*/g, '')) : '';
    const dugme = (href, renk, yazi) => '<a href="' + href + '" style="display:inline-block;background:' + renk + ';color:#fff;text-decoration:none;font-weight:700;padding:14px 22px;border-radius:999px;margin:0 8px 8px 0">' + yazi + '</a>';
    ust = '<p style="font-size:16px;color:#a8102a"><b>Elle teklif gerekiyor: ' + e(durum) + '.</b></p>' +
      (h.eksik.length ? '<p style="color:#a8102a">Fiyatı bulunamayan kalemler:<br>' + h.eksik.map(x => '• ' + e(x.ad + ' – ' + x.kadro + ' – ' + x.sureAd) + '<br><small>' + e(x.neden) + '</small>').join('<br>') + '</p>' : '') +
      '<p>Teklif taslağı aşağıda hazır; boş fiyatlar <b>………₺</b> olarak duruyor. Butona basın, açılan mesajda boşlukları doldurup gönderin.</p><p>' +
      dugme(waMus, '#1f9d55', 'Teklifi WhatsApp\'tan gönder') + (mail ? dugme(mail, '#a8102a', 'Teklifi e-postayla gönder') : '') + '</p>';
  }
  MailApp.sendEmail({
    to: kime, name: 'Teklif programı',
    subject: (durum.indexOf('Elle') === 0 ? '⚠️ ' : '') + 'Yeni talep ' + no + ' – ' + d.ad + ' – ' + d.sehir + ' – ' + d.tarih,
    htmlBody: '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5">' + ust +
      '<p><b>Durum:</b> ' + e(durum) + '<br><b>Ad:</b> ' + e(d.ad) + '<br><b>Telefon:</b> ' + e(d.tel) +
      (d.eposta ? '<br><b>E-posta:</b> ' + e(d.eposta) : '') + '<br><b>Etkinlik:</b> ' + e(d.tur) + ' – ' + e(d.tarih) + ' ' + e(d.saat) +
      '<br><b>Yer:</b> ' + e(yerMetni_(d)) + '</p>' +
      '<pre style="white-space:pre-wrap;font-family:inherit;background:#f7f0ec;padding:12px;border-radius:8px">' + e(teklif) + '</pre>' +
      '<p><a href="' + tablo + '">Talepler tablosunu aç</a></p></div>'
  });
}

/** Elle deneme: Apps Script düzenleyicisinde bu işlevi çalıştırıp e-postanıza deneme teklifi gelir. */
function deneme() {
  const ayar = ayarlar_();
  const d = { ad: 'Deneme Müşteri', tel: '05000000000', eposta: ayar['Bildirim e-postası'], kanal: 'eposta', tur: 'Düğün',
    tarih: Utilities.formatDate(new Date(Date.now() + 60 * 864e5), 'Europe/Istanbul', 'yyyy-MM-dd'), saat: '20:00', sehir: 'İstanbul',
    yer: 'Deneme Salonu', not: '', hizmetler: [{ id: 'gelin-alma-bandosu', kadro: '4 Müzisyen (Saksafon - Trompet - Davul - Trampet)', sure: 60 }] };
  const r = doPost({ postData: { contents: JSON.stringify(d) } });
  console.log(r.getContent());
}
