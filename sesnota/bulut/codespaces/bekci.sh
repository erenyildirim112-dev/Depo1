#!/usr/bin/env bash
# Arka planda, Codespace açık kaldıkça: sunucu portu herkese açık mı, sunucu çalışıyor mu; BAGLANTI.md'yi günceller.
set -uo pipefail
source "$(dirname "$0")/ortak.sh"
echo $$ > "$DURUM/bekci.pid"
KOD="$(erisim_kodu)"
son=""
yeniden=0
while true; do
  if ! calisiyor && [ "$yeniden" -lt 3 ]; then
    # Sunucu kapanmışsa (bellek yetmedi…) yeniden başlatılır; art arda çökerse üç denemeden sonra bırakılır.
    yeniden=$((yeniden + 1))
    echo "$(date '+%H:%M:%S') sunucu yeniden başlatılıyor ($yeniden)"
    bash "$BURASI/baslat.sh" > /dev/null 2>&1
  fi
  if ! calisiyor; then
    durum=durdu
  elif port_acik; then
    durum=acik
  else
    gh codespace ports visibility "$PORT:public" -c "$CODESPACE_NAME" 2>&1 | tail -n 1
    sleep 3
    if port_acik; then durum=acik; else durum=kapali; fi
  fi
  if [ "$durum" != "$son" ]; then
    echo "$(date '+%H:%M:%S') $durum"
    case "$durum" in
      durdu) bilgi_hata "Sunucu durdu." "$DURUM/sunucu.log" ;;
      *) bilgi_hazir "$KOD" "$durum" ;;
    esac
    son="$durum"
  fi
  if [ "$durum" = acik ]; then sleep 30; else sleep 6; fi
done
