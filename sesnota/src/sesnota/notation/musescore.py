"""MuseScore komut satırıyla MusicXML → PDF.

MuseScore (GPL-3.0) ayrı bir süreç olarak çağrılır; uygulamaya bağlanmaz, bu yüzden
uygulamanın kendi lisansını etkilemez. MuseScore 3 ve 4'te ``-o çıktı.pdf girdi.musicxml``
aynıdır. Linux'ta ekran yoksa Qt'nin ``offscreen`` eklentisi kullanılır.
"""

from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

from ..errors import MuseScoreError

EXECUTABLES = ["mscore4portable", "MuseScore4", "mscore", "musescore", "mscore3", "musescore3", "MuseScore3"]
KNOWN_PATHS = [
    "/Applications/MuseScore 4.app/Contents/MacOS/mscore",
    "/Applications/MuseScore 3.app/Contents/MacOS/mscore",
    r"C:\Program Files\MuseScore 4\bin\MuseScore4.exe",
    r"C:\Program Files\MuseScore 3\bin\MuseScore3.exe",
]


def find_musescore(explicit: str | None = None) -> Path | None:
    """Sıra: verilen yol → SESNOTA_MUSESCORE ortam değişkeni → PATH → bilinen kurulum yerleri."""
    for candidate in (explicit, os.environ.get("SESNOTA_MUSESCORE")):
        if candidate and Path(candidate).is_file():
            return Path(candidate)
    for name in EXECUTABLES:
        found = shutil.which(name)
        if found:
            return Path(found)
    for p in KNOWN_PATHS:
        if Path(p).is_file():
            return Path(p)
    return None


def musicxml_to_pdf(musicxml: Path, pdf: Path, executable: str | None = None, timeout_s: float = 180) -> Path:
    exe = find_musescore(executable)
    if exe is None:
        raise MuseScoreError(
            "MuseScore bulunamadı; PDF üretilemedi.",
            hint="https://musescore.org adresinden kurun ya da SESNOTA_MUSESCORE=/yol/mscore ayarlayın. "
            "MusicXML dosyası yine de hazır.",
        )
    env = os.environ.copy()
    if sys.platform.startswith("linux") and not env.get("DISPLAY") and not env.get("WAYLAND_DISPLAY"):
        env.setdefault("QT_QPA_PLATFORM", "offscreen")
    pdf.parent.mkdir(parents=True, exist_ok=True)
    pdf.unlink(missing_ok=True)
    cmd = [str(exe), "-o", str(pdf), str(musicxml)]
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout_s, env=env)
    except subprocess.TimeoutExpired as exc:
        raise MuseScoreError(f"MuseScore {timeout_s:.0f} saniyede bitiremedi.") from exc
    except OSError as exc:
        raise MuseScoreError(f"MuseScore çalıştırılamadı: {exc}") from exc
    if proc.returncode != 0 or not pdf.is_file() or pdf.stat().st_size == 0:
        tail = "\n".join((proc.stderr or proc.stdout or "").strip().splitlines()[-5:])
        raise MuseScoreError(f"MuseScore PDF üretemedi (çıkış kodu {proc.returncode}).", hint=tail or None)
    return pdf
