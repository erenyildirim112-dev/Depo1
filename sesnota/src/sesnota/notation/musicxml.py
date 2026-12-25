"""MIDI + akorlar → düzenlenebilir MusicXML (music21, BSD-3).

MIDI, music21 ile içe alınırken nicemlenir (on altılık ve triole ızgarası), ölçülere bölünür;
akor sembolleri ilk melodik partinin üstüne yazılır. Çıktı MuseScore, Finale, Sibelius ve
Dorico'da açılıp elle düzeltilebilir. Davul partisi MusicXML'e alınmaz (music21'in MIDI'den
perküsyon notasyonu zayıf): davul MIDI'de ve ayrı dosyada kalır.
"""

from __future__ import annotations

from collections.abc import Iterable
from pathlib import Path

from ..chords import chord_symbol
from ..models import ChordSegment

QUARTER_DIVISORS = (4,)          # on altılık ızgarası (pop / rock için en temiz)
TRIPLET_DIVISORS = (4, 3)        # + sekizlik triole (shuffle, swing, 6/8 hissi)


def build_score(
    midi_path: Path,
    chords: Iterable[ChordSegment],
    tempo_bpm: float,
    title: str | None = None,
    chord_offset_s: float = 0.0,
    parts_meta: list[tuple[str, int]] | None = None,
    triplets: bool = False,
):
    """Nicemlenmiş music21 ``Score`` döndürür.

    ``parts_meta``: MIDI'deki sırayla (parti adı, GM programı). MIDI adları Latin-1 ile sınırlı
    olduğundan özgün adlar burada geri konur; music21'in MIDI'den ürettiği çalgı nesneleri de
    (zaman zaman bir partiye ikinci, yanlış programlı çalgı ekliyor) bunlarla değiştirilir.
    """
    from music21 import clef, converter, harmony, instrument, metadata, stream, tempo

    divisors = TRIPLET_DIVISORS if triplets else QUARTER_DIVISORS
    score = converter.parse(str(midi_path), quantizePost=True, quarterLengthDivisors=divisors)
    score.metadata = score.metadata or metadata.Metadata()
    if title:
        score.metadata.title = title
    # Katkı sahibi yoksa music21 besteci yerine "Music21" yazar; transkripsiyon aracını belirt.
    score.metadata.addContributor(metadata.Contributor(role="transcriber", name="sesnota (otomatik)"))
    for i, part in enumerate(score.parts):
        for mark in list(part.recurse().getElementsByClass(tempo.MetronomeMark)):
            if i > 0:  # tempo yalnız en üst partide yazılır
                mark.activeSite.remove(mark)
            elif mark.number:
                mark.number = round(mark.number)  # MIDI tempo kesirli kalır; yalnız gösterim yuvarlanır

    parts = list(score.parts)
    for part in parts:  # partinin perde aralığına uygun anahtar (bas partisi Fa anahtarı alır)
        first = part.getElementsByClass(stream.Measure).first()
        if first is not None and part.flatten().notes:
            first.clef = clef.bestClef(part, recurse=True)
    if parts_meta and len(parts_meta) == len(parts):
        for part, (name, program) in zip(parts, parts_meta):
            for old in list(part.recurse().getElementsByClass(instrument.Instrument)):
                old.activeSite.remove(old)
            inst = instrument.instrumentFromMidiProgram(program)
            inst.partName, inst.partAbbreviation = name, abbreviate(name)
            part.partName, part.partAbbreviation = name, abbreviate(name)
            first = part.getElementsByClass(stream.Measure).first()
            (first or part).insert(0, inst)
    if parts:
        target = parts[0]
        measures = list(target.getElementsByClass(stream.Measure))
        quarters_per_second = tempo_bpm / 60.0
        for seg in chords:
            figure = chord_symbol(seg.label)
            if figure is None:
                continue
            offset = round((seg.start + chord_offset_s) * quarters_per_second * 4) / 4  # on altılığa yuvarla
            measure = _measure_at(measures, offset)
            if measure is None:
                continue
            try:
                symbol = harmony.ChordSymbol(figure)
            except Exception:  # music21'in tanımadığı ek
                continue
            symbol.writeAsChord = False
            measure.insert(offset - measure.offset, symbol)
    return score


def abbreviate(name: str) -> str:
    """Sonraki satırlardaki kısa ad: "Diğer (gitar…)" → "Diğ.", "Bas" → "Bas"."""
    word = name.split()[0] if name.split() else name
    return word if len(word) <= 4 else word[:3] + "."


def _measure_at(measures, offset: float):
    for m in measures:
        if m.offset <= offset < m.offset + m.barDuration.quarterLength:
            return m
    return None


def write_musicxml(score, path: Path) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    written = Path(score.write("musicxml", fp=str(path)))
    return written
