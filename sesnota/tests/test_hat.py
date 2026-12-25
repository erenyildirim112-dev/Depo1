"""Hat davranışı, sahte (enjekte edilen) araçlarla: dosyalar, ilerleme, hata ve uyarılar."""

import json

import pytest

from sesnota import Pipeline, PipelineConfig
from sesnota.errors import ModelLoadError, SesNotaError
from sesnota.models import ChordSegment, NoteEvent, Track

from sentez import MELODY


class FakeTranscriber:
    """Basic Pitch yerine: her parça için bilinen notaları döndürür."""

    def __init__(self, fail=False):
        self.fail = fail
        self.seen = []

    def transcribe(self, stem, analysis, progress):
        if self.fail:
            raise ModelLoadError("Model yüklenemedi.", hint="İnternet bağlantısını denetleyin.")
        self.seen.append(stem.name)
        progress.update(1.0)
        notes = [NoteEvent(0.5 * i, 0.5 * (i + 1), p) for i, p in enumerate(sum(MELODY, []))]
        return [Track(stem.name.title(), stem.name, 0, notes=notes)]


class FakeChords:
    def __init__(self, fail=False):
        self.fail = fail

    def recognize(self, audio_path, analysis, progress):
        if self.fail:
            raise RuntimeError("kroma hesaplanamadı")
        return [ChordSegment(0, 2, "C:maj", 0.9), ChordSegment(2, 4, "A:min", 0.9)]


class FakeDrums:
    def transcribe(self, stem, analysis, work_dir, progress):
        return Track("Davul", stem.name, 0, is_drum=True, notes=[NoteEvent(0.5 * i, 0.5 * i + 0.1, 36) for i in range(8)])


def run(song, tmp_path, **kw):
    from conftest import FileSeparator

    events = []
    cfg = PipelineConfig(pdf=False, **kw.pop("config", {}))
    pipe = Pipeline(cfg, separator=FileSeparator(song), transcriber=kw.pop("transcriber", FakeTranscriber()), **kw)
    return pipe.run(song["mix"], tmp_path / "cikti", on_progress=events.append), events


def test_basarili_is_dosyalar_ve_ozet(song, tmp_path):
    result, events = run(song, tmp_path, chords=FakeChords(), drums=FakeDrums())
    assert {"midi", "musicxml", "ozet", "midi:vocals-vocals", "midi:drums-davul"} <= set(result.files)
    assert all(p.exists() for p in result.files.values())
    summary = json.loads(result.files["ozet"].read_text(encoding="utf-8"))
    assert summary["akorlar"][1]["sembol"] == "Am"
    assert summary["dosyalar"]["musicxml"] == "eser.musicxml"
    overall = [e.overall for e in events]
    assert overall == sorted(overall) and overall[-1] == pytest.approx(1.0)
    assert any(e.stage == "pdf" and e.state == "skipped" for e in events)
    assert "drums" not in FakeTranscriber().seen  # davul melodik tanıyıcıya gitmez


def test_davul_tanıyıcıya_gonderilmez(song, tmp_path):
    tr = FakeTranscriber()
    run(song, tmp_path, transcriber=tr, chords=FakeChords(), config={"drums": None})
    assert sorted(tr.seen) == ["bass", "other", "vocals"]


def test_istege_bagli_asama_hatasi_uyari_olur(song, tmp_path):
    result, events = run(song, tmp_path, chords=FakeChords(fail=True), config={"drums": None})
    assert any(w.startswith("Akor tanıma atlandı: RuntimeError") for w in result.warnings)
    assert result.chords == [] and "musicxml" in result.files
    assert any(e.stage == "akor" and e.state == "failed" for e in events)


def test_zorunlu_asama_hatasi_isi_durdurur(song, tmp_path):
    with pytest.raises(SesNotaError) as exc:
        run(song, tmp_path, transcriber=FakeTranscriber(fail=True), config={"drums": None, "chords": None})
    assert exc.value.stage == "nota"
    assert exc.value.hint == "İnternet bağlantısını denetleyin."


def test_gecersiz_girdi(tmp_path):
    bad = tmp_path / "bos.wav"
    bad.write_bytes(b"RIFF0000WAVEdata")
    with pytest.raises(SesNotaError) as exc:
        Pipeline(PipelineConfig(separator="yok")).run(bad, tmp_path / "c")
    assert exc.value.stage == "analiz"
    unsupported = tmp_path / "notlar.txt"
    unsupported.write_text("x")
    with pytest.raises(SesNotaError, match="Desteklenmeyen"):
        Pipeline(PipelineConfig(separator="yok")).run(unsupported, tmp_path / "c")


def test_varsayilan_ayarla_ayirmasiz_calisir(song, tmp_path):
    """Kütüphane kullanımı: yalnız separator="yok" verilince Demucs ayarı araca sızmamalı."""
    result = Pipeline(PipelineConfig(separator="yok", drums=None, chords=None, pdf=False), transcriber=FakeTranscriber()).run(
        song["vocals"], tmp_path / "c"
    )
    assert [s.name for s in result.stems] == ["mix"] and "musicxml" in result.files


def test_notalar_json_nota_defteri_icin(song, tmp_path):
    result, _ = run(song, tmp_path, chords=FakeChords(), drums=FakeDrums())
    data = json.loads(result.files["notalar"].read_text(encoding="utf-8"))
    assert data["bicim"] == "sesnota-notalar/1"
    assert data["tempo_bpm"] == pytest.approx(120, abs=1) and data["olcu"] == "4/4"
    names = {p["parca"]: p for p in data["partiler"]}
    assert set(names) == {"vocals", "bass", "other", "drums"} and names["drums"]["davul"] is True
    first = names["vocals"]["notalar"][0]
    assert first == [0.0, 0.5, 72, 90]  # [başlangıç sn, bitiş sn, MIDI, şiddet]
    assert [c["sembol"] for c in data["akorlar"]] == ["C", "Am"]
