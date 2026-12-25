# kur.sh ve baslat.sh için ortak ayarlar ve BAGLANTI.md yazıcı. (source ile okunur)
BURASI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SESNOTA="$(cd "$BURASI/../.." && pwd)"
VENV="${SESNOTA_VENV:-$HOME/sesnota-venv}"
DURUM="${SESNOTA_DURUM_KLASORU:-/workspaces/.sesnota}"
PORT="${SESNOTA_PORT:-7860}"
BILGI="${SESNOTA_BILGI_DOSYASI:-$BURASI/BAGLANTI.md}"  # git'e girmez (.gitignore)
NOTA_DEFTERI="${NOTA_DEFTERI_ADRESI:-https://erenyildirim112-dev.github.io/nota-defteri/}"
ACMA_BAGLANTISI="https://codespaces.new/erenyildirim112-dev/Depo1/tree/claude/nota-defteri-pwa-setup-95duvh?quickstart=1"
mkdir -p "$DURUM"

# Yaşam döngüsü komutlarında Codespaces değişkenleri eksikse (CODESPACE_NAME, GITHUB_TOKEN) paylaşılan dosyadan alınır.
if [ -z "${CODESPACE_NAME:-}" ] && [ "${CODESPACES:-}" = true ] && [ -r /workspaces/.codespaces/shared/.env ]; then
  set -a
  # shellcheck disable=SC1091
  . /workspaces/.codespaces/shared/.env
  set +a
fi

if [ -n "${CODESPACE_NAME:-}" ]; then
  ADRES="https://${CODESPACE_NAME}-${PORT}.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
else
  ADRES="http://127.0.0.1:${PORT}"
fi

# Erişim kodu: Codespaces gizli değeri SESNOTA_ERISIM_KODU verilmişse o; yoksa ilk açılışta üretilip saklanır.
erisim_kodu() {
  if [ -n "${SESNOTA_ERISIM_KODU:-}" ]; then
    printf '%s' "$SESNOTA_ERISIM_KODU"
    return
  fi
  if [ ! -s "$DURUM/kod" ]; then
    python3 -c "import secrets; a='abcdefghjkmnpqrstuvwxyz23456789'; print('-'.join(''.join(secrets.choice(a) for _ in range(4)) for _ in range(3)))" > "$DURUM/kod"
  fi
  tr -d '\n' < "$DURUM/kod"
}

# Terminal açılınca gösterilen kısa özet (bilgi sayfası açılmazsa diye) ve onu basan .bashrc satırı.
OZET="$DURUM/ozet"
ozet_yaz() { # $1: durum satırı, $2: kod (varsa)
  {
    echo "── sesnota ── $1"
    if [ -n "${2:-}" ]; then
      echo "Sunucu adresi: $ADRES"
      echo "Erişim kodu:   $2"
    fi
    echo "Bilgi sayfası: code sesnota/bulut/codespaces/BAGLANTI.md"
  } > "$OZET"
}
kabuk_ozeti_kur() {
  grep -qs "sesnota-ozet" "$HOME/.bashrc" ||
    echo "[ -s \"$OZET\" ] && cat \"$OZET\"  # sesnota-ozet" >> "$HOME/.bashrc"
}

# Bilgi sayfasını editörde açar (VS Code terminalinde çalışır; olmazsa sessizce geçer).
sayfayi_ac() {
  [ -f "$BILGI" ] && command -v code > /dev/null 2>&1 && timeout 15 code --reuse-window "$BILGI" > /dev/null 2>&1
  return 0
}

calisiyor() { curl -fsS -m 3 "http://127.0.0.1:$PORT/api/durum" > /dev/null 2>&1; }

# Bağımlılık listesinin parmak izi: değişirse (güncellemeyle) kurulum yeniden çalışır.
bagimlilik_izi() { cat "$SESNOTA/pyproject.toml" "$SESNOTA/overrides.txt" 2>/dev/null | sha256sum | cut -c1-16; }

port_acik() {
  gh codespace ports -c "$CODESPACE_NAME" --json sourcePort,visibility \
    -q ".[] | select(.sourcePort == $PORT) | .visibility" 2>/dev/null | grep -qi public
}

