# Otomatik teklif programı kurulumu

Bilgisayardan yapmak en kolayıdır; telefonda tarayıcıyı "masaüstü sitesi" moduna alın. Yaklaşık 10 dakika.

1. Teklif e-postalarının gideceği Google hesabıyla **sheets.google.com** adresini açın ve **boş bir tablo** oluşturun. Adını `Bando Show Teklif Sistemi` yapın.
2. Menüden **Uzantılar → Apps Script**'i açın.
3. Açılan `Kod.gs` dosyasındaki her şeyi silin. Bu depodaki `google/teklif-programi.gs` dosyasının tamamını kopyalayıp yapıştırın. Kaydedin (💾).
4. Soldaki ⚙️ **Proje Ayarları**'nda **Saat dilimi**'ni `(GMT+03:00) İstanbul` yapın.
5. Fiyat verisi dosyası size verildiyse: **Dosyalar** yanındaki **+ → Komut dosyası** ile `FiyatVerisi` adında yeni bir dosya açın, içindekini silip size verilen metni yapıştırın, kaydedin.
6. Üstteki işlev listesinden **kurulum**'u seçip **Çalıştır**'a basın.
   - Google izin isteyecek: hesabınızı seçin → **Gelişmiş** → **… (güvenli değil) sayfasına git** → **İzin ver**. Bu uyarı, programı Google değil sizin yazdığınız için çıkar.
   - Tabloda **Ayarlar**, **Fiyatlar** ve **Talepler** sayfaları oluşur.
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
