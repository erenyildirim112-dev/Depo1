#!/usr/bin/env bash
# Codespace oluşturulunca bir kez çalışır: ffmpeg, torch (yalnız CPU), sesnota ve Demucs modeli.
# Yerel denemede: SESNOTA_APT=0, SESNOTA_TORCH_INDEX=<başka dizin>, SESNOTA_ONCEDEN_MODEL= (boş: indirme).
set -euo pipefail
source "$(dirname "$0")/ortak.sh"
kabuk_ozeti_kur
if [ "${1:-}" = "--sayfa" ]; then
  # Codespace oluşurken, editör açılmadan: bilgi sayfası hazır olsun (openFiles onu açar).
  bilgi_kuruluyor "başlıyor…"
  exit 0
fi
KAYIT="$DURUM/kurulum.log"
: > "$KAYIT"

adim() {
  bilgi_kuruluyor "$1"
  echo "== $1" | tee -a "$KAYIT"
}
trap 'bilgi_hata "Kurulum yarıda kaldı." "$KAYIT"' ERR

if [ "${SESNOTA_APT:-1}" = 1 ]; then
  adim "1/4 — ses araçları (ffmpeg)"
  # Kalıptaki Yarn deposunun imza anahtarı eskimiş: apt-get update'i bozmasın (sesnota Yarn kullanmaz).
  sudo rm -f /etc/apt/sources.list.d/yarn.list
  # Başka bir üçüncü taraf depo da bozuksa güncelleme uyarıyla sürer; Debian'ın kendi depoları yeter.
  sudo apt-get update -qq >> "$KAYIT" 2>&1 || echo "(apt-get update uyarı verdi, sürüyor)" >> "$KAYIT"
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends ffmpeg libsndfile1 >> "$KAYIT" 2>&1
fi

adim "2/4 — torch (yalnız işlemci sürümü, ~200 MB)"
python3 -m pip install --user -q uv >> "$KAYIT" 2>&1
UV="$(python3 -m site --user-base)/bin/uv"
[ -x "$VENV/bin/python" ] || "$UV" venv -q --python "$(command -v python3)" "$VENV" >> "$KAYIT" 2>&1
rm -f "$VENV/.sesnota-kurulu"
"$UV" pip install -q --python "$VENV/bin/python" --index-url "${SESNOTA_TORCH_INDEX:-https://download.pytorch.org/whl/cpu}" torch >> "$KAYIT" 2>&1

adim "3/4 — sesnota ve bağımlılıkları (Demucs, Basic Pitch, music21…)"
"$UV" pip install -q --python "$VENV/bin/python" --override "$SESNOTA/overrides.txt" -e "$SESNOTA" >> "$KAYIT" 2>&1

MODEL="${SESNOTA_ONCEDEN_MODEL-htdemucs}"
if [ -n "$MODEL" ]; then
  adim "4/4 — Demucs modeli ($MODEL, ~80 MB)"
  "$VENV/bin/python" -c "from demucs.pretrained import get_model; get_model('$MODEL')" >> "$KAYIT" 2>&1
fi

trap - ERR
bagimlilik_izi > "$VENV/.sesnota-kurulu"
bilgi_kuruluyor "tamamlandı, sunucu başlatılıyor…"
echo "== kurulum tamam" | tee -a "$KAYIT"
