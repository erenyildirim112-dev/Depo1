"""MIDI → MusicXML (music21) ve MuseScore ile PDF."""

import os
import shutil
import stat

import pytest
from music21 import converter, harmony

from sesnota.errors import MuseScoreError
from sesnota.models import ChordSegment, NoteEvent, Track
from sesnota.notation.midi_export import tracks_to_midi
from sesnota.notation.musescore import find_musescore, musicxml_to_pdf
from sesnota.notation.musicxml import build_score, write_musicxml

BEAT = 0.5  # 120 bpm


def _tracks():
    melody = Track("Vokal", "vocals", 53, notes=[NoteEvent(i * BEAT, (i + 1) * BEAT, p) for i, p in enumerate([60, 62, 64, 65, 67, 65, 64, 62])])
    bass = Track("Bas", "bass", 33, notes=[NoteEvent(0, 2.0, 36), NoteEvent(2.0, 4.0, 43)])
    return [melody, bass]


@pytest.fixture
def score_file(tmp_path):
    midi = tracks_to_midi(_tracks(), 120, tmp_path / "t.mid")
    chords = [ChordSegment(0, 2, "C:maj", 1), ChordSegment(2, 4, "G:7", 1), ChordSegment(4, 5, "N", 1)]
    score = build_score(midi, chords, 120, "Sınama Eseri", parts_meta=[("Vokal", 53), ("Bas", 33)])
    return write_musicxml(score, tmp_path / "eser.musicxml")


def test_musicxml_partiler_notalar_akorlar(score_file):
    text = score_file.read_text(encoding="utf-8")
    assert "<work-title>Sınama Eseri</work-title>" in text
    assert "Music21" not in text  # besteci yerine "Music21" yazılmaz
    s = converter.parse(str(score_file))
    parts = list(s.parts)
    assert [p.partName for p in parts] == ["Vokal", "Bas"]
    names = [n.nameWithOctave for n in parts[0].recurse().notes if not isinstance(n, harmony.ChordSymbol)]
    assert names == ["C4", "D4", "E4", "F4", "G4", "F4", "E4", "D4"]
    assert [n.quarterLength for n in parts[0].recurse().notes if not isinstance(n, harmony.ChordSymbol)] == [1.0] * 8
    figures = [c.figure for c in parts[0].recurse().getElementsByClass(harmony.ChordSymbol)]
    assert figures == ["C", "G7"]  # "N" yazılmaz
    assert parts[1].recurse().getElementsByClass("Clef").first().sign == "F"  # bas: Fa anahtarı


@pytest.mark.skipif(find_musescore() is None, reason="MuseScore kurulu değil")
def test_musescore_pdf(score_file, tmp_path):
    pdf = musicxml_to_pdf(score_file, tmp_path / "eser.pdf")
    assert pdf.read_bytes()[:5] == b"%PDF-"


def test_musescore_bulunamazsa_anlasilir_hata(score_file, tmp_path, monkeypatch):
    monkeypatch.setenv("PATH", str(tmp_path / "bos"))
    monkeypatch.delenv("SESNOTA_MUSESCORE", raising=False)
    monkeypatch.setattr("sesnota.notation.musescore.KNOWN_PATHS", (), raising=False)
    with pytest.raises(MuseScoreError) as exc:
        musicxml_to_pdf(score_file, tmp_path / "x.pdf")
    assert exc.value.hint


@pytest.mark.skipif(os.name == "nt", reason="kabuk betiği")
def test_musescore_cokerse_stderr_ipucunda(score_file, tmp_path):
    fake = tmp_path / "mscore"
    fake.write_text("#!/bin/sh\necho 'kötü dosya' >&2\nexit 3\n")
    fake.chmod(fake.stat().st_mode | stat.S_IEXEC)
    with pytest.raises(MuseScoreError) as exc:
        musicxml_to_pdf(score_file, tmp_path / "x.pdf", executable=str(fake))
    assert "kötü dosya" in (exc.value.hint or "")


def test_find_musescore_ortam_degiskeni(tmp_path, monkeypatch):
    exe = shutil.which("true") or "/bin/true"
    monkeypatch.setenv("SESNOTA_MUSESCORE", exe)
    assert str(find_musescore()) == exe