bilgi_kuruluyor() { # $1: adım iletisi
  ozet_yaz "⏳ Sunucu kuruluyor: $1 (ilk açılışta 5–10 dk)"
  cat > "$BILGI" <<MD
# sesnota sunucusu

⏳ **Sunucu kuruluyor:** $1

Yalnız ilk açılışta, toplam 5–10 dakika. Bu sayfa kendiliğinden güncellenir; hazır olunca burada
**Nota Defteri'ne bağla** bağlantısı görünecek. Bu sırada sekmeyi kapatmayın.
MD
}

bilgi_hata() { # $1: ne oldu, $2: kayıt dosyası
  ozet_yaz "❌ $1 Ayrıntı bilgi sayfasında."
  {
    echo "# sesnota sunucusu"
    echo
    echo "❌ **$1**"
    echo
    echo "Codespace'i durdurup yeniden açın; kurulum ve başlatma yeniden denenir: <https://github.com/codespaces>"
    echo "sayfasında bu Codespace'in yanındaki **•••** → **Stop codespace**, sonra açma bağlantısı → **Resume**:"
    echo "<$ACMA_BAGLANTISI>"
    echo
    echo "Sürerse bu sayfanın ekran görüntüsünü gönderin."
    if [ -n "${2:-}" ] && [ -s "$2" ]; then
      echo
      echo '```'
      tail -n 15 "$2"
      echo '```'
    fi
  } > "$BILGI"
}

bilgi_hazir() { # $1: kod, $2: port durumu (acik | kapali | yerel)
  local link
  case "$2" in
    kapali) ozet_yaz "✅ Sunucu çalışıyor (⚠️ port $PORT henüz herkese açık değil)" "$1" ;;
    *) ozet_yaz "✅ Sunucu çalışıyor" "$1" ;;
  esac
  link="$(python3 -c "import sys, urllib.parse as u; print(sys.argv[1] + '#sesnota=' + u.quote(sys.argv[2], safe='') + '&kod=' + u.quote(sys.argv[3], safe=''))" "$NOTA_DEFTERI" "$ADRES" "$1")"
  {
    echo "# sesnota sunucusu"
    echo
    echo "✅ **Sunucu çalışıyor.**"
    echo
    echo "## [👉 Nota Defteri'ne bağla]($link)"
    echo
    echo "Bu bağlantı Nota Defteri'ni açar ve sunucu ayarını kendisi yapar. Nota Defteri'ni ana ekrandan"
    echo "kullanıyorsanız ayarı oraya elle yazın (**Sesten nota → Sunucu ayarı**):"
    echo
    echo "- **Sunucu adresi:** \`$ADRES\`"
    echo "- **Erişim kodu:** \`$1\`"
    echo
    case "$2" in
      acik) echo "Port $PORT herkese açık ✓ (Nota Defteri bağlanabilir)." ;;
      kapali)
        echo "⚠️ **Port $PORT henüz herkese açık değil.** Birkaç saniye içinde kendiliğinden açılmazsa: alttaki"
        echo "**PORTS** sekmesinde **$PORT** satırına basılı tutun → **Port Visibility** → **Public**." ;;
      *) echo "(Yerel deneme: Codespace dışında çalışıyor.)" ;;
    esac
    echo
    echo "## Bilmeniz gerekenler"
    echo
    echo "- Siz kullanmayınca Codespace 30 dakika sonra kendiliğinden durur; ücretsiz süreniz boşa gitmez."
    echo "  Yeniden açmak için aynı bağlantı: <$ACMA_BAGLANTISI>"
    echo "  (**Resume** ile). Adres ve kod aynı kalır."
    echo "- Ücretsiz kullanım ayda 120 çekirdek-saattir; bu makinede yaklaşık 60 saat. Kalan:"
    echo "  <https://github.com/settings/billing>"
    echo "- Bir şarkı işlenirken Codespace sekmesinin açık kalması gerekmez; Nota Defteri'ne geçebilirsiniz."
    echo "- Sunucu kaydı: \`$DURUM/sunucu.log\`"
  } > "$BILGI"
}
