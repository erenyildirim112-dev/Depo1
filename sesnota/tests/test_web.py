"""Web API: yükleme, iş durumu, indirme, hatalar (hat sahte bir işlevle değiştirilir)."""

import time

import pytest
from fastapi.testclient import TestClient

from sesnota.errors import ModelLoadError
from sesnota.models import AnalysisInfo, PipelineResult
from sesnota.web.app import create_app


def fake_run(input_path, out_dir, config, on_progress):
    from sesnota.pipeline import STAGES
    from sesnota.progress import ProgressTracker

    if config.title == "patla":
        raise ModelLoadError("Demucs modeli yüklenemedi.", hint="İnternet bağlantısını denetleyin.", stage="ayirma")
    tracker = ProgressTracker(STAGES, on_progress)
    for stage in STAGES:
        tracker.begin(stage.key).finish("done")
    out_dir = out_dir.resolve()  # gerçek hat gibi mutlak yol döndür
    out_dir.mkdir(parents=True, exist_ok=True)
    xml = out_dir / "eser.musicxml"
    xml.write_text("<score-partwise/>", encoding="utf-8")
    analysis = AnalysisInfo(1.0, 120.0, [0.0], 22050)
    return PipelineResult(out_dir, analysis, [], [], [], {"musicxml": xml}, [f"ayırma={config.separator}"])


@pytest.fixture
def client(tmp_path):
    return TestClient(create_app(tmp_path / "isler", run=fake_run, max_mb=1))


def wait(client, job_id):
    for _ in range(100):
        job = client.get(f"/api/isler/{job_id}").json()
        if job["durum"] in ("bitti", "hata"):
            return job
        time.sleep(0.02)
    raise AssertionError("iş bitmedi")


def test_on_yuz(client):
    r = client.get("/")
    assert r.status_code == 200 and "sesnota" in r.text


def test_yukle_izle_indir(client):
    r = client.post("/api/isler", files={"dosya": ("şarkı.mp3", b"ID3...", "audio/mpeg")}, data={"ayirma": "false"})
    assert r.status_code == 202
    job = wait(client, r.json()["id"])
    assert job["durum"] == "bitti" and job["ilerleme"] == 1.0
    assert job["uyarilar"] == ["ayırma=yok"]
    assert all(a["durum"] == "bitti" for a in job["asamalar"])
    d = client.get(f"/api/isler/{job['id']}/dosya/musicxml")
    assert d.status_code == 200 and d.text == "<score-partwise/>"
    assert "eser.musicxml" in d.headers["content-disposition"]


def test_hata_durumu_asama_ve_oneri(client):
    r = client.post("/api/isler", files={"dosya": ("a.wav", b"RIFF", "audio/wav")}, data={"baslik": "patla"})
    job = wait(client, r.json()["id"])
    assert job["durum"] == "hata"
    assert job["hata"]["stage"] == "ayirma" and job["hata"]["hint"]
    assert next(a for a in job["asamalar"] if a["anahtar"] == "ayirma")["durum"] == "hata"


def test_desteklenmeyen_bicim_ve_boyut(client):
    r = client.post("/api/isler", files={"dosya": ("notlar.pdf", b"%PDF", "application/pdf")})
    assert r.status_code == 400 and "Desteklenmeyen" in r.json()["detail"]["message"]
    r = client.post("/api/isler", files={"dosya": ("buyuk.wav", b"0" * (1024 * 1024 + 1), "audio/wav")})
    assert r.status_code == 413


def test_goreli_is_klasoru(tmp_path, monkeypatch):
    """`sesnota sunucu --is-klasoru isler` göreli yol verir; dosyalar yine indirilebilmeli."""
    monkeypatch.chdir(tmp_path)
    client = TestClient(create_app("isler", run=fake_run))
    r = client.post("/api/isler", files={"dosya": ("a.wav", b"RIFF", "audio/wav")})
    job = wait(client, r.json()["id"])
    assert job["dosyalar"] == ["musicxml"]
    assert client.get(f"/api/isler/{job['id']}/dosya/musicxml").status_code == 200


def test_bilinmeyen_is_ve_dosya(client):
    assert client.get("/api/isler/yok").status_code == 404
    r = client.post("/api/isler", files={"dosya": ("a.wav", b"RIFF", "audio/wav")})
    job = wait(client, r.json()["id"])
    assert client.get(f"/api/isler/{job['id']}/dosya/..%2F..%2Fetc%2Fpasswd").status_code == 404
