#!/usr/bin/env python3
"""Bando Show & Zaffe Show sitesini üretir.

İçerik (hizmetler, şehirler, SSS, videolar, fotoğraflar) bu dosyadadır.
Değiştirdikten sonra çalıştırın:  python3 build.py
Çıktı: index.html, alt klasörlerdeki index.html dosyaları, sitemap.xml, robots.txt, 404.html
"""
import html, json, os
from urllib.parse import quote
from pathlib import Path

# Site yayın adresi (sonunda / olsun). Alan adı bağlanınca burayı değiştirin.
BASE = "https://erenyildirim112-dev.github.io/Depo1/"
PHONE = "905518811150"
PHONE_TXT = "0551 881 11 50"
IG = "https://www.instagram.com/bandoshow"
NAME = "Bando Show & Zaffe Show"
# Google Apps Script teklif programının web uygulaması adresi (…/exec).
# Boşken teklif formu eskisi gibi WhatsApp mesajı hazırlar.
ENDPOINT = "https://script.google.com/macros/s/AKfycbzkVVl89GbYWpRhp6XeEWxuOmRTK3IxLNZhRc1ZAnkHpbDPseHNqnzsexUfTK7yQ6GS/exec"

E = lambda s: html.escape(str(s), quote=True)
def wa(msg="Merhaba, etkinliğim için teklif almak istiyorum."):
    return f"https://wa.me/{PHONE}?text={quote(msg)}"

# ---------------------------------------------------------------- şehirler
CITY_ORDER = ["İstanbul", "Ankara", "İzmir", "Bursa", "Kocaeli", "Sakarya", "Tekirdağ", "Yalova", "Manisa"]
BANDO = ["İstanbul", "Ankara", "İzmir", "Kocaeli", "Tekirdağ", "Manisa", "Bursa", "Sakarya", "Yalova"]
ZAFFE = ["İstanbul", "Ankara", "İzmir", "Bursa", "Kocaeli", "Tekirdağ", "Sakarya", "Yalova"]
DUO = ["İstanbul", "İzmir", "Ankara", "Bursa", "Kocaeli", "Sakarya", "Yalova"]
ORK = ["İstanbul", "Kocaeli", "Tekirdağ", "Sakarya", "Bursa", "Yalova", "İzmir", "Ankara"]
IST = ["İstanbul"]
srt = lambda L: [c for c in CITY_ORDER if c in L]

# Teklif formunda seçilebilen kadrolar ve süreler (dakika).
# Google tablosundaki "Fiyatlar" sayfasının satırları bu adlarla aynı olmalı.
BANDO_K = ['3 Müzisyen (Saksafon - Trompet - Davul)', '4 Müzisyen (Saksafon - Trompet - Davul - Trampet)',
           '5 Müzisyen (Saksafon - Trompet - Trombon/Klarnet - Davul - Trampet)',
           '6 Müzisyen (Saksafon - Trompet - Trombon - Klarnet - Davul - Trampet)']
KADRO = {
 'gelin-alma-bandosu': (BANDO_K, [60]),
 'dugun-bandosu': (BANDO_K[1:], [30, 45, 60]),
 'bando-ekibi': (BANDO_K[1:], [60, 120, 180]),
 'interaktif-orkestra': (['4 Müzisyen (1 Erkek solist - Saksafon - Trompet - Perküsyon)',
                          '5 Müzisyen (1 Bayan solist/1 Erkek solist - Saksafon - Trompet - Perküsyon)',
                          '6 Müzisyen (2 Bayan solist/1 Erkek solist - Saksafon - Trompet - Perküsyon)',
                          '7 Müzisyen (2 Bayan solist/1 Erkek solist - Saksafon - Trompet - Gitar - Perküsyon)'],
                         [30, 45, 60, 120, 180]),
 'zaffe-davul-sov': ([x for n in (4, 5, 6) for x in (f'{n} Işıklı Davul', f'{n} Işıklı Davul + 1 Darbuka')], [30]),
 'duo-trio': (['Duo (Çello & Keman)', 'Duo (Çello & Yan Flüt)', 'Trio (Çello & Keman & Yan Flüt)'], [60, 120, 180]),
 'dj': (['DJ', 'DJ + Saksafon', 'DJ + Perküsyon'], [60, 120, 180, 240]),
 'saksafon-performansi': (['Saksafon'], [60]),
 'perkusyon-performansi': (['Perküsyon'], [60]),
 'davul-zurna': (['Davul Zurna ekibi'], [30, 60, 120]),
 'zeybek': (['Zeybek ekibi'], [15]),
 'horon': (['Horon ekibi'], [30]),
}

def sure_lab(sid, m):
    if sid == 'interaktif-orkestra':
        if m == 120: return '2 saat (45 dk × 2 set)'
        if m == 180: return 'Düğün boyu (45 dk × 3 set)'
    if m < 60: return f'{m} dakika'
    return f'{m // 60} saat' if m % 60 == 0 else f'{m / 60:.1f} saat'.replace('.', ',')

ILCE = {
 'İstanbul': 'Adalar Arnavutköy Ataşehir Avcılar Bağcılar Bahçelievler Bakırköy Başakşehir Bayrampaşa Beşiktaş Beykoz Beylikdüzü Beyoğlu Büyükçekmece Çatalca Çekmeköy Esenler Esenyurt Eyüpsultan Fatih Gaziosmanpaşa Güngören Kadıköy Kağıthane Kartal Küçükçekmece Maltepe Pendik Sancaktepe Sarıyer Silivri Sultanbeyli Sultangazi Şile Şişli Tuzla Ümraniye Üsküdar Zeytinburnu',
 'Ankara': 'Akyurt Altındağ Ayaş Bala Beypazarı Çamlıdere Çankaya Çubuk Elmadağ Etimesgut Evren Gölbaşı Güdül Haymana Kahramankazan Kalecik Keçiören Kızılcahamam Mamak Nallıhan Polatlı Pursaklar Sincan Şereflikoçhisar Yenimahalle',
 'İzmir': 'Aliağa Balçova Bayındır Bayraklı Bergama Beydağ Bornova Buca Çeşme Çiğli Dikili Foça Gaziemir Güzelbahçe Karabağlar Karaburun Karşıyaka Kemalpaşa Kınık Kiraz Konak Menderes Menemen Narlıdere Ödemiş Seferihisar Selçuk Tire Torbalı Urla',
 'Bursa': 'Büyükorhan Gemlik Gürsu Harmancık İnegöl İznik Karacabey Keles Kestel Mudanya Mustafakemalpaşa Nilüfer Orhaneli Orhangazi Osmangazi Yenişehir Yıldırım',
 'Kocaeli': 'Başiskele Çayırova Darıca Derince Dilovası Gebze Gölcük İzmit Kandıra Karamürsel Kartepe Körfez',
 'Tekirdağ': 'Çerkezköy Çorlu Ergene Hayrabolu Kapaklı Malkara Marmaraereğlisi Muratlı Saray Süleymanpaşa Şarköy',
 'Manisa': 'Ahmetli Akhisar Alaşehir Demirci Gölmarmara Gördes Kırkağaç Köprübaşı Kula Salihli Sarıgöl Saruhanlı Selendi Soma Şehzadeler Turgutlu Yunusemre',
 'Sakarya': 'Adapazarı Akyazı Arifiye Erenler Ferizli Geyve Hendek Karapürçek Karasu Kaynarca Kocaali Pamukova Sapanca Serdivan Söğütlü Taraklı',
 'Yalova': 'Altınova Armutlu Çınarcık Çiftlikköy Merkez Termal',
}
_TR = 'abcçdefgğhıijklmnoöprsştuüvyz'
_trk = lambda w: [_TR.find(ch) for ch in w.replace('I', 'ı').replace('İ', 'i').lower()]
ILCE = {k: sorted(v.split(), key=_trk) for k, v in ILCE.items()}

TYPES = ['Düğün', 'Gelin alma', 'Nişan / kına', 'Sünnet', 'Doğum günü', 'Kurumsal', 'Okul / mezuniyet', 'Festival / açık hava', 'Özel parti']

