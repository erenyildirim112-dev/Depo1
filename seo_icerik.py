# -*- coding: utf-8 -*-
"""Hizmet ve şehir sayfalarının metinleri (SEO).

Her hizmet sayfası, o hizmet için Google'da sık aranan ifadeleri doğal bir dille kullanır.
Metinleri buradan düzenleyebilirsiniz; build.py bu dosyayı okuyup sayfaları üretir.

Alanlar:
  title  : tarayıcı sekmesi ve Google başlığı (en fazla ~60 karakter önerilir)
  desc   : Google'daki açıklama (en fazla ~155 karakter önerilir)
  h1     : sayfanın ana başlığı
  lead   : başlığın altındaki giriş cümlesi
  parts  : [(ara başlık, [paragraf, ...]), ...]
  faq    : [(soru, cevap), ...]
  aranan : sayfanın hedeflediği arama ifadeleri (sayfanın altında "İlgili aramalar" olarak görünür)
"""

HIZMET_METIN = {

 'gelin-alma-bandosu': dict(
  title='Gelin Alma Bandosu | Bando Takımı Kiralama | Bando Show',
  desc='Gelin alma bandosu: saksafon, trompet, davul ve trampetle gelin evinde 1 saatlik canlı müzik. İstanbul, Ankara, İzmir, Bursa ve çevre illerde. Hızlı teklif alın.',
  h1='Gelin Alma Bandosu',
  lead='Gelin evinin önünde damadı karşılayan, çifti müzikle uğurlayan canlı bando ekibi. Gelin alma gününüzü sokaktaki herkesin hatırlayacağı bir kutlamaya dönüştürüyoruz.',
  parts=[
   ('Gelin alma bandosu nedir?', [
     'Gelin alma bandosu, düğün sabahı ya da öğleden sonra gelin evine gelen damat ve ailesini canlı müzikle karşılayan, bando takımı olarak da bilinen müzik ekibidir. Saksafon, trompet, davul ve trampetten oluşan ekibimiz, gelin evinin kapısında eğlenceyi başlatır ve çiftinizi coşkulu bir şekilde uğurlar.',
     'Gelin alma müziği olarak sevilen Türkçe şarkılar, oyun havaları, Ankara ve Roman havaları, halaylar ve latin ezgileri çalıyoruz. Böylece hem gençler hem büyükler kapının önünde birlikte oynayıp eğlenebiliyor.']),
   ('Gelin alma programı nasıl ilerliyor?', [
     'Damat bey ve damat tarafı gelin evinin önüne geldiğinde bando ekibimiz onları müzikle karşılar ve kapı önünde ilk eğlence başlar.',
     'Ardından damat bey gelin evine müzikle uğurlanır. Gelin ve damat birlikte kapıdan çıkarken yine müzikle karşılanır; kapının önünde hep birlikte oynanır ve çiftimiz müziklerle arabaya kadar uğurlanır.']),
   ('Bando takımı kadroları', [
     'Gelin alma bandosunu 3, 4, 5 veya 6 müzisyenli kadrolarla sunuyoruz. En çok tercih edilen kadro; trampet, davul, saksafon ve trompetten oluşan 4 kişilik ekiptir. Daha kalabalık bir ses isteyenler için trombon ve klarnetli 5 ve 6 kişilik kadrolarımız var.']),
   ('Gelin alma bandosu fiyatları', [
     'Gelin alma bandosu fiyatı; kadro, şehir ve etkinlik tarihine göre değişir. Fiyatlarımıza ekibin etkinlik yerine ulaşımı dahildir. Teklif formunda tarih, şehir ve ilçeyi seçtiğinizde size özel fiyat teklifiniz hızlıca e-posta ya da WhatsApp ile gelir.']),
  ],
  faq=[
   ('Gelin alma bandosu ne kadar sürüyor?', 'Gelin alma bandomuz 1 saat sürüyor. Bu süre karşılama, kapı önündeki eğlence ve çiftin uğurlanması için genellikle yeterli oluyor.'),
   ('Gelin alma için kaç kişilik bando ekibi almalıyım?', 'En çok tercih edilen 4 kişilik ekiptir (saksafon, trompet, davul, trampet). Kalabalık bir aile ve geniş bir alan varsa 5 veya 6 kişilik kadro daha güçlü bir ses sağlar.'),
   ('Hangi şehirlerde gelin alma bandosu hizmeti veriyorsunuz?', '{sehirler} illerinde gelin alma bandosu hizmeti veriyoruz.'),
  ],
  aranan=['gelin alma bandosu', 'gelin alma bando takımı', 'bando takımı kiralama', 'gelin alma müziği', 'gelin evine bando', 'gelin alma bandosu fiyatları'],
 ),

 'dugun-bandosu': dict(
  title='Düğün Bandosu Kiralama | Salon Girişi Bando Ekibi | Bando Show',
  desc='Düğün bandosu ile salon girişi, çift karşılaması ve oyun anlarında canlı bando. 30, 45 dakika veya 1 saat. İstanbul, Ankara, İzmir, Bursa ve çevre illerde.',
  h1='Düğün Bandosu',
  lead='Düğün salonuna girişte, çiftin karşılanmasında ve misafirlerle oynanan anlarda canlı bando. Saksafon, trompet, davul ve trampetle düğününüzün enerjisini ilk dakikadan yükseltiyoruz.',
  parts=[
   ('Düğünde bando ne zaman çalar?', [
     'Düğün bandosu en çok gelin ve damadın salona girişinde, misafirlerin karşılanmasında ve düğünün en hareketli oyun anlarında tercih edilir. Bando ekibimiz salonda masaların arasında dolaşarak çalabildiği için misafirleriniz müziği yalnızca sahneden değil, hemen yanı başından duyar.',
     'Düğün bandosu açık hava ve kır düğünlerinde de çok etkilidir; ses sistemine ihtiyaç duymadan geniş alanlarda canlı bir atmosfer yaratır.']),
   ('Repertuvar', [
     'Sevilen Türkçe şarkılar, oyun havaları, Ankara ve Roman havaları, halaylar ve latin ezgileri çalıyoruz. Giriş şarkınız ya da özel bir parça isteğiniz varsa teklif formundaki özel istekler alanına yazabilirsiniz.']),
   ('Kadro ve süre seçenekleri', [
     'Düğün bando ekibimizi 4, 5 veya 6 müzisyenle sunuyoruz. Süre olarak 30 dakika, 45 dakika ve 1 saat seçenekleri var. Salon girişi ve kısa bir eğlence için 30 dakika, düğünün oyun bölümüne de eşlik etmesini istiyorsanız 45 dakika veya 1 saat uygun olur.']),
   ('Düğün bandosu kiralama ve fiyat', [
     'Düğün bandosu kiralarken fiyat kadro, süre ve şehre göre belirlenir; ekibin ulaşımı fiyata dahildir. Hızlı teklif formundan size özel fiyatı öğrenebilirsiniz.']),
  ],
  faq=[
   ('Düğün bandosu salonda nerede çalar?', 'Ekibimiz hareketli olduğu için salon girişinde, pistte ve masaların arasında dolaşarak çalabilir. Akışı salon görevlileriyle birlikte planlıyoruz.'),
   ('Gelin alma ve düğün bandosunu birlikte alabilir miyim?', 'Elbette. Aynı gün gelin alma bandosu ve düğün bandosunu tek teklifte birleştirebilirsiniz; formda iki hizmeti de seçmeniz yeterli.'),
   ('Hangi şehirlerde düğün bandosu hizmeti veriyorsunuz?', '{sehirler} illerinde düğün bandosu hizmeti veriyoruz.'),
  ],
  aranan=['düğün bandosu', 'düğün bando ekibi', 'düğün girişi bando', 'salon girişi bando', 'bando kiralama', 'kır düğünü bando'],
 ),

 'bando-ekibi': dict(
  title='Bando Ekibi Kiralama | Kurumsal, Açılış ve Karşılama | Bando Show',
  desc='Kurumsal etkinlik, açılış, lansman, festival ve karşılama için gezici bando ekibi. 1, 2 veya 3 saat. İstanbul, Ankara, İzmir, Bursa ve çevre illerde teklif alın.',
  h1='Kurumsal Etkinlikler İçin Bando Ekibi',
  lead='Mağaza açılışından şirket kutlamasına, festivalden okul törenine kadar kurumsal etkinliklerinize hareketli ve gezici bir bando ekibi getiriyoruz.',
  parts=[
   ('Hangi etkinlikler için uygun?', [
     'Açılış bandosu, karşılama bandosu, lansman ve tanıtım etkinlikleri, şirket yıl dönümleri, bayilik toplantıları, fuar alanları, festival ve sokak etkinlikleri, okul ve mezuniyet törenleri ile spor organizasyonları için bando ekibimizi tercih edebilirsiniz.',
     'Ekibimiz yürüyerek çalabildiği için misafirleri kapıda karşılayabilir, kortej önünde yürüyebilir ya da etkinlik alanında dolaşarak her noktaya müzik götürebilir.']),
   ('Ekip ve repertuvar', [
     'Saksafon, trompet, davul ve trampetten oluşan ekibimizi 4, 5 veya 6 müzisyenle sunuyoruz; kalabalık kadrolarda trombon ve klarnet de yer alır. Sevilen Türkçe şarkılar, oyun havaları, Ankara ve Roman havaları, halaylar ve latin ezgileri çalıyoruz. Kurumsal etkinliğinize özel bir marş ya da parça isteğiniz varsa birlikte planlayabiliriz.']),
   ('Süre seçenekleri', [
     'Kurumsal etkinlikler için 1 saat, 2 saat ve 3 saatlik programlar sunuyoruz. Kısa bir açılış karşılaması için 1 saat, gün boyu süren fuar ve festival etkinlikleri için 2 veya 3 saat uygun olur.']),
   ('Bando ekibi kiralama ve kurumsal teklif', [
     'Kurumsal etkinlik için bando ekibi kiralamak istiyorsanız teklif formunda etkinlik türünü, tarihi, şehri ve ilçeyi seçmeniz yeterli. Fiyatlarımıza ekibin ulaşımı dahildir, KDV ve stopaj ayrıca eklenir.']),
  ],
  faq=[
   ('Açılış için bando kiralayabilir miyim?', 'Elbette. Mağaza, şube ve işletme açılışlarında misafirleri karşılayan, kurdele kesimine eşlik eden bando ekibimizle hizmet veriyoruz.'),
   ('Bando ekibi açık alanda ses sistemi olmadan çalabilir mi?', 'Evet. Bando, ses sistemine ihtiyaç duymadan açık alanda duyulabilen güçlü bir müzik türüdür; bu yüzden festival ve sokak etkinlikleri için çok uygundur.'),
   ('Hangi şehirlerde kurumsal bando hizmeti veriyorsunuz?', '{sehirler} illerinde kurumsal etkinlikler için bando ekibi hizmeti veriyoruz.'),
  ],
  aranan=['kurumsal etkinlik bandosu', 'açılış bandosu', 'karşılama bandosu', 'bando ekibi kiralama', 'festival bandosu', 'mızıka takımı'],
 ),

 'interaktif-orkestra': dict(
  title='Düğün Orkestrası Kiralama | Solistli Canlı Müzik | Bando Show',
  desc='Solistli interaktif orkestra: Türkçe pop, yabancı hitler, oyun havaları ve halaylar. Düğün, nişan, kına ve davetlerde canlı müzik. 4 ile 7 kişilik kadrolar.',
  h1='İnteraktif Orkestra – Düğün ve Davetler İçin Canlı Müzik',
  lead='Solist eşliğinde saksafon, trompet ve perküsyonla sahnede olan, davetlilerinizi de şarkılara ortak eden canlı müzik orkestrası.',
  parts=[
   ('İnteraktif orkestra nedir?', [
     'İnteraktif orkestramız, yalnızca sahnede çalan bir grup değil; davetlileri pistte buluşturan, şarkılara eşlik ettiren ve gecenin enerjisini sürekli yüksek tutan canlı müzik ekibidir. Düğün orkestrası, nişan orkestrası ve kına gecesi orkestrası olarak tercih edildiği gibi kurumsal davet ve özel partilerde de sahne alıyor.']),
   ('Repertuvar', [
     'Türkçe pop, yabancı hit parçalar, oyun havaları ve halaylar çalıyoruz. Gecenin akışına göre romantik bir ilk dans parçasından halay ve oyun havalarına kadar geniş bir yelpazede program hazırlıyoruz.']),
   ('Orkestra kadroları', [
     '4 kişilik kadroda erkek solist, saksafon, trompet ve perküsyon; 5 kişilik kadroda bayan ya da erkek solist; 6 kişilik kadroda iki bayan ve bir erkek solist yer alır. 7 kişilik kadromuza gitar da eklenir.']),
   ('Set süreleri', [
     'Orkestrada standart set 45 dakikadır. 30 dakika, 45 dakika ve 1 saatlik tek set seçeneklerinin yanında 45 dakikalık 2 setten oluşan 2 saatlik program ve 45 dakikalık 3 setten oluşan düğün boyu program da sunuyoruz.']),
  ],
  faq=[
   ('Orkestra kendi ses sistemini getiriyor mu?', 'Düğün salonlarının çoğunda ses ve ışık sistemi bulunuyor; orkestramız bu sistemle uyumlu çalışır. Mekanınızda sistem yoksa ek ücretle temin edebiliriz.'),
   ('Şarkı listesi isteyebilir miyim?', 'Elbette. İlk dans şarkınızı ve özel anlarınız için düşündüğünüz parçaları teklif formundaki özel istekler alanına yazabilirsiniz.'),
   ('Hangi şehirlerde orkestra hizmeti veriyorsunuz?', '{sehirler} illerinde interaktif orkestra hizmeti veriyoruz.'),
  ],
  aranan=['düğün orkestrası', 'canlı müzik orkestra', 'solistli orkestra', 'nişan orkestrası', 'kına gecesi orkestra', 'orkestra kiralama'],
 ),

 'zaffe-davul-sov': dict(
  title='Zaffe Ekibi Kiralama | Işıklı Davul Show | Bando Show',
  desc='Zaffe ekibi: ışıklı davullarla gelin damat ve sünnet girişi, koreografi ve eğlence. 4, 5 ya da 6 ışıklı davul, isteğe göre darbuka. 30 dakikalık zaffe davul şov.',
  h1='Zaffe Davul Şov – Işıklı Davullarla Düğün Girişi',
  lead='Işıklı davullar, ritim ve koreografiyle gelin ve damadın salona girişini unutulmaz bir gösteriye dönüştüren zaffe ekibi.',
  parts=[
   ('Zaffe nedir?', [
     'Zaffe, gelin ve damadı davul ritimleri eşliğinde salona taşıyan, Orta Doğu kökenli coşkulu bir giriş geleneğidir. Bizim zaffe davul şovumuzda ışıklı davullar, ritim, ışık ve hareketi bir araya getirerek salonun ışıkları karardığında göz alıcı bir görsel şov yaratıyor.']),
   ('Zaffe girişi nasıl yapılıyor?', [
     'Zaffe ekibimiz önde, çiftimiz ya da sünnet ailesi arkada olacak şekilde enerjik ve gösterişli bir girişle salona giriyoruz. Sahneye birlikte çıkarak özel koreografimizi sergiliyor, ardından tüm misafirlerin katılımıyla popüler müzikler ve oyun havaları eşliğinde coşkulu bir eğlenceye geçiyoruz.',
     'Zaffe girişi düğün, nişan, kına gecesi ve sünnet düğünlerinde tercih ediliyor.']),
   ('Işıklı davul ekibi kadroları', [
     'Zaffe ekibi kiralarken 4, 5 veya 6 ışıklı davullu kadrolardan birini seçebilirsiniz. Her kadroya isteğe bağlı olarak 1 darbuka ekleyerek ritme ayrı bir renk katabiliyoruz. Zaffe davul şov 30 dakika sürüyor.']),
   ('Zaffe müzikleri', [
     'Gösterimizde giriş şarkısı olarak Bride and Groom ile başlayıp Misket, Kesik Çayır – Eywallah – İlvanlım, Para Bizde, Güzeller İçinden, Şaşkın Remix ve son parça olarak Lebanese Entry ile devam eden bir müzik akışı kullanıyoruz.']),
  ],
  faq=[
   ('Zaffe gösterisi ne kadar sürüyor?', 'Zaffe davul şovumuz 30 dakika sürüyor. Bu süre giriş, sahnedeki koreografi ve misafirlerle eğlence bölümünü kapsıyor.'),
   ('Sünnet düğünü için zaffe yapıyor musunuz?', 'Evet. Sünnet düğünlerinde ekibimiz önde, sünnet çocuğu ve ailesi arkada olacak şekilde girişi yapıyoruz.'),
   ('Hangi şehirlerde zaffe hizmeti veriyorsunuz?', '{sehirler} illerinde zaffe davul şov hizmeti veriyoruz.'),
  ],
  aranan=['zaffe', 'zaffe ekibi', 'zaffe ekibi kiralama', 'davul show', 'ışıklı davul', 'ışıklı davul show', 'zaffe davul', 'düğün girişi zaffe', 'sünnet düğünü zaffe'],
 ),

 'duo-trio': dict(
  title='Keman Çello Düo ve Trio Kiralama | Nikah Müziği | Bando Show',
  desc='Çello, keman ve yan flütle düo ve trio: nikah töreni, kokteyl, nişan ve kurumsal davetler için zarif canlı müzik. 1, 2 veya 3 saat. Hızlı teklif alın.',
  h1='Duo / Trio Ekibi – Nikah ve Kokteyl İçin Canlı Müzik',
  lead='Çello, keman ve yan flütle nikah töreninize, kokteylinize ya da davetinize zarif ve kulağa hoş bir atmosfer getiren canlı müzik ekibi.',
  parts=[
   ('Nikah için canlı müzik', [
     'Nikah töreni, misafirlerin karşılandığı kokteyl ve yemek bölümü gibi sakin anlarda yaylı ve üflemeli çalgıların sesi davete şıklık katar. Keman çello düomuz ve trio ekibimiz, nikah müziği olarak ve kır düğünleri, bahçe davetleri, otel ve restoran organizasyonlarında tercih ediliyor.']),
   ('Kadro seçenekleri', [
     'Üç farklı kadro sunuyoruz: çello ve keman düo, çello ve yan flüt düo ile çello, keman ve yan flütten oluşan trio. Mekanınıza ve davetinizin tarzına göre size en uygun kadroyu birlikte seçebiliriz.']),
   ('Süre seçenekleri', [
     'Düo ve trio ekibimiz 1 saat, 2 saat ve 3 saatlik programlarla hizmet veriyor. Nikah töreni ve kısa bir karşılama için 1 saat, kokteyl ve yemek boyunca müzik isteyenler için 2 veya 3 saat uygun olur.']),
  ],
  faq=[
   ('Nikahta hangi parçalar çalınabiliyor?', 'Klasik eserlerden sevilen pop şarkılarının yaylı düzenlemelerine kadar geniş bir repertuvar sunuyoruz. Nikah girişiniz için özel bir parça isterseniz formda belirtebilirsiniz.'),
   ('Açık havada çalabiliyor musunuz?', 'Evet. Bahçe, kır ve havuz başı davetlerinde de sahne alıyoruz.'),
   ('Hangi şehirlerde düo ve trio hizmeti veriyorsunuz?', '{sehirler} illerinde Duo / Trio ekibimizle hizmet veriyoruz.'),
  ],
  aranan=['keman çello düo', 'nikah müziği', 'nikah için canlı müzik', 'yaylı trio', 'kokteyl müziği', 'düğün için keman'],
 ),

 'dj': dict(
  title='Düğün DJ | DJ Kiralama İstanbul, DJ + Saksafon | Bando Show',
  desc="İstanbul'da düğün, nişan, kına ve parti için profesyonel DJ. DJ, DJ + saksafon veya DJ + perküsyon seçenekleri; 1 ile 4 saat arası programlar.",
  h1="Düğün ve Etkinlikler İçin DJ – İstanbul",
  lead="Etkinliğinizin akışına göre hazırlanan, dans pistini gece boyu dolu tutan profesyonel DJ performansı. İsterseniz canlı saksafon ya da perküsyon eşliğiyle.",
  parts=[
   ('DJ hizmetimiz', [
     "Düğün DJ'i, nişan, kına gecesi, doğum günü, mezuniyet ve şirket partileri için DJ hizmeti veriyoruz. Gecenin farklı bölümlerine göre müzik seçimini yaparak giriş, ilk dans, eğlence ve kapanış anlarını sizin için planlıyoruz."]),
   ('DJ + saksafon ve DJ + perküsyon', [
     "Sahne enerjisini artırmak isteyenler için DJ'e eşlik eden canlı saksafon ya da perküsyon seçenekleri sunuyoruz. DJ'in çaldığı parçalara canlı enstrüman eklendiğinde dans anları çok daha etkileyici hale geliyor."]),
   ('Süre seçenekleri', [
     'DJ hizmetimizi 1, 2, 3 ve 4 saatlik programlarla sunuyoruz.']),
  ],
  faq=[
   ('DJ ekipmanı getiriyor musunuz?', 'Ses ve ışık sistemi genellikle mekanda bulunuyor. Mekanınızda sistem yoksa ek ücretle temin edebiliriz.'),
   ('Hangi şehirde DJ hizmeti veriyorsunuz?', "DJ hizmetimizi İstanbul'un tüm ilçelerinde veriyoruz."),
  ],
  aranan=['düğün dj', 'dj kiralama istanbul', 'dj saksafon', 'dj perküsyon', 'nişan dj', 'parti dj'],
 ),

 'saksafon-performansi': dict(
  title="Saksafon Performansı | DJ Eşliğinde Canlı Saksafon | Bando Show",
  desc="Kendi DJ'inizin müziğine canlı saksafonla eşlik: düğün, nişan, kokteyl ve partilerde 1 saatlik saksafon performansı. İstanbul'da hızlı teklif alın.",
  h1="Saksafon Performansı (DJ'inize Eşlik Olarak)",
  lead="Etkinliğinizde zaten bir DJ varsa, onun çaldığı müziğe canlı saksafonla eşlik ederek dans anlarına ayrı bir enerji katıyoruz.",
  parts=[
   ('Canlı saksafon ile DJ performansı', [
     "Düğün saksafoncusu olarak DJ'inizin setine canlı saksafon ekliyoruz. Saksafonun sıcak ve güçlü sesi, sevilen parçaların nakaratlarında ve dans pistinin en kalabalık anlarında misafirlerin dikkatini hemen çekiyor.",
     'Saksafon performansı düğün, nişan, kına, kokteyl, şirket partisi ve doğum günü gibi etkinliklerde tercih ediliyor.']),
   ('Süre', [
     'Saksafon performansımız 1 saat sürüyor. Performansın gecenin hangi bölümünde yapılacağını DJ\'iniz ve sizinle birlikte planlıyoruz.']),
  ],
  faq=[
   ("Kendi DJ'imiz yoksa ne yapabiliriz?", 'DJ + saksafon seçeneğimizle hem DJ hem saksafon performansını birlikte sunabiliyoruz.'),
   ('Hangi şehirde saksafon performansı veriyorsunuz?', "Saksafon performansımızı İstanbul'un tüm ilçelerinde sunuyoruz."),
  ],
  aranan=['saksafon performansı', 'düğün saksafoncu', 'saksafoncu kiralama', 'dj eşliğinde saksafon', 'canlı saksafon'],
 ),

 'perkusyon-performansi': dict(
  title="Perküsyon Performansı | DJ Eşliğinde Canlı Perküsyon | Bando Show",
  desc="Kendi DJ'inizin müziğine canlı perküsyonla eşlik: düğün, nişan ve partilerde 1 saatlik ritim performansı. İstanbul'da hızlı teklif alın.",
  h1="Perküsyon Performansı (DJ'inize Eşlik Olarak)",
  lead="DJ'inizin çaldığı müziğe canlı perküsyonla eşlik ederek dans pistini hareketlendiren ritim performansı.",
  parts=[
   ('Canlı perküsyon ile DJ performansı', [
     "Perküsyonistimiz, DJ'inizin setine canlı ritim ekleyerek parçaları daha güçlü ve hareketli hale getiriyor. Canlı perküsyonun görsel etkisi de pistteki misafirlerin enerjisini yükseltiyor.",
     'Perküsyon performansı düğün, nişan, kına, şirket partisi ve özel partilerde tercih ediliyor.']),
   ('Süre', [
     'Perküsyon performansımız 1 saat sürüyor. Performansın zamanlamasını DJ\'iniz ve sizinle birlikte planlıyoruz.']),
  ],
  faq=[
   ("Kendi DJ'imiz yoksa ne yapabiliriz?", 'DJ + perküsyon seçeneğimizle hem DJ hem perküsyon performansını birlikte sunabiliyoruz.'),
   ('Hangi şehirde perküsyon performansı veriyorsunuz?', "Perküsyon performansımızı İstanbul'un tüm ilçelerinde sunuyoruz."),
  ],
  aranan=['perküsyon performansı', 'dj perküsyon', 'canlı perküsyon', 'düğün perküsyon'],
 ),

 'davul-zurna': dict(
  title="Davul Zurna Kiralama İstanbul | Davul Zurna Ekibi | Bando Show",
  desc="İstanbul'da davul zurna ekibi: gelin alma, karşılama, kına, sünnet ve asker uğurlama için geleneksel davul zurna. 30 dakika, 1 veya 2 saat.",
  h1="Davul Zurna Ekibi – İstanbul",
  lead="Geleneksel davul ve zurnayla karşılama, yürüyüş ve oyun anlarına eşlik eden canlı ekip. Gelin almadan sünnete, kınadan asker uğurlamaya kadar.",
  parts=[
   ('Davul zurna ne zaman tercih edilir?', [
     'Davul zurna; gelin alma, düğün ve kına gecesi karşılamaları, sünnet düğünleri, asker uğurlama, köy ve memleket düğünleri ile açılış ve festival gibi açık hava etkinliklerinde en çok tercih edilen geleneksel müzik ekibidir.',
     'Ekibimiz misafirleri kapıda karşılayabilir, kortejin önünde yürüyebilir ve halay, oyun havası anlarında meydanı coşturabilir.']),
   ('Süre seçenekleri', [
     'Davul zurna ekibimizi 30 dakika, 1 saat ve 2 saatlik programlarla sunuyoruz.']),
  ],
  faq=[
   ('Gelin almada davul zurna mı bando mu?', 'Geleneksel bir hava istiyorsanız davul zurna, daha modern ve hareketli bir sunum istiyorsanız bando tercih ediliyor. İkisini aynı gün farklı anlarda da kullanabilirsiniz.'),
   ('Hangi şehirde davul zurna hizmeti veriyorsunuz?', "Davul zurna ekibimizle İstanbul'un tüm ilçelerinde hizmet veriyoruz."),
  ],
  aranan=['davul zurna', 'davul zurna ekibi', 'davul zurna kiralama istanbul', 'gelin alma davul zurna', 'asker uğurlama davul zurna'],
 ),

 'zeybek': dict(
  title="Zeybek Ekibi | Düğün ve Etkinliklerde Zeybek Gösterisi | Bando Show",
  desc="İstanbul'da düğün, nişan, kına ve kurumsal etkinlikler için zeybek ekibi. Yöresel kıyafetlerle 15 dakikalık zeybek gösterisi. Hızlı teklif alın.",
  h1="Zeybek Ekibi – İstanbul",
  lead="Ege'nin efe ruhunu etkinliğinize taşıyan, yöresel ve görsel bir sahne sunumu.",
  parts=[
   ('Zeybek gösterisi', [
     'Zeybek ekibimiz düğün, nişan, kına gecesi, sünnet ve kurumsal etkinliklerde sahne alarak davetinize yöresel bir renk katıyor. Ağır ve vakur figürleriyle zeybek oyunu, özellikle Egeli aileler ve memleket hasreti çekenler için en duygusal anlardan biri oluyor.']),
   ('Süre', ['Zeybek gösterimiz 15 dakika sürüyor.']),
  ],
  faq=[
   ('Hangi şehirde zeybek ekibi hizmeti veriyorsunuz?', "Zeybek ekibimizle İstanbul'un tüm ilçelerinde hizmet veriyoruz."),
  ],
  aranan=['zeybek ekibi', 'zeybek gösterisi', 'düğünde zeybek', 'zeybek ekibi kiralama'],
 ),

 'horon': dict(
  title="Horon Ekibi | Düğünde Karadeniz Horon Gösterisi | Bando Show",
  desc="İstanbul'da düğün, nişan, kına ve etkinlikler için Karadeniz horon ekibi. 30 dakikalık hareketli horon gösterisi, misafir katılımıyla. Hızlı teklif alın.",
  h1="Horon Ekibi – İstanbul",
  lead="Karadeniz'in coşkusunu etkinliğinize getiren, katılımı yüksek ve hareketli bir halk oyunu gösterisi.",
  parts=[
   ('Horon gösterisi', [
     'Horon ekibimiz düğün, nişan, kına gecesi ve kurumsal etkinliklerde sahne alarak salonun enerjisini bir anda yükseltiyor. Gösterinin ardından misafirlerinizi de horona davet ederek herkesi pistte buluşturuyoruz.']),
   ('Süre', ['Horon gösterimiz 30 dakika sürüyor.']),
  ],
  faq=[
   ('Hangi şehirde horon ekibi hizmeti veriyorsunuz?', "Horon ekibimizle İstanbul'un tüm ilçelerinde hizmet veriyoruz."),
  ],
  aranan=['horon ekibi', 'karadeniz horon ekibi', 'düğünde horon', 'horon gösterisi'],
 ),
}


