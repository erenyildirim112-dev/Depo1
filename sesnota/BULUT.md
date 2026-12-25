# sesnota'yı buluta kurmak ve Nota Defteri'ne bağlamak

sesnota, şarkıyı parçalara ayırmak için (Demucs) güçlü bir bilgisayar ister; telefonda çalışmaz. Bu
rehber onu bir bulut bilgisayarında çalıştırır. Nota Defteri şarkıyı oraya gönderir; gelen vokal, bas,
eşlik ve akorları partisyon olarak yazar. Bütün adımlar telefondan yapılabilir (Safari yeterli).

İki yol var:

| | A. GitHub Codespaces | B. Hugging Face Spaces |
|---|---|---|
| Ücret | **Ücretsiz** (aylık kota içinde) | Docker Space için **PRO** üyelik gerekir |
| Hesap | Var olan GitHub hesabınız | Hugging Face hesabı |
| Kullanım | Şarkı işleyeceğiniz zaman bir bağlantıyla açarsınız; 30 dk boşta kalınca kendisi durur | Hep açık (iki gün kullanılmazsa uyur) |
| Kurulum | Tek bağlantı; ilk açılış 5–10 dk | Dosya ekleme ve derleme; 20–30 dk |

Önerilen yol **A**'dır.

## A. GitHub Codespaces (ücretsiz)

GitHub, kişisel hesaplara her ay ücretsiz Codespaces kullanımı verir: 120 çekirdek-saat ve 15 GB
depolama. sesnota'nın kullandığı 2 çekirdekli makinede bu, ayda yaklaşık **60 saat** çalışma demektir.
Kalanı <https://github.com/settings/billing> sayfasında görünür.

### A1. Codespace'i açın

GitHub'a Safari'de giriş yapmış olarak şu bağlantıya dokunun:

<https://codespaces.new/erenyildirim112-dev/Depo1/tree/claude/nota-defteri-pwa-setup-95duvh?quickstart=1>

**Create new codespace** düğmesine basın (makine türü sorulursa **2-core**). Bağlantı açılmazsa:
github.com'da Depo1 deposunu açın, dal olarak `claude/nota-defteri-pwa-setup-95duvh`'yi seçin,
**Code** → **Codespaces** → **Create codespace on claude/…**.

Ekran küçük gelirse Safari'nin adres çubuğundaki **aA** menüsünden **Masaüstü Web Sitesi İste**'yi seçin.

### A2. Kurulumu bekleyin

Tarayıcıda bir kod düzenleyici açılır ve **sesnota sunucusu** sayfasını gösterir. İlk açılışta
sunucu kendini kurar (ses araçları, torch, sesnota, Demucs modeli); 5–10 dakika sürer ve sayfa her
adımda kendiliğinden güncellenir. Sekmeyi bu sırada kapatmayın.

Sayfada **✅ Sunucu çalışıyor** ve **Port 7860 herkese açık ✓** yazınca hazırdır.

### A3. Nota Defteri'ne bağlayın

- **Safari'de kullanıyorsanız:** sayfadaki **👉 Nota Defteri'ne bağla** bağlantısına dokunun (açılmak
  için izin sorulursa **Open**). Nota Defteri açılır ve "Bu bağlantı … sesnota sunucusunu … olarak
  ayarlıyor" der; **Bağlan**'a basın. Bağlantı denenir ve **Sesten nota** penceresi açılır.
- **Ana ekrana eklenmiş Nota Defteri'ni kullanıyorsanız:** iPhone'da ana ekran uygulamasının ayarları
  Safari'den ayrıdır. **👉 Nota Defteri'ne bağla** bağlantısına basılı tutup **Bağlantıyı Kopyala**'yı
  seçin. Ana ekrandaki Nota Defteri'nde **Sesten nota** → **Sunucu ayarı** → **Sunucu adresi** alanına
  yapıştırın → **Kaydet ve bağlantıyı dene**. Adres ve erişim kodu bağlantıdan kendiliğinden dolar.

Bundan sonra **🎼 Şarkı seç ve ayır** ile bir şarkı seçin (aşağıdaki "Sonuç" bölümü).

### A4. Sonraki kullanımlar