SVC = [
 dict(id='gelin-alma-bandosu', n='Gelin Alma Bandosu', d='1 saat', cities=BANDO,
  s='Gelin evinin önünde damadı karşılayan, çifti müzikle uğurlayan bando.',
  rows=[('Repertuvar', 'Sevilen Türkçe şarkılar, oyun havaları, Ankara ve Roman havaları, halaylar, latin ezgileri.')],
  flow=['Gelin evi önünde damat bey karşılanır, damat tarafı ile eğlence yapılır.',
        'Damat bey gelin evine müziklerle uğurlanır ve çift birlikte çıkışta müziklerle karşılanır.',
        'Hep birlikte kapı önünde eğlence yapılır, ardından müziklerle uğurlanır.'],
  note='En çok tercih edilen: 4 kişilik ekip (trampet, davul, saksafon, trompet).'),
 dict(id='dugun-bandosu', n='Düğün Bandosu', d='1 saat', cities=BANDO,
  s='Salon girişi, çift karşılaması ve oyun anları için canlı bando.',
  rows=[('Repertuvar', 'Sevilen Türkçe şarkılar, oyun havaları, Ankara ve Roman havaları, halaylar ve latin ezgileri.'),
        ('Ekip', 'Saksafon, trompet, davul ve trampet gibi canlı enstrümanlarla düğün girişi, karşılama ve eğlence akışına eşlik eden bando ekibi.')],
  note='Salon girişi, çift karşılaması ve misafirlerle birlikte yapılan oyun anlarında canlı ve yüksek enerjili bir sunum sağlar.'),
 dict(id='bando-ekibi', n='Kurumsal Etkinlikler İçin Bando Ekibi', d='1 saat', cities=BANDO,
  s='Kurumsal etkinlik, karşılama ve açık hava için hareketli, gezici bando.',
  rows=[('Repertuvar', 'Sevilen Türkçe şarkılar, oyun havaları, Ankara ve Roman havaları, halaylar ve latin ezgileri.'),
        ('Ekip', 'Saksafon, trompet, davul ve trampet gibi canlı enstrümanlarla, hareketli ve gezici sunuma uygun bando ekibi.')],
  note='Kurumsal etkinlik, karşılama, gelin alma ve açık hava organizasyonlarında enerjiyi yükselten canlı bir sunum sağlar.'),
 dict(id='interaktif-orkestra', n='İnteraktif Orkestra', d='45 dk set', cities=ORK,
  s='Solistli, davetlilerin eşlik ettiği canlı orkestra.',
  rows=[('Repertuvar', 'Türkçe pop, yabancı hit parçalar, oyun havaları ve halaylar.'),
        ('Ekip', 'Solist eşliğinde saksafon, trompet ve perküsyonlu (7 kişilik kadroda gitarlı) canlı orkestra.'),
        ('Süre', 'Standart set 45 dakika. 30 dk, 45 dk ve 1 saat seçenekleri; 2 saat = 45 dk × 2 set, düğün boyu = 45 dk × 3 set.')],
  note='Davetlilerin eşlik ettiği, yüksek enerjili ve interaktif bir sahne sunumudur.'),
 dict(id='zaffe-davul-sov', n='Zaffe Davul Şov', d='30 dk', ph='zaffe', cities=ZAFFE,
  s='Işıklı davullarla gelin damat girişi.',
  rows=[('Gösteri', 'Işıklı davullarla ritim, ışık ve hareketin birleştiği görsel zaffe şovu.')],
  note='Gelin ve damadın girişinde özel bir karşılama sunar. Darbukalı seçenekte ritme ek bir renk katılır.'),
 dict(id='duo-trio', n='Duo ve Trio Ekibi', d='', ph='duo', cities=DUO,
  s='Çello, keman ve yan flütle zarif canlı müzik.',
  rows=[('Ekip', 'Çello, keman ve yan flüt ile sunulan zarif canlı müzik.')],
  note='Nikâh, nişan, kokteyl ve kurumsal davet gibi sakin ve şık ortamlara uygun, kulağa hoş bir atmosfer yaratır.'),
 dict(id='dj', n='DJ', d='', cities=IST,
  s='DJ, DJ + saksafon ve DJ + perküsyon seçenekleriyle dansı canlı tutan performans.',
  rows=[('Hizmet', 'Etkinliğin akışına göre hazırlanan, dans ve eğlenceyi canlı tutan profesyonel DJ performansı.'),
        ('Seçenek', 'DJ, DJ + saksafon veya DJ + perküsyon. Eşlikli seçeneklerle sahne enerjisi artırılır.')]),
 dict(id='saksafon-performansi', n="Saksafon Performansı (DJ'inize eşlik olarak)", d='1 saat', cities=IST,
  s="Kendi DJ'inizin müziğine canlı saksafonla eşlik.",
  rows=[('Hizmet', "Etkinliğinizdeki DJ'in çaldığı müziğe canlı saksafonla eşlik eden performans; dans anlarının enerjisini yükseltir.")]),
 dict(id='perkusyon-performansi', n="Perküsyon Performansı (DJ'inize eşlik olarak)", d='1 saat', cities=IST,
  s="Kendi DJ'inizin müziğine canlı perküsyonla eşlik.",
  rows=[('Hizmet', "Etkinliğinizdeki DJ'in çaldığı müziğe canlı perküsyonla eşlik eden ritim performansı; dans pistini hareketlendirir.")]),
 dict(id='davul-zurna', n='Davul Zurna Ekibi', d='', ph='dz', cities=IST,
  s='Geleneksel karşılama, yürüyüş ve oyun anları.',
  rows=[('Ekip', 'Geleneksel davul ve zurna ile karşılama, yürüyüş ve oyun anlarına eşlik eden canlı sunum.')]),
 dict(id='zeybek', n='Zeybek Ekibi', d='', cities=IST,
  s='Geleneksel kıyafetleriyle yöresel ve görsel sahne gösterisi.',
  rows=[('Gösteri', 'Zeybek ekibi, etkinliğe yöresel ve görsel bir sahne sunumu getirir.')]),
 dict(id='horon', n='Horon Ekibi', d='', cities=IST,
  s='Geleneksel kıyafetleriyle hareketli, katılımı yüksek halk oyunu gösterisi.',
  rows=[('Gösteri', 'Horon ekibi, hareketli ve katılımı yüksek bir halk oyunu gösterisiyle etkinliğe enerji katar.')]),
]
ALL_CITIES = srt({c for s in SVC for c in s['cities']})
BY_CITY = {c: [s for s in SVC if c in s['cities']] for c in ALL_CITIES}

STEPS = [
 ('Talebinizi iletin', 'Teklif formunda tarih, şehir, etkinlik türü, istediğiniz hizmetleri ve özel isteklerinizi yazın.'),
 ('Teklifiniz gelsin', 'Şehrinize özel teklifiniz seçtiğiniz yoldan, e-posta ya da WhatsApp ile size ulaşır.'),
 ("WhatsApp'tan onaylayın", "Kesin rezervasyon için WhatsApp'tan bize yazın. Tarih uygunluğunu onaylarız; rezervasyon kapora ile kesinleşir."),
 ('Etkinlik günü', 'Program akışı önceden konuşulur, ekip planlanan saatte yerinde olur.'),
]

def city_answer():
    return ('Bando ekiplerimizle (gelin alma bandosu, düğün bandosu ve kurumsal etkinlikler için bando ekibi) ' + ', '.join(srt(BANDO)) + '; '
            'zaffe davul şov ekibimizle ' + ', '.join(srt(ZAFFE)) + '; '
            'interaktif orkestramızla ' + ', '.join(srt(ORK)) + '; '
            'Duo ve Trio ekibimizle ' + ', '.join(srt(DUO)) + ' illerinde sizlerle buluşuyoruz. '
            "DJ, saksafon ve perküsyon performansı, davul zurna, zeybek ve horon ekiplerimiz ise İstanbul'daki etkinliklerinize eşlik ediyor. "
            "Şehriniz listede yoksa WhatsApp'tan yazmanız yeterli; birlikte bir çözüm arayalım.")

FAQ = [
 ('Hangi şehirlerde hizmet veriyorsunuz?', city_answer()),
 ('Teklifimi ne kadar sürede alırım?', "Formu gönderdiğiniz anda teklifiniz şehrinize ve seçtiğiniz hizmetlere göre hazırlanmaya başlar. E-postayı seçtiyseniz çoğunlukla birkaç dakika içinde gelen kutunuzda olur; WhatsApp'ı seçtiyseniz ekibimiz en kısa sürede size iletir. Özel bir isteğiniz varsa onu da dikkatle değerlendirip size geri dönüyoruz."),
 ('Teklife neler dahil?', 'Teklifinizde ekibimiz, enstrümanlarımız ve ekibimizin etkinlik yerine ulaşımı yer alır; sizin ayrıca bir şey düşünmenize gerek kalmaz. KDV ve stopaj fiyatlara ayrıca eklenir. Ses ve ışık sistemi genellikle mekanda bulunur; ihtiyaç olursa bunu da birlikte planlayabiliriz.'),
 ('Ne kadar önceden rezervasyon yapmalıyım?', "Hafta sonları ve düğün sezonundaki tarihlere yoğun talep geliyor. Etkinlik tarihiniz belli olduğunda ne kadar erken rezervasyon yaparsanız, istediğiniz ekibi ve saati ayırmak sizin için o kadar kolay olur. Yakın bir tarih için de çekinmeden WhatsApp'tan yazın; uygunluğumuza bakıp size hemen dönüş yapalım."),
 ('Rezervasyonum nasıl kesinleşir?', "Teklifinizi aldıktan sonra WhatsApp'tan bize yazmanız yeterli. Tarihinizin uygunluğunu birlikte teyit ediyor, ardından kapora ile rezervasyonunuzu kesinleştiriyoruz. Böylece o gün ekibimiz yalnızca sizin için ayrılmış oluyor."),
 ('Kapora nasıl ödeniyor?', 'Kaporayı Havale/EFT ile kolayca gönderebilirsiniz; tutarı teklifinizde yazılı olur. Kapora, tarihinizi sizin için ayırdığımız anlamına geldiği için iade edilmiyor. Bu yüzden tarihiniz netleştikten sonra rezervasyon yapmanız sizin açınızdan da en rahatı olur. Aklınıza takılan bir şey olursa bizi her zaman arayabilir ya da bize yazabilirsiniz.'),
 ('Ses ve ışık sistemi getiriyor musunuz?', 'Düğün salonları ve etkinlik mekanlarının çoğunda ses ve ışık sistemi zaten bulunuyor; ekibimiz bu sistemle uyumlu çalışır. Mekanınızda sistem yoksa ya da ek bir ihtiyaç olursa ek ücretle bunu da sizin için ayarlayabiliriz.'),
 ('Ekiplerinizin performansı ne kadar sürüyor?', 'Performans süresini, talep ettiğiniz etkinliğin türüne ve nasıl bir akış hayal ettiğinize göre sizin istekleriniz doğrultusunda birlikte belirliyoruz. Size fikir vermesi için: bando hizmetlerimiz genellikle 1 saat, zaffe gösterimiz 30 dakika sürüyor. Orkestrada bir set 45 dakika; 30 dakika, 1 saat, 2 saat (45 dakikalık 2 set) ve düğün boyu (45 dakikalık 3 set) seçeneklerimiz var. Formda size uygun süreyi seçebilir, farklı bir planınız varsa özel istekler alanına yazabilirsiniz.'),
 ('Gelin alma bandosu nasıl ilerliyor?', 'Gelin evinin önünde damat beyi ve damat tarafını müzikle karşılıyor, hep birlikte eğleniyoruz. Damat bey gelin evine müzikle uğurlanıyor, çiftimiz kapıdan çıkarken yine müzikle karşılanıyor. Kapı önündeki keyifli eğlencenin ardından çiftimizi müziklerle yolcu ediyoruz.'),
 ('Zaffe girişi nasıl yapılıyor?', 'Zaffe ekibimiz önde, çiftimiz ya da sünnet ailesi arkada olacak şekilde gösterişli bir girişle salona giriyoruz. Sahnede özel koreografimizi sergiledikten sonra misafirlerinizin de katılımıyla popüler şarkılar ve oyun havalarıyla coşkulu bir eğlenceye geçiyoruz.'),
 ("Kendi DJ'imiz var, yanına canlı müzisyen ekleyebilir miyiz?", "Elbette. Saksafon ya da perküsyon performansımızla DJ'inizin çaldığı müziğe canlı eşlik ederek dans anlarına ayrı bir enerji katabiliriz. Teklif formunda bu hizmetleri seçmeniz yeterli."),
 ('Birden fazla hizmeti birlikte alabilir miyim?', 'Elbette. Örneğin gelin alma bandosu, zaffe girişi ve orkestrayı tek bir teklifte birleştirebilirsiniz. Formda istediğiniz hizmetlerin hepsini işaretlemeniz yeterli; size tek bir teklif hazırlıyoruz.'),
 ('Hangi etkinliklerde yanınızdayız?', 'Düğün, gelin alma, nişan ve kına, sünnet, doğum günü, kurumsal etkinlik, açılış, okul ve mezuniyet törenleri, festival ve açık hava etkinlikleri ile özel partilerinizde sizinle olmaktan mutluluk duyarız. Etkinliğiniz listede yoksa da bize yazın, birlikte planlayalım.'),
 ('Şarkı isteğinde bulunabilir miyim?', 'Tabii ki. Giriş şarkınızı, özel anlarınız için düşündüğünüz parçaları ya da sevdiğiniz şarkıları formdaki "Özel istekleriniz" alanına yazabilirsiniz. Program akışını konuşurken isteklerinizi birlikte değerlendiriyoruz.'),
]

