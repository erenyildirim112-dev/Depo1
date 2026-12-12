# Otomatik teklif programı kurulumu

Bilgisayardan yapmak en kolayıdır; telefonda tarayıcıyı "masaüstü sitesi" moduna alın. Yaklaşık 10 dakika.

1. Teklif e-postalarının gideceği Google hesabıyla **script.google.com** adresini açın ve **Yeni proje**'ye basın. Proje adını `Bando Show Teklif Programı` yapın.
   (Tabloyu önceden açmanız gerekmez; program kurulumda "Bando Show Teklif Sistemi" tablosunu kendisi oluşturur. İsterseniz bir tablonun **Uzantılar → Apps Script** menüsünden de açabilirsiniz.)
2. Kodu kopyalamak için şu adresi açın, sayfadaki her şeyi seçip kopyalayın:
   https://raw.githubusercontent.com/erenyildirim112-dev/Depo1/claude/blissful-cannon-qld2b4/google/teklif-programi.gs
3. Açılan `Kod.gs` dosyasındaki her şeyi silin. Kopyaladığınız kodu yapıştırın. Kaydedin (💾).
4. Soldaki ⚙️ **Proje Ayarları**'nda **Saat dilimi**'ni `(GMT+03:00) İstanbul` yapın.
5. Fiyat verisi dosyası size verildiyse: **Dosyalar** yanındaki **+ → Komut dosyası** ile `FiyatVerisi` adında yeni bir dosya açın, içindekini silip size verilen metni yapıştırın, kaydedin.
6. Üstteki işlev listesinden **kurulum**'u seçip **Çalıştır**'a basın.
   - Google izin isteyecek: hesabınızı seçin → **Gelişmiş** → **… (güvenli değil) sayfasına git** → **İzin ver**. Bu uyarı, programı Google değil sizin yazdığınız için çıkar.
   - **Ayarlar**, **Fiyatlar** ve **Talepler** sayfalarıyla tablo oluşur. Alttaki **Yürütme günlüğü**'nde tablonun adresi yazar; tablo ayrıca Sheets uygulamanızda "Bando Show Teklif Sistemi" adıyla görünür.
7. Tablodaki **Ayarlar** sayfasında **Bildirim e-postası**'nı kontrol edin (yeni talepler buraya gelir).
8. Apps Script'te sağ üstte **Dağıt → Yeni dağıtım** → ⚙️ **Web uygulaması**:
   - Yürütme: **Ben**
   - Erişimi olanlar: **Herkes**
   - **Dağıt**'a basın ve çıkan **Web uygulaması URL'sini** (…/exec ile biter) kopyalayıp gönderin. Bu adres siteye eklenecek.
9. Deneme: işlev listesinden **deneme**'yi seçip **Çalıştır**'a basın. Bildirim adresinize bir deneme teklifi ve bir talep bildirimi gelmeli.

## Sonradan

- **Fiyat değiştirmek:** Tablodaki **Fiyatlar** sayfasında ilgili hücreyi değiştirin. Hemen geçerli olur. Boş hücre = o şehirde otomatik teklif yok, talep size "elle teklif" olarak gelir.
- **Otomatik gönderimi durdurmak:** **Ayarlar** → **Otomatik gönderim** = `Hayır`.
- **Kodu güncellemek:** Yeni kodu yapıştırıp kaydedin, sonra **Dağıt → Dağıtımları yönet → ✏️ → Sürüm: Yeni sürüm → Dağıt**. Adres değişmez.
