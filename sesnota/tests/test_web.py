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


# --- İnternete açık çalışma: erişim kodu, CORS, sınırlar, temizlik --------------------------------------


def _post(client, headers=None, name="a.wav"):
    return client.post("/api/isler", files={"dosya": (name, b"RIFF", "audio/wav")}, headers=headers or {})


def test_erisim_kodu(tmp_path):
    client = TestClient(create_app(tmp_path / "isler", run=fake_run, access_code="gizli-123"))
    d = client.get("/api/durum").json()
    assert d["kod_gerekli"] is True and d["kod_dogru"] is False
    assert client.get("/api/durum", headers={"X-Erisim-Kodu": "gizli-123"}).json()["kod_dogru"] is True
    r = _post(client)
    assert r.status_code == 401 and "Erişim kodu" in r.json()["detail"]["message"]
    assert _post(client, {"X-Erisim-Kodu": "yanlis"}).status_code == 401
    r = _post(client, {"X-Erisim-Kodu": "gizli-123"})
    assert r.status_code == 202
    job_id = r.json()["id"]
    assert client.get(f"/api/isler/{job_id}").status_code == 401
    for _ in range(100):
        job = client.get(f"/api/isler/{job_id}", headers={"X-Erisim-Kodu": "gizli-123"}).json()
        if job["durum"] == "bitti":
            break
        time.sleep(0.02)
    # İndirme bağlantıları başlık gönderemez: ?kod= de kabul edilir.
    assert client.get(f"/api/isler/{job_id}/dosya/musicxml").status_code == 401
    assert client.get(f"/api/isler/{job_id}/dosya/musicxml?kod=gizli-123").status_code == 200


def test_cors_on_ucus(tmp_path):
    client = TestClient(create_app(tmp_path / "isler", run=fake_run, origins=["https://ornek.github.io"]))
    pre = {"Origin": "https://ornek.github.io", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "x-erisim-kodu"}
    r = client.options("/api/isler", headers=pre)
    assert r.status_code == 200 and r.headers["access-control-allow-origin"] == "https://ornek.github.io"
    assert "x-erisim-kodu" in r.headers["access-control-allow-headers"].lower()
    r = client.options("/api/isler", headers={**pre, "Origin": "https://baska.site"})
    assert "access-control-allow-origin" not in r.headers
    # Varsayılan: her kökene açık (kimlik çerezle değil başlıkla gönderilir).
    open_client = TestClient(create_app(tmp_path / "isler2", run=fake_run))
    r = open_client.get("/api/durum", headers={"Origin": "https://herhangi.site"})
    assert r.headers["access-control-allow-origin"] == "*"


def test_saatlik_sinir(tmp_path):
    client = TestClient(create_app(tmp_path / "isler", run=fake_run, per_hour=2))
    assert _post(client).status_code == 202
    assert _post(client).status_code == 202
    r = _post(client)
    assert r.status_code == 429 and "Saatte en fazla 2" in r.json()["detail"]["message"]
    # Başka IP (vekil arkasında X-Forwarded-For) ayrı sayılır.
    assert _post(client, {"X-Forwarded-For": "203.0.113.9"}).status_code == 202


def test_kuyruk_siniri(tmp_path):
    import threading

    gate = threading.Event()

    def slow_run(input_path, out_dir, config, on_progress):
        gate.wait(5)
        return fake_run(input_path, out_dir, config, on_progress)

    client = TestClient(create_app(tmp_path / "isler", run=slow_run, max_queue=1))
    assert _post(client).status_code == 202
    r = _post(client)
    assert r.status_code == 429 and "meşgul" in r.json()["detail"]["message"]
    assert client.get("/api/durum").json()["kuyruk"] == 1
    gate.set()


def test_eski_isler_silinir(tmp_path):
    client = TestClient(create_app(tmp_path / "isler", run=fake_run))
    job = wait(client, _post(client).json()["id"])
    jobs = client.app.state.jobs
    job_dir = jobs.get(job["id"]).dir
    orphan = tmp_path / "isler" / "eski-artik"
    orphan.mkdir()
    assert jobs.cleanup(3600) == 0  # henüz yeni
    import time as _t

    assert jobs.cleanup(3600, include_orphans=True, now=_t.time() + 7200) == 2
    assert not job_dir.exists() and not orphan.exists()
    assert client.get(f"/api/isler/{job['id']}").status_code == 404


def test_telefon_bicimleri_kabul_edilir(tmp_path):
    client = TestClient(create_app(tmp_path / "isler", run=fake_run))
    for name in ("kayit.m4a", "video.mov", "ses.aac", "klip.mp4"):
        assert _post(client, name=name).status_code == 202, name
    r = _post(client, name="belge.pdf")
    assert r.status_code == 400 and "MP4/MOV" in r.json()["detail"]["hint"]