PH = {'bando': [
 ('img/bando-2.webp', 'Kırmızı ceketli bando ekibi saksafon, trompet, trampet ve davulla gelin ve damatla açık hava düğününde', 1050, 1400),
 ('img/bando-1.webp', 'Bando ekibi saksafon, trompet, trampet ve davulla gelin ve damatla birlikte', 828, 550)],
 'duo': [
 ('img/duo-9.webp', 'Beyaz kıyafetli trio yan flüt, çello ve kemanla çam ağaçlarının altında', 1400, 1050),
 ('img/duo-7.webp', 'Keman, çello ve yan flüt üçlüsü bağ bahçesinde gün batımında', 1400, 1050),
 ('img/duo-1r.webp', 'Duo ve Trio ekibi bahçe davetinde yan flüt, çello ve keman çalıyor', 1400, 934),
 ('img/duo-2r.webp', 'Siyah kıyafetli trio, çello, yan flüt ve kemanla davet bahçesinde', 1400, 1050),
 ('img/duo-3r.webp', 'Beyaz kıyafetli duo, keman ve çello ile kır düğününde', 1400, 788),
 ('img/duo-4r.webp', 'Keman ve çello ikilisi restoran terasında', 893, 1400),
 ('img/duo-5r.webp', 'Trio havuz başında bulutlu bir akşam davetinde', 802, 1400),
 ('img/duo-6r.webp', 'Beyaz kıyafetli trio çimenlerde açık hava etkinliğinde', 1320, 729)]}
VID = {
 'zaffe': [('vid/zaffe-1.mp4?v=4', 'vid/zaffe-1.jpg?v=4', 'Işıklı davullarla zaffe ekibi merdivenlerden salona giriş yapıyor', 720, 1280)],
 'duo': [('vid/duo-1.mp4?v=4', 'vid/duo-1.jpg?v=4', 'Keman ve çello ikilisi kır düğününde canlı çalıyor', 1280, 720),
         ('vid/duo-2.mp4?v=4', 'vid/duo-2.jpg?v=4', 'Yan flüt, çello ve keman üçlüsü havuz başında davette çalıyor', 720, 1280),
         ('vid/duo-3.mp4?v=4', 'vid/duo-3.jpg?v=4', 'Beyaz kıyafetli üçlü kır davetinde güneşli bir öğleden sonra çalıyor', 1280, 720)],
 'dz': [('vid/dz-1.mp4?v=4', 'vid/dz-1.jpg?v=4', 'Davul zurna ekibi gelin almada gelin, damat ve misafirlerle oynuyor', 720, 720)],
}
# Galeri sayfası: her hizmetin fotoğraf ve videoları (galeri-liste.json; galeri_ekle.py ile güncellenir)
GALERI = json.load(open(Path(__file__).with_name('galeri-liste.json'), encoding='utf-8'))['hizmetler']
# Gönderilecek dosyaların ad öneki: gelin-alma-1.jpg, zaffe-2.mp4 ...
ONEK = {'gelin-alma-bandosu': 'gelin-alma', 'dugun-bandosu': 'dugun-bandosu', 'bando-ekibi': 'kurumsal-bando',
        'zaffe-davul-sov': 'zaffe', 'interaktif-orkestra': 'orkestra', 'duo-trio': 'duo-trio', 'dj': 'dj',
        'saksafon-performansi': 'saksafon', 'perkusyon-performansi': 'perkusyon', 'davul-zurna': 'davul-zurna',
        'zeybek': 'zeybek', 'horon': 'horon'}
# Sekmelerdeki kısa adlar
KISA = {'bando-ekibi': 'Kurumsal Bando', 'duo-trio': 'Duo ve Trio', 'saksafon-performansi': 'Saksafon (DJ eşlik)',
        'perkusyon-performansi': 'Perküsyon (DJ eşlik)', 'davul-zurna': 'Davul Zurna', 'zeybek': 'Zeybek', 'horon': 'Horon'}
GAL = [('bando', 'Bando Ekibi', 'Gelin alma, düğün girişi ve kurumsal etkinliklerde saksafon, trompet, trampet ve davulla.'),
       ('zaffe', 'Zaffe Show', 'Işıklı davullarla gelin ve damat girişi.'),
       ('duo', 'Duo ve Trio Ekibi', 'Çello, keman ve yan flüt; bahçe davetleri, nikâh ve kokteyller.'),
       ('dz', 'Davul Zurna', 'Gelin alma, karşılama ve oyun anlarında geleneksel davul zurna.')]

NAV = [('', 'Ana sayfa'), ('hizmetler/', 'Hizmetler'), ('zaffe-show/', 'Zaffe Show'), ('galeri/', 'Galeri'),
       ('nasil-calisiyoruz/', 'Nasıl çalışıyoruz'), ('sss/', 'SSS'), ('hakkimizda/', 'Hakkımızda'), ('iletisim/', 'Hızlı teklif al')]

# ---------------------------------------------------------------- parçalar
IG_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>'
SEARCH_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg>'
PHONE_ICON = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/></svg>'
FOOT_AD = {'bando-ekibi': 'Kurumsal Bando Ekibi', 'saksafon-performansi': 'Saksafon Performansı', 'perkusyon-performansi': 'Perküsyon Performansı', 'zaffe-davul-sov': 'Zaffe Davul Şov'}
YEAR = __import__('datetime').date.today().year
WA_ICON = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.6 0-3.1-.4-4.4-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.3-.4.8-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2c0 1.3.9 2.5 1 2.7.1.2 1.8 2.8 4.4 3.9 1.6.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg>'
SPRITE = '''<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <radialGradient id="gl" r=".5"><stop offset="0" stop-color="#ffcf4d" stop-opacity=".9"/><stop offset="1" stop-color="#ff2d55" stop-opacity="0"/></radialGradient>
  <linearGradient id="sh" x1="0" x2="1"><stop offset="0" stop-color="#3a0a14"/><stop offset=".5" stop-color="#8a1730"/><stop offset="1" stop-color="#3a0a14"/></linearGradient>
  <g id="zd"><circle r="90" fill="url(#gl)"/><rect x="-46" y="-6" width="92" height="70" rx="8" fill="url(#sh)"/><ellipse cy="-6" rx="46" ry="14" fill="#ffe9a8"/><ellipse cy="-6" rx="46" ry="14" fill="none" stroke="#f0bd3c" stroke-width="4"/><ellipse cy="64" rx="46" ry="12" fill="#2a0710"/></g>
</defs></svg>'''
GLOW = '<svg class="glow" viewBox="0 0 480 300" {a}><use class="p" href="#zd" x="110" y="150"/><use class="p" href="#zd" x="240" y="120"/><use class="p" href="#zd" x="370" y="150"/><g fill="#ffcf4d"><circle cx="40" cy="40" r="3"/><circle cx="440" cy="60" r="2"/><circle cx="300" cy="30" r="2.5"/><circle cx="170" cy="50" r="2"/></g></svg>'
RODS = ''.join(f'<use href="#rod" transform="rotate({i*30})"/>' for i in range(12))
DRUM = f'''<svg class="drum" viewBox="0 0 400 400" role="img" aria-label="Bas davul ve bagetler">
      <defs>
        <radialGradient id="head" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#eadfd6"/></radialGradient>
        <linearGradient id="br" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe08a"/><stop offset=".5" stop-color="#d9a21b"/><stop offset="1" stop-color="#8a5f08"/></linearGradient>
        <g id="rod"><rect x="-7" y="-178" width="14" height="30" rx="4" fill="url(#br)"/></g>
      </defs>
      <ellipse cx="200" cy="378" rx="150" ry="14" fill="#000" opacity=".22"/>
      <g class="sw">
        <circle cx="200" cy="200" r="168" fill="#5c0716"/>
        <circle cx="200" cy="200" r="160" fill="none" stroke="url(#br)" stroke-width="16"/>
        <circle cx="200" cy="200" r="140" fill="url(#head)"/>
        <circle cx="200" cy="200" r="140" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="3"/>
        <g transform="translate(200 200)">{RODS}</g>
        <circle cx="200" cy="200" r="82" fill="none" stroke="#a8102a" stroke-width="10"/>
        <text x="200" y="192" text-anchor="middle" font-family="Anton,Impact,sans-serif" font-size="46" fill="#a8102a">BANDO</text>
        <text x="200" y="238" text-anchor="middle" font-family="Anton,Impact,sans-serif" font-size="40" fill="#1b1214">SHOW</text>
      </g>
      <g stroke-linecap="round">
        <line x1="40" y1="40" x2="190" y2="150" stroke="#f3e6d0" stroke-width="12"/><circle cx="190" cy="150" r="13" fill="#fff"/>
        <line x1="370" y1="60" x2="250" y2="160" stroke="#f3e6d0" stroke-width="12"/><circle cx="250" cy="160" r="13" fill="#fff"/>
      </g>
      <g fill="#f0bd3c"><circle cx="350" cy="300" r="7"/><rect x="40" y="290" width="12" height="12" transform="rotate(30 46 296)"/><circle cx="70" cy="190" r="5"/><rect x="330" y="200" width="10" height="10" transform="rotate(15 335 205)"/></g>
    </svg>'''


def cities_ul(L, cls='cities'):
    return f'<ul class="{cls}">' + ''.join(f'<li>{E(c)}</li>' for c in srt(L)) + '</ul>'

def vids(key, R, style=''):
    L = VID.get(key, [])
    if not L: return ''
    tot = sum(v[3] / v[4] for v in L)
    out = ''.join(
        f'<video controls playsinline preload="none" width="{w}" height="{h}" style="aspect-ratio:{w}/{h};--ar:{w/h:.3f}" '
        f'poster="{R}{p}" aria-label="{E(a)}"><source src="{R}{s}" type="video/mp4"></video>' for s, p, a, w, h in L)
    return f'<div class="vids" style="--sum:{tot:.3f};{style}">{out}</div>'

def kucuk(p):
    # img/x.webp -> img/k/x.webp, img/galeri/x.webp -> img/galeri/k/x.webp (en fazla 800 piksel, hızlı yüklenen küçük sürüm)
    if not p.startswith('img/') or '?' in p: return p
    d, n = p.rsplit('/', 1)
    k = f'{d}/k/{n}'
    return k if Path(k).exists() else p

def shots(key, R, cls='shots', style=''):
    L = PH.get(key, [])
    if not L: return ''
    out = ''.join(f'<button type="button" data-k="{key}" aria-label="Büyüt: {E(a)}"><img src="{R}{kucuk(p)}" data-b="{R}{p}" alt="{E(a)}" width="{w}" height="{h}" loading="lazy" decoding="async"></button>' for p, a, w, h in L)
    return f'<div class="{cls}" style="{style}">{out}</div>'

def btn_wa(text, msg=None, cls='btn wa'):
    return f'<a class="{cls}" href="{E(wa(msg) if msg else wa())}">{E(text)}</a>'

def ld(obj):
    return '<script type="application/ld+json">' + json.dumps(obj, ensure_ascii=False).replace('</', '<\\/') + '</script>'

