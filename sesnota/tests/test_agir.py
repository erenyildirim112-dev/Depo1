"""Gerçek modellerle testler (yavaş): ``pytest -m agir``.

Basic Pitch modeli paketle gelir; Demucs için indirme gerektirmeyen eğitilmemiş sınama modeli
(``demucs_unittest``) kullanılır — ayırma kalitesini değil, entegrasyonu sınar.
"""

import pytest

from conftest import FileSeparator, has
from sentez import CHORDS, MELODY, PROGRESSION, expected_chords

from sesnota import Pipeline, PipelineConfig
from sesnota.chords.template import TemplateChordRecognizer
from sesnota.audio import analyze

pytestmark = pytest.mark.agir


def test_akor_tanima_sablon(song):
    analysis = analyze(song["mix"])
    from sesnota.progress import ProgressTracker, Stage

    sp = ProgressTracker([Stage("akor", "Akor", 1)]).begin("akor")
    segments = TemplateChordRecognizer().recognize(song["other"], analysis, sp)
    assert [s.label for s in segments] == ["C:maj", "A:min", "F:maj", "G:maj"] * 2


def test_analiz_tempo_ve_vurus(song):
    a = analyze(song["mix"])
    assert a.tempo_bpm == pytest.approx(120, abs=1)
    assert abs(a.grid_offset) < 0.05  # vuruşlar 0, 0,5, 1… sn'de


@pytest.mark.skipif(not has("basic_pitch"), reason="basic-pitch kurulu değil")
def test_basic_pitch_kusursuz_parcalarla(song, tmp_path):
    cfg = PipelineConfig(drums=None, pdf=False)
    result = Pipeline(cfg, separator=FileSeparator(song)).run(song["mix"], tmp_path / "c")
    by_stem = {t.stem: t for t in result.tracks}
    assert [n.pitch for n in by_stem["vocals"].notes] == sum(MELODY, []) * 2
    bass = [n.pitch for n in by_stem["bass"].notes]
    roots = [CHORDS[c][0] - 12 for c in PROGRESSION * 2]
    # Her ölçüde iki yarımlık kök (16 nota). Model ara sıra uzun bir notayı ikiye böler: hoş görülür.
    assert 16 <= len(bass) <= 18
    assert [p for i, p in enumerate(bass) if i == 0 or p != bass[i - 1]] == roots
    assert [c.label for c in result.chords] == [s.replace("m", ":min") if s.endswith("m") else s + ":maj" for s in expected_chords()]
    assert "musicxml" in result.files


@pytest.mark.skipif(not has("demucs"), reason="demucs kurulu değil")
def test_demucs_ayirma_entegrasyonu(song, tmp_path):
    from sesnota.separation.demucs_sep import DemucsSeparator
    from sesnota.progress import ProgressTracker, Stage

    events = []
    sp = ProgressTracker([Stage("ayirma", "Ayırma", 1)], events.append).begin("ayirma")
    stems = DemucsSeparator(model="demucs_unittest", device="cpu").separate(song["mix"], tmp_path / "parcalar", sp)
    assert sorted(s.name for s in stems) == ["bass", "drums", "other", "vocals"]
    assert all(s.path.exists() and s.path.stat().st_size > 1000 for s in stems)
    assert [s for s in stems if s.is_drums][0].name == "drums"
    assert events[-1].stage_fraction > 0.5


@pytest.mark.skipif(not has("libretta"), reason="libretta kurulu değil: pip install 'sesnota[akor-libretta]'")
def test_libretta_bagdastirici(song):
    from sesnota.chords.libretta_ch import LibrettaChordRecognizer
    from sesnota.progress import ProgressTracker, Stage

    sp = ProgressTracker([Stage("akor", "Akor", 1)]).begin("akor")
    segments = LibrettaChordRecognizer().recognize(song["other"], analyze(song["mix"]), sp)
    assert [s.label for s in segments] == ["C:maj", "A:min", "F:maj", "G:maj"] * 2


@pytest.mark.skipif(not has("drumscript"), reason="drumscript kurulu değil: pip install 'sesnota[davul]'")
def test_drumscript_bagdastirici(song, tmp_path):
    from sesnota.drums.drumscript_tr import DrumScriptTranscriber
    from sesnota.models import Stem
    from sesnota.progress import ProgressTracker, Stage

    sp = ProgressTracker([Stage("davul", "Davul", 1)]).begin("davul")
    track = DrumScriptTranscriber().transcribe(Stem("drums", song["drums"], is_drums=True), analyze(song["mix"]), tmp_path, sp)
    assert track.is_drum and track.notes
    kicks = [n.start for n in track.notes if n.pitch == 36]
    assert all(abs(t - round(t * 2) / 2) < 0.03 for t in kicks)  # kick'ler vuruş üstünde (±30 ms)
    assert len(kicks) >= 12  # 8 ölçü × 2 kick (ilk vuruşu kaçırabilir)
