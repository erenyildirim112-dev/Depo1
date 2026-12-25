"""Örnek: MIDI → düzenlenebilir MusicXML (music21) → PDF (MuseScore komut satırı).

Hattın 6. ve 7. aşamasını tek başına gösterir. Çalıştırma:

    python ornekler/musicxml_ve_pdf.py girdi.mid [cikti_klasoru]

Girdi verilmezse küçük bir örnek MIDI üretilir. Paketteki karşılıkları:
``sesnota.notation.musicxml.build_score`` ve ``sesnota.notation.musescore.musicxml_to_pdf``.
"""

from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

import pretty_midi
from music21 import clef, converter, harmony, metadata, stream


def ornek_midi(path: Path) -> Path:
    """C – Am – F – G ezgisi ve bas, 120 bpm."""
    pm = pretty_midi.PrettyMIDI(initial_tempo=120)
    ezgi = pretty_midi.Instrument(program=73, name="Flut")
    bas = pretty_midi.Instrument(program=33, name="Bas")
    for i, p in enumerate([72, 74, 76, 79, 76, 74, 72, 69, 69, 72, 77, 76, 74, 71, 67, 71]):
        ezgi.notes.append(pretty_midi.Note(90, p, i * 0.5, i * 0.5 + 0.45))
    for i, p in enumerate([48, 45, 41, 43]):
        bas.notes.append(pretty_midi.Note(90, p, i * 2.0, i * 2.0 + 1.9))
    pm.instruments += [ezgi, bas]
    pm.write(str(path))
    return path


def midi_to_musicxml(midi: Path, out: Path, akorlar: list[tuple[float, str]], baslik: str) -> Path:
    # 1) Nicemleme: MIDI'nin saniye cinsinden zamanları on altılık ızgarasına oturtulur.
    #    Sekizlik triole de istenirse quarterLengthDivisors=(4, 3).
    score = converter.parse(str(midi), quantizePost=True, quarterLengthDivisors=(4,))
    score.metadata = metadata.Metadata(title=baslik)

    # 2) Her partiye perde aralığına uygun anahtar (bas → Fa anahtarı).
    for part in score.parts:
        ilk = part.getElementsByClass(stream.Measure).first()
        if ilk is not None:
            ilk.clef = clef.bestClef(part, recurse=True)

    # 3) Akor sembolleri: dörtlük cinsinden konuma göre ilgili ölçüye eklenir.
    ust = score.parts[0]
    olculer = list(ust.getElementsByClass(stream.Measure))
    for dortluk, sembol in akorlar:
        olcu = next(m for m in reversed(olculer) if m.offset <= dortluk)
        cs = harmony.ChordSymbol(sembol)
        cs.writeAsChord = False  # notaya akor eklemez, yalnız sembol yazar
        olcu.insert(dortluk - olcu.offset, cs)

    # 4) MusicXML: MuseScore, Finale, Sibelius, Dorico ve Notion'da açılıp düzenlenebilir.
    score.write("musicxml", fp=str(out))
    return out


def musescore_bul() -> str | None:
    for ad in ("mscore4portable", "MuseScore4", "mscore", "musescore", "mscore3", "musescore3"):
        if yol := shutil.which(ad):
            return yol
    for yol in ("/Applications/MuseScore 4.app/Contents/MacOS/mscore", r"C:\Program Files\MuseScore 4\bin\MuseScore4.exe"):
        if Path(yol).exists():
            return yol
    return None


def musicxml_to_pdf(musicxml: Path, pdf: Path) -> Path:
    exe = musescore_bul()
    if exe is None:
        raise SystemExit("MuseScore bulunamadı: https://musescore.org adresinden kurun.")
    env = dict(os.environ)
    if sys.platform.startswith("linux") and not env.get("DISPLAY"):
        env["QT_QPA_PLATFORM"] = "offscreen"  # ekransız sunucuda MuseScore'un açılabilmesi için
    # MuseScore GPL-3.0'dır; ayrı bir süreç olarak çağrıldığı için kodunuza lisans bulaşmaz.
    proc = subprocess.run([exe, "-o", str(pdf), str(musicxml)], capture_output=True, text=True, timeout=180, env=env)
    if proc.returncode != 0 or not pdf.exists():
        raise SystemExit(f"MuseScore PDF üretemedi:\n{proc.stderr[-800:]}")
    return pdf


if __name__ == "__main__":
    out_dir = Path(sys.argv[2] if len(sys.argv) > 2 else "ornek-cikti")
    out_dir.mkdir(parents=True, exist_ok=True)
    midi = Path(sys.argv[1]) if len(sys.argv) > 1 else ornek_midi(out_dir / "ornek.mid")
    xml = midi_to_musicxml(midi, out_dir / "ornek.musicxml", [(0, "C"), (4, "Am"), (8, "F"), (12, "G")], "Örnek Eser")
    print("MusicXML:", xml)
    print("PDF     :", musicxml_to_pdf(xml, out_dir / "ornek.pdf"))