ORG = {
 "@context": "https://schema.org", "@type": "EntertainmentBusiness", "@id": BASE + "#isletme",
 "name": NAME, "url": BASE, "telephone": "+" + PHONE, "foundingDate": "2018", "image": BASE + "img/og.jpg", "logo": BASE + "img/og.jpg",
 "description": "Düğün, gelin alma, nişan, kına, sünnet, kurumsal ve açık hava etkinlikleri için canlı bando, interaktif orkestra, ışıklı zaffe davul şov, Duo ve Trio, DJ, davul zurna, zeybek ve horon ekipleri.",
 "sameAs": [IG],
 "areaServed": [{"@type": "City", "name": c} for c in ALL_CITIES],
 "hasOfferCatalog": {"@type": "OfferCatalog", "name": "Hizmetler", "itemListElement": [
   {"@type": "Offer", "itemOffered": {"@type": "Service", "name": s['n'], "description": s['s'],
     "url": BASE + "hizmetler/" + s['id'] + "/",
     "areaServed": [{"@type": "City", "name": c} for c in srt(s['cities'])]}} for s in SVC]},
}


ONERI = ''.join(f'<button type="button">{E(w)}</button>' for w in
                ['Gelin alma bandosu', 'Zaffe', 'Orkestra', 'Düğün bandosu', 'DJ', 'Kapora', 'İstanbul'])


def duz_metin(h):
    import re
    h = re.sub(r'(?is)<(script|style|svg|form|select)\b.*?</\1>', ' ', h)
    h = re.sub(r'(?s)<[^>]+>', ' ', h)
    return ' '.join(html.unescape(h).split())


def arama_dizini(pages):
    import re
    out = []
    for path, title, desc, body, _ in pages:
        b = body('')
        m = re.search(r'(?s)<h1[^>]*>(.*?)</h1>', b)
        t = duz_metin(m.group(1)) if m else title.split(' | ')[0]
        if not path:
            t = 'Ana sayfa'
        out.append({'u': path, 't': t, 'd': desc, 'x': duz_metin(b)})
    for i, (q, a) in enumerate(FAQ, 1):
        out.append({'u': f'sss/#s{i}', 't': q, 'd': a, 'x': '', 'k': 'Sık sorulan soru'})
    return out


CARET = '<svg class="car" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'
# Hizmet grupları (menüdeki kanat ve Hizmetler sayfası). Başlığı None olan grup başlıksız, öne çıkan gösteriler olarak ayrı durur.
HZ_KOLON = [[('Bando ekiplerimiz', ['gelin-alma-bandosu', 'dugun-bandosu', 'bando-ekibi'])],
            [(None, ['zaffe-davul-sov', 'interaktif-orkestra', 'duo-trio'])],
            [('DJ ve canlı eşlik', ['dj', 'saksafon-performansi', 'perkusyon-performansi'])],
            [('Geleneksel ekipler', ['davul-zurna', 'zeybek', 'horon'])]]
HZ_GRUP = [g for k in HZ_KOLON for g in k]
assert sorted(i for _, L in HZ_GRUP for i in L) == sorted(s['id'] for s in SVC)


def hizmet_kanadi(R):
    sv = {s['id']: s for s in SVC}
    cols = ''.join('<div class="hzk">' + ''.join((f'<div class="hzg"><h2>{E(g)}</h2>' if g else '<div class="hzg one" aria-label="Öne çıkan gösteriler" role="group">') + ''.join(
        f'<a href="{R}hizmetler/{i}/"><b>{E(sv[i]["n"])}</b><span>{E(sv[i]["s"])}</span></a>' for i in L) + '</div>'
        for g, L in kol) + '</div>' for kol in HZ_KOLON)
    return f'''<div id="hzm" class="hzm" role="region" aria-label="Hizmetlerimiz"><div class="hzw">
    <button class="hzgeri" type="button">‹ Menüye dön</button>
    <div class="hzgrid">{cols}</div>
    <div class="hzalt"><a href="{R}hizmetler/">Tüm hizmetler ve hizmet bölgeleri →</a><a class="btn brass" href="{R}iletisim/">Hızlı teklif al</a></div>
  </div></div>'''


# CSS/JS her değiştiğinde adresi değişsin; tarayıcılar eski dosyayı önbellekten göstermesin
SURUM = __import__('hashlib').md5(b''.join(Path(__file__).with_name('assets').joinpath(f).read_bytes() for f in ('site.css', 'site.js'))).hexdigest()[:8]


def page(path, title, desc, body, extra_head=''):
    depth = path.count('/')
    R = '../' * depth
    url = BASE + path
    cur = 'hizmetler/' if path.startswith(('hizmetler/', 'bolgeler/')) else path
    nav = ''.join(f'<a href="{(R + p) or "./"}"' + (' aria-current="page"' if p == cur else '')
                  + (' class="hzb" aria-expanded="false" aria-controls="hzm" aria-haspopup="true"' if p == 'hizmetler/' else '')
                  + f'>{E(t)}' + (CARET if p == 'hizmetler/' else '') + '</a>' for p, t in NAV)
    flinks_nav = ''.join(f'<a href="{(R + p) or "./"}">{E(t)}</a>' for p, t in NAV if p != 'iletisim/')
    flinks_svc = ''.join(f'<a href="{R}hizmetler/{s["id"]}/">{E(FOOT_AD.get(s["id"], s["n"]))}</a>' for s in SVC)
    fcities = ''.join(f'<li><a href="{R}bolgeler/{SLUG[c]}/">{E(c)}</a></li>' for c in ALL_CITIES)
    return f'''<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{E(title)}</title>
<meta name="description" content="{E(desc)}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:locale" content="tr_TR">
<meta property="og:site_name" content="{E(NAME)}">
<meta property="og:title" content="{E(title)}">
<meta property="og:description" content="{E(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{BASE}img/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#a8102a">
<link rel="icon" href="{R}img/favicon.svg" type="image/svg+xml">
<link rel="preload" href="{R}assets/fonts/instrument-latin.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="{R}assets/fonts/instrument-latin-ext.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="{R}assets/fonts/anton-latin.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="{R}assets/fonts/anton-latin-ext.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="{R}assets/site.css?v={SURUM}">
{extra_head}</head>
<body id="top">
<div id="yk" aria-hidden="true"><div class="ykic"><svg class="ykh" viewBox="0 0 120 120"><circle cx="60" cy="60" r="54"/><circle class="ykd" cx="60" cy="60" r="54"/></svg><div class="yklogo">BANDO SHOW<small>&amp; Zaffe Show</small></div></div></div>
{SPRITE}
<header>
  <div class="top">
    <a class="logo" href="{R or './'}">BANDO SHOW<small>& Zaffe Show</small></a>
    <span class="sp"></span>
    <button class="ico arab" type="button" aria-label="Sitede ara" aria-controls="ara">{SEARCH_ICON}</button>
    <a class="ico" href="{IG}" target="_blank" rel="noopener" aria-label="Instagram @bandoshow">{IG_ICON}</a>
    <a class="ico" style="background:#1f9d55" href="{E(wa())}" aria-label="WhatsApp">{WA_ICON}</a>
    <button class="burger" type="button" aria-label="Menüyü aç" aria-expanded="false" aria-controls="menu"><span></span><span></span><span></span></button>
  </div>
  <nav id="menu" aria-label="Sayfalar">{nav}</nav>
  {hizmet_kanadi(R)}
</header>
<main>
{body(R)}
</main>
<div id="ara" hidden role="dialog" aria-modal="true" aria-label="Sitede ara"><div class="arak">
  <form class="araf" role="search">{SEARCH_ICON}<input type="search" enterkeyhint="search" autocomplete="off" placeholder="Ne arıyorsunuz?" aria-label="Aranacak kelime"><button type="button" class="arax" aria-label="Aramayı kapat">✕</button></form>
  <div class="arao"><span>Sık arananlar:</span>{ONERI}</div>
  <p class="arad" role="status" aria-live="polite"></p>
  <ul class="aral"></ul>
</div></div>
<div id="lb" hidden role="dialog" aria-modal="true" aria-label="Fotoğraf"><img alt=""><video controls playsinline hidden></video><button class="x" aria-label="Kapat">✕</button><button class="pv" aria-label="Önceki">‹</button><button class="nx" aria-label="Sonraki">›</button></div>
<footer>
<div class="fcta"><div class="wrap">
  <div><h2>Etkinliğiniz için hızlı teklif alın</h2><p>Formu doldurun, şehrinize özel teklifiniz e-posta ya da WhatsApp ile size gelsin.</p></div>
  <div class="fcta-b"><a class="btn brass" href="{R}iletisim/">Hızlı teklif al</a><a class="btn fline" href="tel:+{PHONE}">{PHONE_ICON}Hemen arayın</a><a class="btn wa" href="{E(wa())}" target="_blank" rel="noopener">{WA_ICON}WhatsApp</a></div>
</div></div>
<div class="wrap">
  <div class="fgrid">
    <div class="fbrand">
      <div class="logo">BANDO SHOW <span>&amp;</span> ZAFFE SHOW</div>
      <p>Gelin alma bandosundan zaffe girişine, interaktif orkestradan Duo ve Trio ekibine kadar etkinliğinize canlı müzik ve gösteri getiriyoruz.</p>
      <a class="ftel" href="tel:+{PHONE}">{PHONE_ICON}{PHONE_TXT}</a>
      <div class="fsoc">
        <a href="{IG}" target="_blank" rel="noopener" aria-label="Instagram @bandoshow">{IG_ICON}</a>
        <a href="{E(wa())}" target="_blank" rel="noopener" aria-label="WhatsApp">{WA_ICON}</a>
        <a href="tel:+{PHONE}" aria-label="Telefon {PHONE_TXT}">{PHONE_ICON}</a>
      </div>
    </div>
    <div class="fcol fsvc"><h2>Hizmetlerimiz</h2><div>{flinks_svc}</div></div>
    <div class="fcol fpages"><h2>Sayfalar</h2>{flinks_nav}</div>
    <div class="fcol"><h2>Hizmet bölgeleri</h2><ul class="fcities">{fcities}</ul></div>
  </div>
  <div class="fbot"><span>© 2018 {E(NAME)}. Tüm hakları saklıdır.</span><a href="#top">Başa dön ↑</a></div>
</div></footer>
<a class="fcall" href="tel:+{PHONE}" aria-label="Bizi arayın: {PHONE_TXT}">{PHONE_ICON}<span>Ara</span></a>
<script src="{R}assets/site.js?v={SURUM}"></script>
</body>
</html>
'''


def ph_band(h1, p):
    return f'<div class="band ph"><div class="wrap"><h1>{h1}</h1><p>{p}</p></div></div>'

def steps_li():
    return ''.join(f'<li><b>{E(a)}</b><span>{E(b)}</span></li>' for a, b in STEPS)