Codespace, siz kullanmayınca **30 dakika sonra kendiliğinden durur**; böylece ücretsiz süreniz boşa
gitmez. Şarkı işleyeceğiniz zaman A1'deki bağlantıyı yeniden açın ve **Resume codespace**'e basın
(ya da <https://github.com/codespaces> sayfasından açın). Sunucu birkaç saniyede başlar; **adres ve
erişim kodu aynı kalır**, Nota Defteri'nde yeniden ayar gerekmez.

Bir şarkı işlenirken Codespace sekmesinin açık kalması gerekmez; ama Codespace'i son kullanışınızdan
30 dakika sonra durur. Uzun bir iş dizisi için süreyi <https://github.com/settings/codespaces> →
**Default idle timeout**'tan uzatabilirsiniz (en çok 240 dakika; uzattıkça kota daha hızlı biter).

### A5. Bilmeniz gerekenler

**Ücret.** Ücretsiz kota bitince, ödeme yöntemi eklemediyseniz Codespace yeni ayın başına kadar
açılmaz; kendiliğinden ücret çıkmaz. Ödeme yöntemi ekliyseniz <https://github.com/settings/billing>'te
Codespaces bütçesini 0 $ tutun.

**Erişim kodu.** İlk açılışta rastgele bir kod üretilir ve saklanır (sayfada görünür). Kendi kodunuzu
kullanmak isterseniz <https://github.com/settings/codespaces> → **Secrets** → **New secret**:
ad `SESNOTA_ERISIM_KODU`, değer kodunuz, **Repository access**'te `Depo1`. Sonra Codespace'i durdurup
yeniden açın ve Nota Defteri'ndeki kodu da değiştirin.

**Gizlilik.** Sunucunun portu "herkese açık" olmalı (Nota Defteri ancak öyle bağlanabilir); adresi
bilen biri sunucuya ulaşabilir ama erişim kodu olmadan şarkı işleyemez, sonuç indiremez. Yüklenen
şarkılar yalnız işlem için tutulur; biten işler 6 saat sonra, Codespace durunca da hepsi silinir.

**Güncelleme.** Codespace her açılışta sesnota'nın son sürümünü kendisi alır.

**Silme.** <https://github.com/codespaces> → Codespace'in yanındaki **•••** → **Delete**. Yeniden
oluşturulan Codespace'in adresi ve kodu değişir; Nota Defteri'ne yeniden bağlarsınız. GitHub, 30 gün
hiç açılmayan Codespace'leri kendisi siler.

**Sorun giderme.**

| Görülen | Neden ve çözüm |
|---|---|
| Sayfada "Port 7860 henüz herkese açık değil" | Birkaç saniye bekleyin. Sürerse düzenleyicinin altındaki **PORTS** sekmesinde **7860** satırına basılı tutun (ya da sağ tıklayın) → **Port Visibility** → **Public**. |
| Nota Defteri'nde "Sunucuya ulaşılamadı" | Codespace durmuş olabilir: A1'deki bağlantı → **Resume**. Sayfada port herkese açık mı, bakın. |
| "Erişim kodu yanlış" | Nota Defteri'ndeki kod, sayfadaki kodla aynı olmalı. En kolayı: sayfadaki bağlantıyla yeniden bağlanmak. |
| Sayfada "Kurulum yarıda kaldı" ya da "Sunucu başlamadı" | <https://github.com/codespaces> → **•••** → **Stop codespace**, sonra A1'deki bağlantı → **Resume**; kurulum yeniden denenir. Sürerse sayfanın ekran görüntüsünü gönderin. |
| Kota bitti | Yeni ayı bekleyin ya da B yolunu kullanın. |

## Sonuç: Nota Defteri'nde ne çıkar

Şarkı sunucuya yüklenir, aşamalar ekranda görünür; bitince eser **Sesten Nota** klasörüne kaydedilir:

- **Vokal** portesi (erkek sesi Sol anahtarında bir oktav yukarı yazılır),
- **Eşlik** portesi (gitar, klavye, synth: akorlar),
- **Bas** portesi (bas gitar yazımı: Fa anahtarında, bir oktav yukarı),
- en üstte **akor sembolleri**, tekrar eden bölümler röprizle.

İş sürerken telefonu kilitleyebilir ya da uygulamayı kapatabilirsiniz; yeniden açınca **Sesten nota**
penceresinde "Sunucuda süren iş … **Sonucu al**" görünür. Sonuç çıkınca ayar şeridinden tempo (½ / ×2),
ölçü başı, en kısa nota ve eşlik partisi, sunucuya yeniden gitmeden değiştirilebilir.

Hız: 2 işlemcili makinede üç dakikalık bir şarkı 3–8 dakika sürer. Aynı anda tek şarkı işlenir,
sonrakiler sıraya girer.

## B. Hugging Face Spaces (ücretli)

Hugging Face, Docker Space'leri artık yalnız ücretli **PRO** üyeliğe açıyor (ücretsiz hesaplarda yalnız
"Static" Space kalır; o sesnota'yı çalıştıramaz). PRO üyeliğiniz varsa sunucu hep açık durur.

### Ne gerekir

- Bir Hugging Face hesabı ve **PRO** üyelik (Docker Space açmak için gerekir; güncel ücret: <https://huggingface.co/pricing>).
- Kendi uydurduğunuz bir **erişim kodu**: sunucuyu yalnız sizin kullanmanız için. Parola gibi
  düşünün; örneğin üç kelime ve bir sayı: `mavi-kapi-limon-42`. Kimseyle paylaşmayın.

### B1. Hesap açın

[huggingface.co/join](https://huggingface.co/join) adresinde hesap açın ve e-postanızı doğrulayın.
Kullanıcı adınızı not edin; sunucunun adresinde geçecek.

### B2. Space oluşturun

[huggingface.co/new-space](https://huggingface.co/new-space) adresini açın ve şöyle doldurun:

| Alan | Seçim |
|---|---|
| Space name | `sesnota` |
| Select the Space SDK | **Docker** → **Blank** |
| Space hardware | **CPU basic · 2 vCPU · 16 GB** |
| Visibility | **Public** (gizli Space'e Nota Defteri erişemez; sunucuyu erişim kodu korur) |

**Create Space** düğmesine basın.

### B3. İki dosyayı ekleyin

Space'in sayfasında **Files** sekmesine geçin.

**Dockerfile:** **+ Add file** → **Create a new file**. Dosya adı: `Dockerfile`. İçerik olarak şu
adresteki metnin tamamını kopyalayıp yapıştırın:

<https://raw.githubusercontent.com/erenyildirim112-dev/Depo1/claude/nota-defteri-pwa-setup-95duvh/sesnota/bulut/huggingface/Dockerfile>

En alttaki **Commit new file to main** düğmesine basın.

**README.md:** Listede zaten olan `README.md`'ye dokunun, kalem simgesiyle (**Edit**) açın, içini
tamamen silin ve şunun tamamını yapıştırın:

<https://raw.githubusercontent.com/erenyildirim112-dev/Depo1/claude/nota-defteri-pwa-setup-95duvh/sesnota/bulut/huggingface/README.md>

**Commit changes to main** ile kaydedin.

> Dockerfile, sesnota'nın kaynak kodunu derleme sırasında GitHub'dan (Depo1 deposunun
> `claude/nota-defteri-pwa-setup-95duvh` dalından) kendisi indirir; başka dosya eklemeniz gerekmez.

### B4. Erişim kodunu gizli değer olarak girin

Space'in **Settings** sekmesinde **Variables and secrets** bölümüne inin → **New secret**:

- Name: `SESNOTA_ERISIM_KODU`
- Value: uydurduğunuz erişim kodu

**Save** ile kaydedin. Kod Hugging Face'te gizli tutulur; Space sayfasında ya da kodda görünmez.

### B5. Derlemeyi bekleyin

Space'in üst kısmında **Building** yazar; ilk derleme 10–20 dakika sürer (torch, Demucs modeli,
MuseScore iner). Ayrıntıyı **Logs** düğmesinden izleyebilirsiniz. **Running** yazınca hazırdır:
Space sayfasında sesnota'nın kendi web arayüzü açılır.

Sunucunun adresi: `https://KULLANICIADI-sesnota.hf.space` (kullanıcı adınız küçük harfle). Space
sayfasının sağ üstündeki **⋮** menüsünden **Embed this Space** → **Direct URL** ile de görebilirsiniz.

### B6. Nota Defteri'ne bağlayın

1. Nota Defteri'nde **Sesten nota** (mikrofon simgesi) penceresini açın.
2. **Şarkıdan partisyon (sunucuda)** bölümünde **Sunucu ayarı**'na dokunun.
3. **Sunucu adresi**: `https://KULLANICIADI-sesnota.hf.space` (Space sayfasının adresini,
   `huggingface.co/spaces/KULLANICIADI/sesnota`, yapıştırsanız da olur; kendisi çevirir).
4. **Erişim kodu**: B4. adımdaki kod.
5. **Kaydet ve bağlantıyı dene** → "Bağlantı tamam: sesnota 0.1.0" görünmeli.

Adres ve kod yalnız o cihazda saklanır. Bundan sonra **🎼 Şarkı seç ve ayır** ile bir şarkı seçin
(yukarıdaki "Sonuç" bölümü).

### Bilmeniz gerekenler (Hugging Face)

**Uyku.** Space iki gün kullanılmazsa uyur. İlk istekte uyanır ama bu 1–2 dakika sürer; o
sırada Nota Defteri "Sunucuya ulaşılamadı" der. Biraz bekleyip yeniden deneyin.

**Hız.** CPU basic donanımda (2 işlemci) üç dakikalık bir şarkı 3–8 dakika sürer. Aynı anda tek şarkı
işlenir, sonrakiler sıraya girer. Daha hızlısı için **Settings → Space hardware**'den ücretli bir
donanım seçilebilir (saatlik ücretlidir). Ekran kartlı (GPU) donanım seçerseniz Dockerfile'daki
`ARG TORCH_INDEX=https://download.pytorch.org/whl/cpu` satırını
`ARG TORCH_INDEX=https://download.pytorch.org/whl/cu124` yapın; yoksa ekran kartı kullanılmaz.

**Sınırlar.** (Codespaces için de geçerli.) Varsayılanlar: dosya 200 MB, kayıt 15 dakika, bir IP adresinden saatte 6 şarkı, sırada en
çok 3 iş. Değiştirmek için **Settings → Variables and secrets → New variable**:
`SESNOTA_AZAMI_MB`, `SESNOTA_AZAMI_SURE_SN`, `SESNOTA_SAATLIK_IS`, `SESNOTA_AZAMI_KUYRUK`.
Yalnız Nota Defteri'nden kullanılsın isterseniz `SESNOTA_IZINLI_KOKENLER` =
`https://erenyildirim112-dev.github.io`.

**Gizlilik.** Yüklenen şarkılar ve çıktılar yalnız işlem için sunucuda tutulur; biten işler 6 saat
sonra, sunucu yeniden başlayınca da hepsi silinir (`SESNOTA_IS_OMRU_SAAT`). Space herkese açık olsa da
erişim kodu olmadan şarkı işlenemez ve sonuçlar indirilemez.

**Güncelleme.** sesnota'nın yeni sürümünü almak için **Settings → Factory rebuild**. Derleme kaynak
kodu yeniden indirir.

**Sorun giderme.**

| Görülen | Neden ve çözüm |
|---|---|
| Space'te **Build error** | **Logs**'u açın. İnternet kesintisinde **Factory rebuild** genellikle yeter. |
| "Erişim kodu yanlış" | Nota Defteri'ndeki kod ile Space'teki `SESNOTA_ERISIM_KODU` aynı olmalı (büyük/küçük harf dahil). Secret değişince Space yeniden başlar. |
| "Sunucuya ulaşılamadı" | Space uyuyor ya da yeniden başlıyor; 1–2 dakika sonra deneyin. Adresin `.hf.space` ile bittiğini denetleyin. |
| "Saatte en fazla 6 şarkı" | Biraz bekleyin ya da `SESNOTA_SAATLIK_IS`'i artırın. |
| Notalar bir vuruş kaymış | Ayar şeridinde **◀ Ölçü başı ▶**. Tempo yarı ya da iki katıysa **½ / ×2**. |

## Başka bir sunucuda

Aynı Dockerfile her Docker barındırıcısında çalışır (kendi sunucunuz, bir VPS). sesnota klasöründe:

```bash
docker build -t sesnota .
docker run -d -p 7860:7860 -e SESNOTA_ERISIM_KODU=gizli-kod --restart unless-stopped sesnota
```

İşler bellekte tutulduğu için tek kopya (tek örnek) çalıştırın. Önüne HTTPS koyun (Nota Defteri
HTTPS'tedir; tarayıcılar HTTPS sayfadan HTTP sunucuya isteğe izin vermez, `localhost` dışında).
Makinenin en az 4 GB, tercihen 8 GB belleği olsun; 512 MB'lık ücretsiz katmanlar Demucs'a yetmez.
