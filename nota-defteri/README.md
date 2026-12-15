# Nota Defteri (PWA)

Telefonda (iPhone öncelikli) profesyonel nota yazım programı. Tarif: [`CLAUDE.md`](CLAUDE.md).
Bu klasör, depodaki tanıtım sitesinden bağımsızdır.

## Komutlar

```bash
npm install
npm run dev        # geliştirme sunucusu
npm test           # birim testleri (Vitest)
npm run e2e        # uçtan uca testler, iPhone görünümü 430×932 (Playwright)
npm run build      # tür denetimi + üretim derlemesi → dist/
node scripts/make-icons.mjs   # public/icon.svg'den PNG simgeleri
./scripts/yayinla.sh         # derleyip sitenin /nota/ klasörüne koyar (GitHub Pages)
```

## Yapı

```
src/model/      Veri modeli (tick tabanlı süreler, perde/ton, usul, ölçüle, geri al/yinele)
src/render/     Model → MEI → Verovio SVG (Web Worker içinde)
src/storage/    IndexedDB (Dexie) deposu ve otomatik kayıt
src/ui/         React arayüzü (Türkçe)
tests/unit/     Vitest
tests/e2e/      Playwright
```

### Önemli kararlar

- **Süre birimi:** birlik = 1920 tick (dörtlük = 480, MIDI 480 PPQ). 2, 3 ve 5'e bölünür; triole/beşleme tam sayı kalır.
- **Model:** eser → porte → ses → ölçü içeriği → olay. Ölçü çizgileri gibi tüm portelerde ortak bilgiler `project.measures` içinde.
- **Perde yazımı** modelde duyulduğu gibi (harf + oktav + değiştirici); armatür ve ölçü içi değiştirici gösterimi çizimde hesaplanır.
- **Satır kesimi:** her N ölçüde MEI `<sb/>`; sayfa genişliği kapsayıcıya eşit, porte taşmaz.
- **Verovio** ≈7 MB (WASM gömülü) → Web Worker'da, çevrimdışı önbelleğe alınır.
- **Otomatik kayıt:** 400 ms bekleyip yazar; sayfa gizlenince hemen yazar; hata olursa gösterir ve localStorage'a yedekler.

## Değişiklik notları

### 1. adım — İskelet
- Vite + TypeScript + React + PWA (manifest, simgeler, hizmet çalışanı, `base: './'` ile her alt adreste çalışır).
- Veri modeli, 21 ton, 12 usul (aksak gruplamalar dahil), eslerle dolu boş ölçüler, “ölçüle” (taşan notayı bağla böler).
- Verovio ile örnek ezgi: akor sembolü, söz, bağ, kiriş, değiştirici; açık/koyu tema; satırda 2–8 ölçü.
- IndexedDB'ye otomatik kayıt, sistem klasörleri (Çalışmalarım, Sesten Nota, Fotoğraftan Nota), “Yeni”, eser listesi, geri al/yinele.
- 38 birim + 4 uçtan uca test.