# ---------------------------------------------------------------- sayfalar
# Ana sayfa kayan görselleri: (görsel, en, boy, slogan, alt başlık, bağlantı, bağlantı metni)
SLAYT = [
 ('img/bando-2.webp', 1050, 1400, 'Gelin almadan düğün girişine bando coşkusu',
  "Bando ekibimizden zaffe davul şova, interaktif orkestradan Duo ve Trio ekibine; 2018'den beri düğün, nişan, kına ve kurumsal etkinliklerde yanınızdayız.",
  'hizmetler/', 'Hizmetlerimiz', 'Kırmızı ceketli bando ekibi saksafon, trompet, trampet ve davulla gelin ve damatla açık hava düğününde'),
 ('img/duo-9.webp', 1400, 1050, 'Nikâhınıza zarif bir canlı müzik eşliği',
  'Çello, keman ve yan flütten oluşan Duo ve Trio ekibimiz nikâh, kokteyl ve yemek anlarınızı müzikle süslüyor.',
  'hizmetler/duo-trio/', 'Duo ve Trio ekibi', 'Beyaz kıyafetli trio yan flüt, çello ve kemanla çam ağaçlarının altında'),
 ('img/duo-7.webp', 1400, 1050, 'Gün batımında, bağ bahçesinde canlı müzik',
  'Keman, çello ve yan flüt üçlümüz açık hava davetlerinde, kokteyl ve yemek saatlerinde zarif bir atmosfer yaratıyor.',
  'hizmetler/duo-trio/', 'Duo ve Trio ekibi', 'Keman, çello ve yan flüt üçlüsü bağ bahçesinde gün batımında'),
 ('img/duo-1r.webp', 1400, 934, 'Kır düğününden salona, her mekânda sahnedeyiz',
  "İstanbul, Ankara, İzmir, Bursa, Kocaeli ve çevre illerde düğün salonlarında, otellerde ve kır bahçelerinde canlı müzik ve gösteri.",
  'bolgeler/istanbul/', 'Hizmet bölgeleri', 'Bahçe davetinde yan flüt, çello ve keman çalan trio'),
 ('img/duo-2r.webp', 1400, 1050, 'Tarihinizi yazın, teklifiniz hazır olsun',
  'Etkinlik tarihini, şehri ve istediğiniz hizmeti iletin; size özel teklifi hızlıca hazırlayıp WhatsApp üzerinden ulaşalım.',
  'sss/', 'Sık sorulan sorular', 'Siyah kıyafetli trio, çello, yan flüt ve kemanla davet bahçesinde'),
]

# Masaüstünde fotoğrafın hangi bölgesi ortada kalsın (yatay %, dikey %)
ODAK = {'img/bando-2.webp': '50% 34%', 'img/duo-9.webp': '50% 55%', 'img/duo-7.webp': '50% 60%',
        'img/duo-1r.webp': '50% 45%', 'img/duo-2r.webp': '50% 62%'}


def slider(R):
    sl = ''
    for i, (src, w, h, bas, alt, link, ltxt, aciklama) in enumerate(SLAYT):
        yuk = 'fetchpriority="high"' if i == 0 else 'loading="lazy"'
        etiket = 'h1' if i == 0 else 'h2'
        odak = ODAK.get(src, '50% 40%')
        kw = round(w * 800 / max(w, h))
        ss = f'srcset="{R}{kucuk(src)} {kw}w, {R}{src} {w}w" sizes="100vw"'
        if i:  # ilk slayt hemen, diğerleri sayfa yüklendikten sonra (site.js) gelir
            ss = 'data-' + ss.replace('" sizes=', '" data-sizes=')
            isrc = f'src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" data-src="{R}{src}" ' + ss
        else:
            isrc = f'src="{R}{src}" ' + ss
        sinif = 'sl' + (' on' if i == 0 else '') + (' dik' if h > w else '')
        sl += (f'<div class="{sinif}" role="group" aria-roledescription="slayt" aria-label="{i + 1} / {len(SLAYT)}"'
               + ('' if i == 0 else ' aria-hidden="true"') + '><div class="med">'
               + f'<img class="bg" {isrc} width="{w}" height="{h}" alt="" style="--op:{odak}" {yuk} decoding="async">'
               + f'<img class="fg" {isrc} width="{w}" height="{h}" alt="{E(aciklama)}" {yuk} decoding="async"></div>'
               + f'<div class="ic"><div class="tx"><{etiket}>{E(bas)}</{etiket}><p>{E(alt)}</p>'
               + f'<div class="cta"><a class="btn brass" href="{R}iletisim/">Hızlı teklif al</a><a class="btn ghost" href="{R}{link}">{E(ltxt)} →</a></div></div></div></div>')
    dots = ''.join(f'<button type="button" aria-label="{i + 1}. görsel"{" aria-current=\"true\"" if i == 0 else ""}><i></i></button>' for i in range(len(SLAYT)))
    return f'''<div class="slider" role="region" aria-roledescription="kayan görseller" aria-label="Öne çıkanlar">
    {sl}
    <div class="slalt"><div class="sldots">{dots}</div><button class="slpause" type="button" aria-label="Kaydırmayı durdur">❚❚</button></div>
    <button class="slok sol" type="button" aria-label="Önceki görsel">‹</button><button class="slok sag" type="button" aria-label="Sonraki görsel">›</button>
  </div>'''


def home(R):
    mini = ''.join(f'<a class="card" href="{R}hizmetler/{s["id"]}/"><h3>{E(s["n"])}</h3><p>{E(s["s"])}</p>'
                   + (f'<span class="t">{E(s["d"])}</span>' if s['d'] else '') + '</a>' for s in SVC)
    citycards = ''.join(f'<a class="card" href="{R}bolgeler/{SLUG[c]}/"><h3>{E(c)}</h3><p>{E(", ".join(s["n"] for s in BY_CITY[c]))}</p></a>' for c in ALL_CITIES)
    return f'''<section>
  {slider(R)}
  <div class="tipler"><div class="wrap"><span>Etkinlikleriniz:</span><ul class="types">{''.join(f'<li>{E(t)}</li>' for t in TYPES)}</ul></div></div>

  <div class="band"><div class="wrap">
    <div class="head"><div><h2>Neler yapıyoruz</h2><p>Her hizmetin ekibini, repertuvarını, süresini ve şehirlerini Hizmetler sayfasında bulabilirsiniz.</p></div><a class="btn ghost" href="{R}hizmetler/">Tüm hizmetler</a></div>
    <div class="grid">{mini}</div>
  </div></div>

  <div class="band" style="padding-top:0"><div class="wrap">
    <div class="head"><div><h2>Sahneden kareler</h2><p>Duo ve Trio ekibimiz davetlerde.</p></div><a class="btn ghost" href="{R}galeri/">Galeri</a></div>
    {shots('duo', R)}
  </div></div>

  <div class="band nightband"><div class="wrap">
    {GLOW.format(a='role="img" aria-label="Işıklı zaffe davulları"')}
    <div>
      <h2>Zaffe Show</h2>
      <p>Işıklı davullarla ritim, ışık ve hareketin birleştiği görsel bir giriş. Gelin ve damadın salona girdiği an için hazırlanır; darbukalı seçenekte ritme ek bir renk katılır.</p>
      <a class="btn brass" href="{R}zaffe-show/">Zaffe Show'u inceleyin</a>
    </div>
  </div></div>

  <div class="band"><div class="wrap">
    <div class="head"><div><h2>Hizmet verdiğimiz şehirler</h2><p>Her şehirde verdiğimiz hizmetler. Şehrinizi göremiyorsanız WhatsApp'tan sorabilirsiniz.</p></div><a class="btn ghost" href="{R}hizmetler/#sehirler">Ayrıntılar</a></div>
    <div class="grid">{citycards}</div>
  </div></div>

  <div class="band" style="background:var(--soft)"><div class="wrap">
    <div class="head"><h2>Rezervasyon dört adımda</h2><a class="btn ghost" href="{R}nasil-calisiyoruz/">Ayrıntılar</a></div>
    <ol class="steps">{steps_li()}</ol>
  </div></div>
</section>'''


def hizmet_maddesi(s, R, et, ek=''):
    dl = ''.join(f'<dt>{E(a)}</dt><dd>{E(b)}</dd>' for a, b in s['rows'])
    if s.get('flow'):
        dl += '<dt>Program akışı</dt><dd><ul>' + ''.join(f'<li>{E(x)}</li>' for x in s['flow']) + '</ul></dd>'
    dl += f'<dt>Şehirler</dt><dd>{cities_ul(s["cities"])}</dd>'
    media = ''
    if s.get('ph'):
        media = vids(s['ph'], R, 'margin:14px 0 0') + shots(s['ph'], R, style='margin-top:10px')
    return (f'''<article class="s{ek}" id="{s['id']}"><div><{et} class="h3"><a href="{R}hizmetler/{s['id']}/">{E(s['n'])}</a></{et}>{f'<span class="dur">{E(s["d"])}</span>' if s['d'] else ''}</div><div><dl>{dl}</dl>{f'<p style="margin:12px 0 0">{E(s["note"])}</p>' if s.get('note') else ''}{media}<div class="asks"><a class="ask" href="{R}hizmetler/{s['id']}/">Ayrıntılı bilgi →</a>{f'<a class="ask" href="{R}galeri/#{s["id"]}">Fotoğraf ve videolar →</a>' if GALERI.get(s['id']) else ''}<a class="ask" href="{R}iletisim/?hizmet={s['id']}">Teklif isteyin →</a></div></div></article>''')


def services(R):
    arts = []
    sv = {s['id']: s for s in SVC}
    for g, L in HZ_GRUP:
        arts.append(f'<div class="sgrup"><h2>{E(g)}</h2></div>' if g else '<div class="sgrup bos" aria-hidden="true"></div>')
        arts.extend(hizmet_maddesi(sv[i], R, 'h3' if g else 'h2', '' if g else ' one') for i in L)
    citylist = ''.join(f'<div class="card"><h3><a href="{R}bolgeler/{SLUG[c]}/">{E(c)}</a></h3><ul class="clist">' + ''.join(f'<li><a href="{R}hizmetler/{s["id"]}/">{E(s["n"])}</a></li>' for s in BY_CITY[c]) + '</ul></div>' for c in ALL_CITIES)
    return f'''<section>
  {ph_band('Hizmetler', 'Gelin alma bandosu, düğün bandosu, interaktif orkestra, zaffe davul şov ve daha fazlası. Etkinliğinize göre birkaç hizmeti aynı teklifte birleştirebiliriz.')}
  <div class="band"><div class="wrap svc">{''.join(arts)}</div></div>
  <div class="band" id="sehirler" style="background:var(--soft)"><div class="wrap">
    <h2>Şehirlere göre hizmetler</h2>
    <p style="color:var(--mut)">Etkinliğinizin yapılacağı şehirde verdiğimiz hizmetler.</p>
    <div class="grid">{citylist}</div>
  </div></div>
</section>'''


