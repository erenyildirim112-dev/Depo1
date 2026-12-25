# sesnota'yı buluta kurmak ve Nota Defteri'ne bağlamak

sesnota, şarkıyı parçalara ayırmak için (Demucs) güçlü bir bilgisayar ister; telefonda çalışmaz. Bu
rehber onu **Hugging Face Spaces**'e, ücretsiz olarak kurar. Sonra Nota Defteri, şarkıyı bu sunucuya
gönderir ve gelen vokal, bas, eşlik ve akorları partisyon olarak yazar.

Bütün adımlar telefondan da yapılabilir (Safari yeterli). İlk kurulum yaklaşık 20–30 dakika sürer;
bunun çoğu sunucunun kendini derlemesini beklemektir.

## Ne gerekir

- Bir Hugging Face hesabı (ücretsiz; e-posta ve parola yeter, kart istenmez).
- Kendi uydurduğunuz bir **erişim kodu**: sunucuyu yalnız sizin kullanmanız için. Parola gibi
  düşünün; örneğin üç kelime ve bir sayı: `mavi-kapi-limon-42`. Kimseyle paylaşmayın.

## 1. Hesap açın

[huggingface.co/join](https://huggingface.co/join) adresinde hesap açın ve e-postanızı doğrulayın.
Kullanıcı adınızı not edin; sunucunun adresinde geçecek.

## 2. Space oluşturun

[huggingface.co/new-space](https://huggingface.co/new-space) adresini açın ve şöyle doldurun:

| Alan | Seçim |
|---|---|
| Space name | `sesnota` |
| Select the Space SDK | **Docker** → **Blank** |
| Space hardware | **CPU basic · 2 vCPU · 16 GB · FREE** |
| Visibility | **Public** (gizli Space'e Nota Defteri erişemez; sunucuyu erişim kodu korur) |

**Create Space** düğmesine basın.

## 3. İki dosyayı ekleyin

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

## 4. Erişim kodunu gizli değer olarak girin

Space'in **Settings** sekmesinde **Variables and secrets** bölümüne inin → **New secret**:

- Name: `SESNOTA_ERISIM_KODU`
- Value: uydurduğunuz erişim kodu

**Save** ile kaydedin. Kod Hugging Face'te gizli tutulur; Space sayfasında ya da kodda görünmez.

## 5. Derlemeyi bekleyin

Space'in üst kısmında **Building** yazar; ilk derleme 10–20 dakika sürer (torch, Demucs modeli,
MuseScore iner). Ayrıntıyı **Logs** düğmesinden izleyebilirsiniz. **Running** yazınca hazırdır:
Space sayfasında sesnota'nın kendi web arayüzü açılır.

Sunucunun adresi: `https://KULLANICIADI-sesnota.hf.space` (kullanıcı adınız küçük harfle). Space
sayfasının sağ üstündeki **⋮** menüsünden **Embed this Space** → **Direct URL** ile de görebilirsiniz.

## 6. Nota Defteri'ne bağlayın

1. Nota Defteri'nde **Sesten nota** (mikrofon simgesi) penceresini açın.
2. **Şarkıdan partisyon (sunucuda)** bölümünde **Sunucu ayarı**'na dokunun.
3. **Sunucu adresi**: `https://KULLANICIADI-sesnota.hf.space` (Space sayfasının adresini,
   `huggingface.co/spaces/KULLANICIADI/sesnota`, yapıştırsanız da olur; kendisi çevirir).
4. **Erişim kodu**: 4. adımdaki kod.
5. **Kaydet ve bağlantıyı dene** → "Bağlantı tamam: sesnota 0.1.0" görünmeli.

Adres ve kod yalnız o cihazda saklanır. Bundan sonra **🎼 Şarkı seç ve ayır** ile bir şarkı seçin.
Şarkı sunucuya yüklenir, aşamalar ekranda görünür; bitince eser **Sesten Nota** klasörüne kaydedilir:

- **Vokal** portesi (erkek sesi Sol anahtarında bir oktav yukarı yazılır),
- **Eşlik** portesi (gitar, klavye, synth: akorlar),
- **Bas** portesi (bas gitar yazımı: Fa anahtarında, bir oktav yukarı),
- en üstte **akor sembolleri**, tekrar eden bölümler röprizle.

İş sürerken telefonu kilitleyebilir ya da uygulamayı kapatabilirsiniz; yeniden açınca **Sesten nota**
penceresinde "Sunucuda süren iş … **Sonucu al**" görünür. Sonuç çıkınca ayar şeridinden tempo (½ / ×2),
ölçü başı, en kısa nota ve eşlik partisi, sunucuya yeniden gitmeden değiştirilebilir.

## Bilmeniz gerekenler

**Uyku.** Ücretsiz Space iki gün kullanılmazsa uyur. İlk istekte uyanır ama bu 1–2 dakika sürer; o
sırada Nota Defteri "Sunucuya ulaşılamadı" der. Biraz bekleyip yeniden deneyin.

**Hız.** Ücretsiz sunucuda (2 işlemci) üç dakikalık bir şarkı 3–8 dakika sürer. Aynı anda tek şarkı
işlenir, sonrakiler sıraya girer. Daha hızlısı için **Settings → Space hardware**'den ücretli bir
donanım seçilebilir (saatlik ücretlidir). Ekran kartlı (GPU) donanım seçerseniz Dockerfile'daki
`ARG TORCH_INDEX=https://download.pytorch.org/whl/cpu` satırını
`ARG TORCH_INDEX=https://download.pytorch.org/whl/cu124` yapın; yoksa ekran kartı kullanılmaz.

**Sınırlar.** Varsayılanlar: dosya 200 MB, kayıt 15 dakika, bir IP adresinden saatte 6 şarkı, sırada en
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

Aynı Dockerfile her Docker barındırıcısında çalışır (Render, Railway, kendi sunucunuz). sesnota
klasöründe:

```bash
docker build -t sesnota .
docker run -d -p 7860:7860 -e SESNOTA_ERISIM_KODU=gizli-kod --restart unless-stopped sesnota
```

İşler bellekte tutulduğu için tek kopya (tek örnek) çalıştırın. Önüne HTTPS koyun (Nota Defteri
HTTPS'tedir; tarayıcılar HTTPS sayfadan HTTP sunucuya isteğe izin vermez, `localhost` dışında).
