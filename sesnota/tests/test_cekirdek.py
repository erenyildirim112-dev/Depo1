"""Model gerektirmeyen birim testleri: ilerleme, hatalar, kayıt defteri, akor adları, yardımcılar."""

import pytest

from sesnota import registry
from sesnota.chords import chord_symbol
from sesnota.chords.libretta_ch import to_harte
from sesnota.errors import MissingDependencyError, SesNotaError
from sesnota.models import AnalysisInfo, NoteEvent
from sesnota.notation.midi_export import midi_safe
from sesnota.notation.musicxml import abbreviate
from sesnota.progress import ProgressTracker, Stage
from sesnota.transcription.basic_pitch_tr import monophonic


def test_genel_ilerleme_agirlikli_ve_tekduze():
    events = []
    t = ProgressTracker([Stage("a", "A", 1), Stage("b", "B", 3)], events.append)
    sp = t.begin("a")
    sp.update(0.5)
    sp.update(0.2)  # geri gitmez
    sp.finish("done")
    sp = t.begin("b")
    for i in range(3):
        sp.sub(i, 3).update(1.0)
    sp.finish("done")
    overall = [e.overall for e in events]
    assert overall == sorted(overall)
    assert overall[-1] == pytest.approx(1.0)
    assert [e for e in events if e.stage == "a" and e.state == "done"][0].overall == pytest.approx(0.25)


def test_atlanan_asama_ilerlemeyi_tamamlar():
    events = []
    t = ProgressTracker([Stage("a", "A", 1), Stage("b", "B", 1)], events.append)
    t.begin("a").finish("done")
    t.skip("b", "kapalı")
    assert events[-1].state == "skipped" and events[-1].overall == pytest.approx(1.0)


def test_hata_sozlugu_ve_eksik_paket_onerisi():
    err = MissingDependencyError("drumscript", "davul")
    d = err.to_dict()
    assert d["type"] == "MissingDependencyError"
    assert "sesnota[davul]" in d["hint"]
    assert isinstance(err, SesNotaError)


def test_kayit_defteri():
    assert "demucs" in registry.names("separator")
    assert set(registry.names("chords")) >= {"sablon", "libretta"}
    assert registry.create("separator", "yok").__class__.__name__ == "NoSeparation"
    with pytest.raises(SesNotaError, match="Bilinmeyen"):
        registry.create("separator", "olmayan")


@pytest.mark.parametrize(
    "label, symbol",
    [("C:maj", "C"), ("A:min", "Am"), ("Bb:7", "Bb7"), ("F#:min7", "F#m7"), ("Eb:maj7", "Ebmaj7"), ("N", None)],
)
def test_akor_sembolu(label, symbol):
    assert chord_symbol(label) == symbol


@pytest.mark.parametrize("name, harte", [("Cmaj", "C:maj"), ("A#m7", "Bb:min7"), ("C#min", "C#:min"), ("G7", "G:7"), ("Hx", "N")])
def test_libretta_adlari_harte_bicimine(name, harte):
    assert to_harte(name) == harte


def test_izgara_kaymasi_en_yakin_vurusa():
    a = AnalysisInfo(duration=10, tempo_bpm=120, beat_times=[0.26, 0.76, 1.26], sample_rate=22050)
    assert a.grid_offset == pytest.approx(0.24)  # yarım vuruştan fazla: ileri kaydır
    b = AnalysisInfo(duration=10, tempo_bpm=120, beat_times=[0.51, 1.01], sample_rate=22050)
    assert b.grid_offset == pytest.approx(-0.01)  # çok az geç: geri kaydır


def test_bas_hayalet_oktavlari_atilir():
    notes = [
        NoteEvent(0.0, 1.0, 36, 90),
        NoteEvent(0.01, 0.9, 48, 95),  # aynı anda oktav hayaleti
        NoteEvent(0.30, 0.8, 55, 70),  # pes nota sürerken on ikili (3. harmonik)
        NoteEvent(1.0, 2.0, 41, 90),
    ]
    out = monophonic(notes, "lowest")
    assert [n.pitch for n in out] == [36, 41]
    assert out[0].end <= out[1].start


def test_vokalde_en_guclu_nota_kalir():
    notes = [NoteEvent(0.0, 0.5, 60, 40), NoteEvent(0.02, 0.5, 72, 100), NoteEvent(0.4, 1.0, 64, 80)]
    out = monophonic(notes, "loudest")
    assert [n.pitch for n in out] == [72, 64]
    assert out[0].end == pytest.approx(0.4)  # üst üste binme kesildi


def test_midi_adi_latin1_ve_kisaltma():
    assert midi_safe("Kayıt Şiir Ğ") == "Kayit Siir G"
    assert midi_safe("Diğer").encode("latin-1")
    assert abbreviate("Diğer (gitar, klavye)") == "Diğ."
    assert abbreviate("Bas") == "Bas"


def test_davul_cift_vuruslar_atilir():
    from sesnota.drums.drumscript_tr import dedupe_hits

    hits = [NoteEvent(0.25, 0.3, 42), NoteEvent(0.26, 0.3, 42), NoteEvent(0.26, 0.3, 36), NoteEvent(0.5, 0.6, 42)]
    assert [(n.start, n.pitch) for n in dedupe_hits(hits)] == [(0.25, 42), (0.26, 36), (0.5, 42)]


def test_muscriptor_ticari_olmayan_onay_ister():
    from sesnota.errors import LicenseError
    from sesnota.models import Stem
    from sesnota.transcription.muscriptor_tr import MuScriptorTranscriber

    with pytest.raises(LicenseError, match="CC BY-NC"):
        MuScriptorTranscriber().transcribe(Stem("mix", "x.wav"), None, None)