def zaffe(R):
    return f'''<section>
  <div class="band nightband"><div class="wrap">
    <div>
      <h1>Zaffe Show</h1>
      <p style="font-size:18px">Işıklı davullarla ritim, ışık ve hareketin birleştiği görsel zaffe şovu. Gelin ve damadın girişinde özel bir karşılama sunar.</p>
      <div class="cta">{btn_wa('Zaffe için yazın', 'Merhaba, Zaffe Show için teklif almak istiyorum.')}</div>
    </div>
    {GLOW.format(a='aria-hidden="true"')}
  </div></div>
  <div class="band" style="padding-bottom:0"><div class="wrap">
    <h2>Sahneden</h2>
    {vids('zaffe', R)}
  </div></div>
  <div class="band"><div class="wrap grid bes">
    <div class="card"><h3>Ne oluyor?</h3><p>Salonun ışıkları kısılır, ışıklı davullar ritmi başlatır ve çift bu ritimle karşılanır. Ritim, ışık ve hareket tek bir giriş anında birleşir.</p></div>
    <div class="card"><h3>Süre</h3><p>Zaffe gösterisi 30 dakikadır. Giriş anına ve program akışına göre planlanır.</p></div>
    <div class="card"><h3>Darbukalı seçenek</h3><p>Darbuka eklenen seçenekte ritme ek bir renk katılır.</p></div>
    <div class="card"><h3>Hangi etkinlikler?</h3><p>Düğün, nişan, kına ve gelin damat girişi olan her davet. Bando ya da orkestra ile aynı gece birleştirilebilir.</p></div>
    <div class="card"><h3>Hangi şehirler?</h3><p>Zaffe davul şov ekibimiz şu illerde hizmet verir:</p>{cities_ul(ZAFFE)}</div>
  </div></div>
</section>'''


def galeri_ogesi(o, R, key):
    if o['tip'] == 'video':
        return (f'<button type="button" class="gi vd" data-k="{key}" data-v="{R}{o["src"]}" aria-label="Videoyu aç: {E(o["alt"])}">'
                f'<img src="{R}{o["poster"]}" alt="{E(o["alt"])}" width="{o["w"]}" height="{o["h"]}" loading="lazy" decoding="async">'
                '<span class="oyn" aria-hidden="true"></span><span class="etk">Video</span></button>')
    return (f'<button type="button" class="gi" data-k="{key}" aria-label="Büyüt: {E(o["alt"])}">'
            f'<img src="{R}{kucuk(o["src"])}" data-b="{R}{o["src"]}" alt="{E(o["alt"])}" width="{o["w"]}" height="{o["h"]}" loading="lazy" decoding="async"></button>')


def gallery(R):
    sv = {s['id']: s for s in SVC}
    sira = [(g, i) for g, L in HZ_GRUP for i in L]
    tabs, pans = '', ''
    for n, (g, i) in enumerate(sira):
        s = sv[i]
        if n and sira[n - 1][0] != g:
            tabs += '<span class="gts" aria-hidden="true"></span>'
        tabs += (f'<a class="gt" role="tab" id="t-{i}" href="#{i}" aria-controls="{i}" aria-selected="false">'
                 f'{E(KISA.get(i, s["n"]))}<i aria-hidden="true">✓</i></a>')
        L = GALERI.get(i, [])
        nf = sum(o['tip'] == 'foto' for o in L); nv = len(L) - nf
        say = ' · '.join(x for x in (f'{nf} fotoğraf' if nf else '', f'{nv} video' if nv else '') if x)
        icerik = (f'<div class="ggrid">{"".join(galeri_ogesi(o, R, "g-" + i) for o in L)}</div>' if L else
                  f'<p class="gbos">Bu hizmetin fotoğraf ve videoları çok yakında burada. Şimdilik <a href="{IG}">Instagram hesabımıza</a> göz atabilirsiniz.</p>')
        ng, ni = sira[(n + 1) % len(sira)]
        pans += f'''<section class="gp" id="{i}" role="tabpanel" aria-labelledby="t-{i}" tabindex="-1">
      <div class="gph"><div><p class="gpk">{E(g or 'Öne çıkan gösteri')}{f' · {say}' if say else ''}</p><h2>{E(s['n'])}</h2><p>{E(s['s'])}</p></div>
        <div class="gpb"><button class="btn brass gsec" type="button" data-id="{i}" data-n="{E(s['n'])}" aria-pressed="false"><span class="ga">+ Bu hizmet için teklif al</span><span class="gb">✓ Teklif listesinde</span></button>
        <a class="ask" href="{R}hizmetler/{i}/">Hizmet ayrıntıları →</a></div></div>
      {icerik}
      <div class="gsonra"><span>Diğer hizmetlerimize de göz atın</span><a class="btn ghost" href="#{ni}">Sonraki: {E(KISA.get(ni, sv[ni]['n']))} →</a></div>
    </section>'''
    return f'''<section class="gsay">
  {ph_band('Galeri', 'Hizmetlerimizden fotoğraf ve videolar. Beğendiğiniz hizmetleri işaretleyin, hepsi için tek WhatsApp mesajıyla birlikte teklif isteyin.')}
  <div class="gtabs"><div class="gtw" role="tablist" aria-label="Hizmet galerileri">{tabs}</div></div>
  <div class="band"><div class="wrap gpan">
    {pans}
  </div></div>
  <div class="gbar" hidden data-tel="{PHONE}" data-url="{BASE}galeri/"><div class="gbw">
    <div class="gbl"><b><span class="gbn">0</span> hizmet seçildi</b><ul class="gbc"></ul></div>
    <a class="btn wa gbg" href="{wa()}" target="_blank" rel="noopener">{WA_ICON}<span class="gu">WhatsApp'tan teklif iste</span><span class="gk">Teklif iste</span></a>
  </div></div>
</section>'''


def how(R):
    flow = ''.join(f'<li><span class="n">{i+1}</span><div><h2 class="h3">{E(a)}</h2><p>{E(b)}</p></div></li>' for i, (a, b) in enumerate(STEPS))
    return f'''<section>
  {ph_band('Nasıl çalışıyoruz', 'Teklif almak birkaç mesaj sürer.')}
  <div class="band"><div class="wrap"><ol class="flow">{flow}</ol>
    <div class="cta">{btn_wa("WhatsApp'tan başlayın")}<a class="btn ghost" href="{R}iletisim/">Hızlı teklif al</a></div>
  </div></div>
</section>'''


def faq(R):
    items = ''.join(f'<details id="s{i}"><summary>{E(q)}</summary><p>{E(a)}</p></details>' for i, (q, a) in enumerate(FAQ, 1))
    return f'''<section>
  {ph_band('Sık sorulan sorular', "Burada yanıtını bulamadığınız soruyu WhatsApp'tan sorabilirsiniz.")}
  <div class="band"><div class="wrap faq" style="max-width:820px">{items}</div></div>
</section>'''


def contact(R):
    opts = '<option value="">Seçin</option>' + ''.join(f'<option>{E(t)}</option>' for t in TYPES) + '<option value="__x">Diğer (kendiniz yazın)</option>'
    assert set(ALL_CITIES) <= set(ILCE), set(ALL_CITIES) - set(ILCE)
    ilce_json = json.dumps({c: ILCE[c] for c in ALL_CITIES}, ensure_ascii=False)
    copts = '<option value="">Seçin</option>' + ''.join(f'<option>{E(c)}</option>' for c in ALL_CITIES) + '<option>Diğer</option>'
    picks = []
    for s in SVC:
        kad, durs = KADRO[s['id']]
        ko = ''.join(f'<option>{E(k)}</option>' for k in kad)
        so = ''.join(f'<option value="{m}">{E(sure_lab(s["id"], m))}</option>' for m in durs)
        picks.append(f'''<div class="pick" data-sid="{s['id']}" data-cities="{E('|'.join(s['cities']))}">
        <label class="pk"><input type="checkbox" value="{s['id']}"><span>{E(s['n'])}</span><small class="na">Bu şehirde yok</small></label>
        <div class="po" hidden><label>Kadro<select data-k>{ko}</select></label><label>Süre<select data-s>{so}</select></label></div>
      </div>''')
    return f'''<section>
  {ph_band('Hızlı teklif alın', "İstediklerinizi seçin, şehrinize özel teklifiniz hızlıca e-posta ya da WhatsApp ile size gelsin.")}
  <div class="band"><div class="wrap">
    <form class="form" id="f" novalidate data-endpoint="{E(ENDPOINT)}">
      <div class="two">
        <label>Adınız soyadınız *<input id="ad" autocomplete="name" required></label>
        <label>Telefon (WhatsApp) *<input id="tel" type="tel" inputmode="tel" autocomplete="tel" placeholder="05xx xxx xx xx" required></label>
      </div>
      <div class="two">
        <div class="fld"><label>Etkinlik türü *<select id="tur" required>{opts}</select></label>
          <label id="turxw" hidden>Etkinlik türünüz *<input id="turx" maxlength="80" placeholder="Örn. açılış, yıl dönümü"></label>
          <small class="req" data-for="tur" hidden>Etkinlik türünü seçmeden teklif oluşturulamaz.</small></div>
        <div class="fld"><label>Tarih *<input id="tarih" type="date" required></label>
          <small class="req" data-for="tarih" hidden>Tarih seçmeden teklif oluşturulamaz.</small></div>
      </div>
      <div class="two">
        <div class="fld"><label>Şehir *<select id="sehir" required>{copts}</select></label>
          <small class="req" data-for="sehir" hidden>Şehir seçmeden teklif oluşturulamaz.</small></div>
        <div class="fld"><label id="ilcew">İlçe *<select id="ilce" required data-ilce="{E(ilce_json)}"><option value="">Önce şehri seçin</option></select></label>
          <label id="ilcexw" hidden>Şehir ve ilçe *<input id="ilcex" maxlength="80" placeholder="Örn. Eskişehir, Odunpazarı"></label>
          <small class="req" data-for="ilce" hidden>İlçe seçmeden teklif oluşturulamaz.</small></div>
      </div>
      <label>Başlangıç saati (isteğe bağlı)<input id="saat" type="time"></label>
      <fieldset class="picks" id="hz"><legend>İstediğiniz hizmetler *</legend>
      {''.join(picks)}
      </fieldset>
      <label>Özel istekleriniz<textarea id="not" rows="3" placeholder="Misafir sayısı, istediğiniz şarkılar, program akışı, diğer istekler…"></textarea></label>
      <fieldset class="chips" id="kanal"><legend>Teklifiniz nereye gönderilsin? *</legend>
        <label><input type="radio" name="kanal" value="eposta" checked>E-posta</label>
        <label><input type="radio" name="kanal" value="whatsapp">WhatsApp</label>
      </fieldset>
      <label id="epw">E-posta adresiniz *<input id="eposta" type="email" inputmode="email" autocomplete="email" placeholder="ornek@mail.com"></label>
      <label class="hp" aria-hidden="true">Web sitesi<input id="web" tabindex="-1" autocomplete="off"></label>
      <label class="ok"><input type="checkbox" id="kvkk"><span>Teklif hazırlanması ve size ulaşılması için adımın, telefonumun ve e-postamın işlenmesini kabul ediyorum. *</span></label>
      <details class="kv"><summary>Kişisel verileriniz hakkında</summary><p>Formda paylaştığınız ad, telefon, e-posta ve etkinlik bilgileri yalnızca teklifinizin hazırlanması, size iletilmesi ve rezervasyon süreciyle ilgili sizinle iletişim kurulması amacıyla kullanılır, üçüncü kişilerle paylaşılmaz. Bilgilerinizin silinmesini istediğinizde WhatsApp'tan ya da telefonla bize ulaşabilirsiniz.</p></details>
      <p class="err" id="hata" role="alert" hidden></p>
      <div class="cta" style="margin-top:0"><button class="btn wa" type="submit" id="gonder">Teklif iste</button></div>
      <p class="fine">Teklif bilgilendirme amaçlıdır. Kesin rezervasyon için WhatsApp'tan bize yazmanız ve onayımız gerekir.</p>
    </form>
    <div class="done" id="tamam" hidden tabindex="-1"></div>
    <div class="contact">
      <div>WhatsApp ve telefon: <b><a href="tel:+{PHONE}">{PHONE_TXT}</a></b></div>
      <div>Instagram: <b><a href="{IG}">@bandoshow</a></b></div>
    </div>
  </div></div>
</section>'''