# Şehir sayfaları: her şehir için kısa, o şehre özgü bir giriş
SEHIR_METIN = {
 'İstanbul': "İstanbul'un Avrupa ve Anadolu yakasındaki bütün ilçelerinde; düğün salonlarında, otellerde, kır bahçelerinde, yalılarda ve gelin evlerinde sahne alıyoruz. Gelin alma bandosundan zaffe girişine, davul zurnadan DJ'e kadar bütün hizmetlerimizi İstanbul'da sunuyoruz.",
 'Ankara': "Ankara'da düğün, nişan, kına, sünnet ve kurumsal etkinlikleriniz için bando, zaffe, orkestra ve Duo / Trio ekiplerimizle hizmet veriyoruz. Çankaya'dan Keçiören'e, Etimesgut'tan Gölbaşı'na kadar Ankara'nın ilçelerine geliyoruz.",
 'İzmir': "İzmir'de kır düğünlerinden otel davetlerine, gelin evinden kurumsal etkinliklere kadar bando, zaffe, orkestra ve Duo / Trio ekiplerimizle yanınızdayız. Karşıyaka'dan Bornova'ya, Urla'dan Çeşme'ye İzmir'in ilçelerinde sahne alıyoruz.",
 'Bursa': "Bursa'da gelin alma bandosu, düğün bandosu, zaffe davul şov, interaktif orkestra ve Duo / Trio ekiplerimizle hizmet veriyoruz. Nilüfer, Osmangazi, Yıldırım ve Mudanya başta olmak üzere Bursa'nın ilçelerine geliyoruz.",
 'Kocaeli': "Kocaeli'de düğün, nişan ve kurumsal etkinlikleriniz için bando, zaffe, orkestra ve Duo / Trio ekiplerimizle hizmet veriyoruz. İzmit, Gebze, Kartepe, Başiskele ve Gölcük dahil Kocaeli'nin bütün ilçelerine geliyoruz.",
 'Sakarya': "Sakarya'da gelin alma, düğün, nişan ve kurumsal etkinlikleriniz için bando, zaffe, orkestra ve Duo / Trio ekiplerimizle yanınızdayız. Adapazarı, Serdivan, Sapanca ve Akyazı başta olmak üzere Sakarya'nın ilçelerinde sahne alıyoruz.",
 'Tekirdağ': "Tekirdağ'da düğün, gelin alma ve kurumsal etkinlikler için bando, zaffe ve interaktif orkestra ekiplerimizle hizmet veriyoruz. Çorlu, Çerkezköy, Süleymanpaşa, Kapaklı ve Ergene dahil Tekirdağ'ın ilçelerine geliyoruz.",
 'Yalova': "Yalova'da kır düğünlerinden otel davetlerine kadar bando, zaffe, orkestra ve Duo / Trio ekiplerimizle hizmet veriyoruz. Yalova merkezden Çınarcık, Termal, Altınova ve Armutlu'ya kadar bütün ilçelere geliyoruz.",
 'Manisa': "Manisa'da gelin alma bandosu, düğün bandosu ve kurumsal etkinlikler için bando ekibimizle hizmet veriyoruz. Şehzadeler, Yunusemre, Akhisar, Turgutlu ve Salihli başta olmak üzere Manisa'nın ilçelerine geliyoruz.",
}
