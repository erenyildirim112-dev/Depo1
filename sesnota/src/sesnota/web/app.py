"""FastAPI uygulaması.

    POST /api/isler                     ses dosyası + seçenekler → iş (202)
    GET  /api/isler/{id}                durum, ilerleme, aşamalar, uyarılar, hata, dosyalar
    GET  /api/isler/{id}/dosya/{anahtar} çıktı dosyası (musicxml, midi, pdf, parca:vocals…)
    GET  /                              ön yüz

Kimlik doğrulama yoktur: varsayılan olarak yalnız 127.0.0.1'de dinler. İnternete açmadan önce
kimlik doğrulama, iş başına süre sınırı ve eski işlerin silinmesi eklenmeli.
"""

from __future__ import annotations

import os
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse

from ..audio import SUPPORTED_SUFFIXES
from ..config import PipelineConfig
from .jobs import JobManager, RunFn, default_run

STATIC = Path(__file__).parent / "static"
DEMUCS_MODELS = ("htdemucs", "htdemucs_ft", "htdemucs_6s")
CHUNK = 1 << 20


def create_app(work_root: str | Path = "sesnota-isler", run: RunFn = default_run, max_mb: int | None = None) -> FastAPI:
    max_bytes = int(max_mb or os.environ.get("SESNOTA_AZAMI_MB", 200)) * 1024 * 1024
    jobs = JobManager(Path(work_root), run)
    app = FastAPI(title="sesnota", version="0.1.0")
    app.state.jobs = jobs

    @app.get("/", include_in_schema=False)
    def index() -> FileResponse:
        return FileResponse(STATIC / "index.html")

    @app.post("/api/isler", status_code=202)
    async def create_job(
        dosya: UploadFile = File(...),
        model: str = Form("htdemucs"),
        ayirma: bool = Form(True),
        davul: bool = Form(True),
        akor: bool = Form(True),
        pdf: bool = Form(True),
        baslik: str = Form(""),
    ) -> dict:
        name = Path(dosya.filename or "kayit").name
        suffix = Path(name).suffix.lower()
        if suffix not in SUPPORTED_SUFFIXES:
            raise HTTPException(400, {"message": f"Desteklenmeyen biçim: {suffix or '(uzantısız)'}", "hint": "MP3, WAV, FLAC, OGG, M4A ya da AIFF yükleyin."})
        if model not in DEMUCS_MODELS:
            raise HTTPException(400, {"message": f"Bilinmeyen Demucs modeli: {model}"})

        job = jobs.new_job(name)
        input_path = job.dir / f"girdi{suffix}"
        size = 0
        with input_path.open("wb") as out:
            while chunk := await dosya.read(CHUNK):
                size += len(chunk)
                if size > max_bytes:
                    out.close()
                    input_path.unlink(missing_ok=True)
                    raise HTTPException(413, {"message": f"Dosya çok büyük (sınır {max_bytes // (1024 * 1024)} MB)."})
                out.write(chunk)

        config = PipelineConfig(
            separator="demucs" if ayirma else "yok",
            separator_options={"model": model} if ayirma else {},
            drums="drumscript" if davul else None,
            chords="sablon" if akor else None,
            pdf=pdf,
            title=baslik.strip() or Path(name).stem,
        )
        jobs.start(job, input_path, config)
        return jobs.snapshot(job)

    @app.get("/api/isler/{job_id}")
    def job_status(job_id: str) -> dict:
        job = jobs.get(job_id)
        if job is None:
            raise HTTPException(404, {"message": "İş bulunamadı."})
        return jobs.snapshot(job)

    @app.get("/api/isler/{job_id}/dosya/{key}")
    def job_file(job_id: str, key: str) -> FileResponse:
        job = jobs.get(job_id)
        if job is None or key not in job.files:
            raise HTTPException(404, {"message": "Dosya bulunamadı."})
        path = (job.out_dir / job.files[key]).resolve()
        if job.out_dir.resolve() not in path.parents or not path.is_file():
            raise HTTPException(404, {"message": "Dosya bulunamadı."})
        download = f"{Path(job.filename).stem}-{path.name}"
        return FileResponse(path, filename=download)

    return app