def notfound(R):
    return f'''<section>{ph_band('Sayfa bulunamadı', 'Aradığınız sayfa taşınmış ya da kaldırılmış olabilir.')}
  <div class="band"><div class="wrap cta"><a class="btn ghost" href="{BASE}">Ana sayfaya dönün</a>{btn_wa("WhatsApp'tan yazın")}</div></div></section>'''



# ---------------------------------------------------------------- hizmet ve şehir sayfaları (SEO)
from seo_icerik import HIZMET_METIN, SEHIR_METIN
SLUG = {'İstanbul': 'istanbul', 'Ankara': 'ankara', 'İzmir': 'izmir', 'Bursa': 'bursa', 'Kocaeli': 'kocaeli',
        'Sakarya': 'sakarya', 'Tekirdağ': 'tekirdag', 'Yalova': 'yalova', 'Manisa': 'manisa'}
SVC_BY_ID = {s['id']: s for s in SVC}
assert set(HIZMET_METIN) == set(SVC_BY_ID), set(SVC_BY_ID) ^ set(HIZMET_METIN)

EK_DE = {'İstanbul': "'da", 'Ankara': "'da", 'İzmir': "'de", 'Bursa': "'da", 'Kocaeli': "'de", 'Sakarya': "'da", 'Tekirdağ': "'da", 'Yalova': "'da", 'Manisa': "'da"}
EK_IN = {'İstanbul': "'un", 'Ankara': "'nın", 'İzmir': "'in", 'Bursa': "'nın", 'Kocaeli': "'nin", 'Sakarya': "'nın", 'Tekirdağ': "'ın", 'Yalova': "'nın", 'Manisa': "'nın"}

def svc_url(sid, R=''): return f'{R}hizmetler/{sid}/'
def city_url(c, R=''): return f'{R}bolgeler/{SLUG[c]}/'

def city_links(L, R):
    return '<ul class="cities">' + ''.join(f'<li><a href="{city_url(c, R)}">{E(c)}</a></li>' for c in srt(L)) + '</ul>'

def crumbs(R, items):
    li = [f'<a href="{R or "./"}">Ana sayfa</a>'] + [f'<a href="{R}{u}">{E(t)}</a>' if u else f'<span aria-current="page">{E(t)}</span>' for t, u in items]
    return '<div class="bc" role="navigation" aria-label="Sayfa yolu">' + ' <span aria-hidden="true">›</span> '.join(li) + '</div>'

