#!/usr/bin/env bash
# Codespace her açıldığında: güncellemeleri alır, sunucuyu başlatır (çalışmıyorsa), 7860 portunu herkese
# açan bekçiyi çalıştırır ve BAGLANTI.md'yi yazar.
# --yalniz-bilgi: sunucuyu başlatmaz; yalnız bekçiyi ve BAGLANTI.md'yi yoklar (editör bağlanınca).
set -uo pipefail
source "$(dirname "$0")/ortak.sh"
KOD="$(erisim_kodu)"
KAYIT="$DURUM/sunucu.log"
kabuk_ozeti_kur
# Editör bağlanınca (postAttachCommand, VS Code terminalinde) bilgi sayfası açılır.
[ "${1:-}" = "--yalniz-bilgi" ] && sayfayi_ac

if [ "${1:-}" != "--yalniz-bilgi" ] && ! calisiyor; then
  # Güncellemeleri al (bu dal yalnız ileri gider); olmazsa eldeki sürümle sürer.
  once="$(git -C "$SESNOTA" rev-parse HEAD 2> /dev/null)"
  git -C "$SESNOTA" pull -q --ff-only > /dev/null 2>&1 || true
  if [ -z "${SESNOTA_YENILENDI:-}" ] && [ "$once" != "$(git -C "$SESNOTA" rev-parse HEAD 2> /dev/null)" ]; then
    # Betiklerin kendisi de güncellenmiş olabilir: yeni sürümüyle baştan çalış.
    SESNOTA_YENILENDI=1 exec bash "$BURASI/baslat.sh" "$@"
  fi
  # Kurulum yarıda kaldıysa ya da bağımlılıklar değiştiyse kurulum (yeniden) çalışır.
  if [ "$(cat "$VENV/.sesnota-kurulu" 2>/dev/null)" != "$(bagimlilik_izi)" ]; then
    bash "$BURASI/kur.sh" || exit 0
  fi
  SESNOTA_ERISIM_KODU="$KOD" setsid nohup "$VENV/bin/sesnota" sunucu --host 0.0.0.0 --port "$PORT" \
    --is-klasoru /tmp/sesnota-isler >> "$KAYIT" 2>&1 < /dev/null &
fi
[ -f "$VENV/.sesnota-kurulu" ] || exit 0  # kurulum sürüyor: kur.sh sayfayı kendisi günceller

for _ in $(seq 1 60); do
  calisiyor && break
  sleep 1
done
if ! calisiyor; then
  bilgi_hata "Sunucu başlamadı." "$KAYIT"
  exit 0
fi

if [ -z "${CODESPACE_NAME:-}" ]; then
  bilgi_hazir "$KOD" yerel
  exit 0
fi

# Bekçi: port herkese açık değilse açar (Codespaces kimi zaman geri kapatır), sayfayı güncel tutar.
if ! { [ -s "$DURUM/bekci.pid" ] && kill -0 "$(cat "$DURUM/bekci.pid")" 2> /dev/null; }; then
  bilgi_hazir "$KOD" kapali
  setsid nohup bash "$BURASI/bekci.sh" >> "$DURUM/bekci.log" 2>&1 < /dev/null &
fi
exit 0