def crumbs_ld(items):
    L = [("Ana sayfa", "")] + items
    return {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": i + 1, "name": t, "item": BASE + u} for i, (t, u) in enumerate(L)]}

def svc_faq(sid):
    s = SVC_BY_ID[sid]
    sehir = ', '.join(srt(s['cities']))
    return [(q, a.replace('{sehirler}', sehir)) for q, a in HIZMET_METIN[sid]['faq']]

def svc_body(sid):
    s, m = SVC_BY_ID[sid], HIZMET_METIN[sid]
    def body(R):
        kad, durs = KADRO[sid]
        parts = ''.join(f'<h2>{E(h)}</h2>' + ''.join(f'<p>{E(x)}</p>' for x in ps) for h, ps in m['parts'])
        media = (vids(s['ph'], R, 'margin:24px 0 0') + shots(s['ph'], R, style='margin-top:12px')) if s.get('ph') else ''
        faqs = ''.join(f'<details><summary>{E(q)}</summary><p>{E(a)}</p></details>' for q, a in svc_faq(sid))
        diger = ''.join(f'<a class="card" href="{svc_url(x["id"], R)}"><h3>{E(x["n"])}</h3><p>{E(x["s"])}</p></a>' for x in SVC if x['id'] != sid)
        return f'''<section>
  <div class="band ph"><div class="wrap">{crumbs(R, [("Hizmetler", "hizmetler/"), (s["n"], None)])}<h1>{E(m["h1"])}</h1><p>{E(m["lead"])}</p>
    <div class="cta"><a class="btn brass" href="{R}iletisim/?hizmet={sid}">Hızlı teklif al</a>{btn_wa("WhatsApp'tan yazın", f"Merhaba, {s['n']} için teklif almak istiyorum.")}</div></div></div>
  <div class="band"><div class="wrap sv">
    <article class="svtext">{parts}{media}</article>
    <aside class="side">
      <div class="card"><h3>Kadro seçenekleri</h3><ul class="lst">{''.join(f'<li>{E(k)}</li>' for k in kad)}</ul>
        <h3>Süre</h3><p>{E(', '.join(sure_lab(sid, x) for x in durs))}</p>
        <h3>Hizmet verdiğimiz şehirler</h3>{city_links(s["cities"], R)}
        <a class="btn brass" style="margin-top:16px;width:100%;justify-content:center" href="{R}iletisim/?hizmet={sid}">Hızlı teklif al</a></div>
    </aside>
  </div></div>
  <div class="band" style="background:var(--soft)"><div class="wrap faq" style="max-width:820px"><h2>{E(s["n"])} hakkında sık sorulanlar</h2>{faqs}</div></div>
  <div class="band"><div class="wrap"><h2>Diğer hizmetlerimiz</h2><div class="grid">{diger}</div></div></div>
</section>'''
    return body

def svc_ld(sid):
    s, m = SVC_BY_ID[sid], HIZMET_METIN[sid]
    return ld({"@context": "https://schema.org", "@type": "Service", "name": s['n'], "serviceType": s['n'],
               "description": m['desc'], "url": BASE + svc_url(sid), "provider": {"@id": BASE + "#isletme", "@type": "EntertainmentBusiness", "name": NAME, "telephone": "+" + PHONE},
               "areaServed": [{"@type": "City", "name": c} for c in srt(s['cities'])]}) + \
           ld(crumbs_ld([("Hizmetler", "hizmetler/"), (s['n'], svc_url(sid))])) + \
           ld({"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
               {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in svc_faq(sid)]})

def city_kind(c, kisa=False):
    ids = {s['id'] for s in BY_CITY[c]}
    k = []
    if ids & {'gelin-alma-bandosu', 'dugun-bandosu', 'bando-ekibi'}: k.append('Bando')
    if 'zaffe-davul-sov' in ids: k.append('Zaffe')
    if 'interaktif-orkestra' in ids: k.append('Orkestra')
    if 'duo-trio' in ids: k.append('Duo ve Trio')
    if 'davul-zurna' in ids: k.append('Davul Zurna')
    if 'dj' in ids: k.append('DJ')
    if kisa: k = k[:3]
    return k[0] if len(k) == 1 else ', '.join(k[:-1]) + ' ve ' + k[-1]

def city_body(c):
    def body(R):
        cards = ''.join(f'<a class="card" href="{svc_url(x["id"], R)}"><h3>{E(c)} {E(x["n"])}</h3><p>{E(x["s"])}</p>'
                        + (f'<span class="t">{E(x["d"])}</span>' if x['d'] else '') + '</a>' for x in BY_CITY[c])
        ilceler = ILCE.get(c, [])
        return f'''<section>
  <div class="band ph"><div class="wrap">{crumbs(R, [("Hizmetler", "hizmetler/"), (c, None)])}<h1>{E(c)} {E(city_kind(c))} Ekibi</h1><p>{E(SEHIR_METIN[c])}</p>
    <div class="cta"><a class="btn brass" href="{R}iletisim/">Hızlı teklif al</a>{btn_wa("WhatsApp'tan yazın", f"Merhaba, {c} için teklif almak istiyorum.")}</div></div></div>
  <div class="band"><div class="wrap"><h2>{E(c + EK_DE[c])} verdiğimiz hizmetler</h2><div class="grid">{cards}</div></div></div>
  <div class="band" style="background:var(--soft)"><div class="wrap"><h2>{E(c)} ilçeleri</h2>
    <p style="color:var(--mut)">{E(c + EK_IN[c])} şu ilçelerinde sahne alıyoruz. Teklif formunda ilçenizi seçtiğinizde size özel fiyat teklifiniz hızlıca gelir.</p>
    <ul class="ilce">{''.join(f'<li>{E(x)}</li>' for x in ilceler)}</ul></div></div>
  <div class="band"><div class="wrap"><h2>Diğer şehirler</h2>{city_links([x for x in ALL_CITIES if x != c], R)}</div></div>
</section>'''
    return body

def city_meta(c):
    ids = {x['id'] for x in BY_CITY[c]}
    L = [n for i, n in [('gelin-alma-bandosu', 'gelin alma ve düğün bandosu'), ('zaffe-davul-sov', 'zaffe davul şov'),
                        ('interaktif-orkestra', 'interaktif orkestra'), ('duo-trio', 'Duo ve Trio'), ('davul-zurna', 'davul zurna'), ('dj', 'DJ')] if i in ids][:4]
    if len(L) == 1: L = ['gelin alma bandosu', 'düğün bandosu', 'kurumsal etkinlik bandosu']
    names = ', '.join(L[:-1]) + ' ve ' + L[-1]
    return (f'{c} {city_kind(c, True)} Ekibi | Bando Show',
            f'{c} ve ilçelerinde {names}. Düğün ve etkinlikleriniz için hızlı teklif alın.')

def about(R):
    hz = ''.join(f'<li><a href="{R}hizmetler/{x["id"]}/">{E(x["n"])}</a></li>' for x in SVC)
    su = lambda i: svc_url(i, R)
    return f'''<section>
  <div class="band ph"><div class="wrap">{crumbs(R, [("Hakkımızda", None)])}<h1>Hakkımızda</h1>
    <p>2018'den beri düğün, nişan, kına, sünnet ve kurumsal etkinliklerde canlı müzik ve gösterilerimizle sizlerin en mutlu günlerine eşlik ediyoruz.</p></div></div>
  <div class="band"><div class="wrap">
    <ul class="stats"><li><b>2018</b><span>yılından beri sahnedeyiz</span></li><li><b>{len(ALL_CITIES)}</b><span>şehirde hizmet veriyoruz</span></li><li><b>{len(SVC)}</b><span>farklı hizmet sunuyoruz</span></li></ul>
    <div class="sv" style="margin-top:clamp(28px,4vw,48px)"><article class="svtext">
      <h2>Biz kimiz?</h2>
      <p>Bando Show &amp; Zaffe Show, 2018'den bu yana düğün, nişan, kına, sünnet ve kurumsal etkinliklerde canlı müzik ve gösteri hizmeti veriyor. Yıllar içinde ailelerimizden ve misafirlerimizden gelen istekleri dinleyerek ekibimizi ve hizmetlerimizi geliştirdik. Bugün bando ekiplerimizden gösteri ve orkestra ekiplerimize, DJ performanslarından geleneksel ekiplerimize kadar etkinliğinizin ihtiyaç duyduğu her şeyi tek bir yerden sunuyoruz.</p>
      <h2>Neler yapıyoruz?</h2>
      <h3>Bando ekiplerimiz</h3>
      <p><a href="{su('gelin-alma-bandosu')}">Gelin alma bandosu</a> ile gelin evinin önünde damadı ve misafirleri karşılıyor, çifti müzikle uğurluyoruz. <a href="{su('dugun-bandosu')}">Düğün bandosu</a> ile salon girişini, çift karşılamasını ve oyun anlarını canlı müzikle coşturuyoruz. <a href="{su('bando-ekibi')}">Kurumsal etkinlikler için bando ekibimiz</a> ise açılışlar, lansmanlar, festivaller, şirket etkinlikleri, karşılamalar ve açık hava organizasyonlarında hareketli, gezici bir performans sunuyor.</p>
      <h3>Zaffe davul şov</h3>
      <p><a href="{su('zaffe-davul-sov')}">Zaffe davul şov</a> ekibimiz ışıklı davullarla gelin ve damadın salona girişini unutulmaz bir ana dönüştürüyor. Ritmi, ışıkları ve koreografisiyle salondaki herkesin gözünü çiftin üzerine topluyor.</p>
      <h3>İnteraktif orkestra</h3>
      <p><a href="{su('interaktif-orkestra')}">İnteraktif orkestramız</a> solistleriyle sevilen şarkıları canlı seslendiriyor, davetlilerinizi de şarkılara ve dansa katıyor. Repertuvarı davetinizin havasına göre birlikte belirliyoruz.</p>
      <h3>Duo ve Trio ekibi</h3>
      <p>Çello, keman ve yan flütten oluşan <a href="{su('duo-trio')}">Duo ve Trio ekibimiz</a> nikâh, kokteyl, yemek ve karşılama anlarına zarif bir canlı müzik eşliği katıyor.</p>
      <h3>DJ ve canlı eşlik</h3>
      <p><a href="{su('dj')}">DJ</a> hizmetimizle dans pistini gece boyunca canlı tutuyoruz. Dilerseniz kendi DJ'inize eşlik eden <a href="{su('saksafon-performansi')}">saksafon performansı</a> ya da <a href="{su('perkusyon-performansi')}">perküsyon performansı</a> ile eğlenceye canlı bir renk katıyoruz.</p>
      <h3>Geleneksel ekipler</h3>
      <p><a href="{su('davul-zurna')}">Davul zurna</a> ekibimiz karşılama, yürüyüş, kına ve oyun anlarına geleneksel coşkuyu taşıyor. <a href="{su('zeybek')}">Zeybek ekibimiz</a> ve <a href="{su('horon')}">horon ekibimiz</a> geleneksel kıyafetleriyle sahne alıyor; zeybek görsel ve etkileyici bir yöresel gösteri, horon ise misafirlerin de katıldığı hareketli bir halk oyunu gösterisi sunuyor.</p>
      <p>Bu hizmetleri tek tek ya da bir arada planlayabilir, etkinliğinize en uygun kadroyu birlikte belirleyebiliriz.</p>
      <p>Amacımız hep aynı: Kapıda karşılamadan salona girişe, ilk danstan son halaya kadar etkinliğinizin her anını canlı müzikle daha coşkulu ve unutulmaz kılmak.</p>
      <h2>Nelere önem veriyoruz?</h2>
      <p><b>Sizi dinlemek.</b> Her etkinlik farklı. Program akışını, süreyi ve şarkı isteklerinizi sizinle birlikte planlıyor, repertuvarımızı davetinize göre şekillendiriyoruz.</p>
      <p><b>Zamanında ve hazır olmak.</b> Program akışını önceden konuşuyor, ekibimizin planlanan saatte etkinlik yerinde hazır olmasına özen gösteriyoruz.</p>
      <p><b>Şeffaf teklif.</b> Fiyatımızı şehrinize ve seçtiğiniz kadroya göre hazırlıyoruz; ekibimizin ulaşımı fiyata dahil. Hızlı teklif formumuzla teklifiniz kısa sürede e-posta ya da WhatsApp ile size ulaşıyor.</p>
      <p><b>Kolay iletişim.</b> Teklifinizi aldıktan sonra WhatsApp'tan bize yazmanız ya da bizi aramanız yeterli; tarihinizi birlikte teyit ediyor, rezervasyonunuzu kapora ile kesinleştiriyoruz.</p>
      <h2>Hizmet verdiğimiz şehirler</h2>
      <p>{E(', '.join(ALL_CITIES[:-1]))} ve {E(ALL_CITIES[-1])} illerinde, bu illerin ilçelerindeki düğün salonları, oteller, kır bahçeleri, gelin evleri ve etkinlik alanlarında sahne alıyoruz.</p>
      {city_links(ALL_CITIES, R)}
    </article>
    <aside class="side"><div class="card"><h3>Hizmetlerimiz</h3><ul class="lst">{hz}</ul>
      <a class="btn brass" style="margin-top:16px;width:100%;justify-content:center" href="{R}iletisim/">Hızlı teklif al</a></div></aside></div>
  </div></div>
</section>'''


PAGES = [
 ('', 'Bando Show & Zaffe Show | Gelin Alma ve Düğün Bandosu, Zaffe Şov',
  "Gelin alma bandosu, düğün bandosu, interaktif orkestra ve ışıklı zaffe davul şov. İstanbul, Ankara, İzmir, Bursa, Kocaeli ve çevre illerde. WhatsApp: 0551 881 11 50",
  home, ld(ORG)),
 ('hizmetler/', 'Hizmetler | Gelin Alma Bandosu, Düğün Bandosu, Orkestra | Bando Show',
  'Gelin alma bandosu, düğün bandosu, kurumsal bando ekibi, interaktif orkestra, zaffe davul şov, Duo ve Trio, DJ, davul zurna, zeybek ve horon. Şehirlere göre hizmetler.',
  services, ''),
 ('zaffe-show/', 'Zaffe Show | Işıklı Davul Şov ile Gelin Damat Girişi | Bando Show',
  'Işıklı davullarla 30 dakikalık zaffe davul şov. İstanbul, Ankara, İzmir, Bursa, Kocaeli, Sakarya, Tekirdağ ve Yalova\'da gelin damat girişi.',
  zaffe, ''),
 ('galeri/', 'Galeri | Zaffe, Duo ve Trio ve Davul Zurna Videoları | Bando Show',
  'Bando Show ekiplerinin düğün, nişan ve davetlerden fotoğraf ve videoları: zaffe davul şov, Duo ve Trio ekibi ve gelin almada davul zurna.',
  gallery, ''),
 ('nasil-calisiyoruz/', 'Nasıl Çalışıyoruz | Teklif, Kapora, Rezervasyon | Bando Show',
  'Teklif almadan etkinlik gününe kadar süreç: bilgi, teklif, kapora ile rezervasyon ve etkinlik günü.',
  how, ''),
 ('sss/', 'Sık Sorulan Sorular | Şehirler, Kapora, Süreler | Bando Show',
  'Hizmet verdiğimiz şehirler, fiyat, kapora, ses ve ışık, gösteri süreleri ve etkinlik türleri hakkında sık sorulan sorular.',
  faq, ld({"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
      {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in FAQ]})),
 ('iletisim/', 'Teklif Al ve İletişim | Bando Show & Zaffe Show',
  'Tarih, şehir ve etkinlik türünü yazın; WhatsApp üzerinden teklifinizi hazırlayalım. Telefon: 0551 881 11 50.',
  contact, ''),
]
PAGES.insert(5, ('hakkimizda/', "Hakkımızda | 2018'den Beri Bando, Zaffe ve Orkestra | Bando Show",
  "2018'den beri düğün, nişan, kına, sünnet ve kurumsal etkinliklerde gelin alma bandosu, zaffe davul şov, orkestra ve Duo ve Trio ekipleriyle 9 şehirde hizmet veriyoruz.",
  about, ld({"@context": "https://schema.org", "@type": "AboutPage", "url": BASE + "hakkimizda/", "name": "Hakkımızda",
             "about": {"@id": BASE + "#isletme"}}) + ld(crumbs_ld([("Hakkımızda", "hakkimizda/")]))))
PAGES += [(svc_url(sid), HIZMET_METIN[sid]['title'], HIZMET_METIN[sid]['desc'], svc_body(sid), svc_ld(sid)) for sid in SVC_BY_ID]
PAGES += [(city_url(c), *city_meta(c), city_body(c), ld(crumbs_ld([("Hizmetler", "hizmetler/"), (c, city_url(c))]))) for c in ALL_CITIES]


def main():
    root = os.path.dirname(os.path.abspath(__file__))
    for path, title, desc, body, extra in PAGES:
        out = os.path.join(root, path, 'index.html')
        os.makedirs(os.path.dirname(out), exist_ok=True)
        open(out, 'w', encoding='utf-8').write(page(path, title, desc, body, extra))
    json.dump(arama_dizini(PAGES), open(os.path.join(root, 'assets', 'ara.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, separators=(',', ':'))
    # 404: GitHub Pages bunu her derinlikte gösterir, bu yüzden mutlak adresler kullanılır
    nf = page('', 'Sayfa bulunamadı | Bando Show', 'Aradığınız sayfa bulunamadı.', notfound)
    nf = nf.replace('href="assets/', f'href="{BASE}assets/').replace('src="assets/', f'src="{BASE}assets/') \
           .replace('href="img/', f'href="{BASE}img/').replace('href="./"', f'href="{BASE}"')
    import re
    nf = re.sub(r'href="(?!https?:|#|tel:|mailto:|/|\{)', f'href="{BASE}', nf)
    nf = nf.replace('<link rel="canonical"', '<meta name="robots" content="noindex">\n<link rel="x-canonical"')
    open(os.path.join(root, '404.html'), 'w', encoding='utf-8').write(nf)
    urls = ''.join(f'  <url><loc>{BASE}{p}</loc></url>\n' for p, *_ in PAGES)
    open(os.path.join(root, 'sitemap.xml'), 'w', encoding='utf-8').write(
        f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{urls}</urlset>\n')
    open(os.path.join(root, 'robots.txt'), 'w', encoding='utf-8').write(f'User-agent: *\nAllow: /\n\nSitemap: {BASE}sitemap.xml\n')
    print('Üretilen sayfalar:', ', '.join('/' + p for p, *_ in PAGES))


if __name__ == '__main__':
    main()
