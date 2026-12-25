"""FastAPI uygulaması.

    GET  /api/durum                      sunucu hazır mı, erişim kodu gerekli mi / doğru mu, kuyruk
    POST /api/isler                      ses dosyası + seçenekler → iş (202)
    GET  /api/isler/{id}                 durum, ilerleme, aşamalar, uyarılar, hata, dosyalar
    GET  /api/isler/{id}/dosya/{anahtar}  çıktı dosyası (musicxml, midi, pdf, notalar, parca:vocals…)
    GET  /                               ön yüz

İnternete açık çalıştırmak için ortam değişkenleri (hepsi isteğe bağlı):

    SESNOTA_ERISIM_KODU      verilirse her API isteği bu kodu ister (başlık X-Erisim-Kodu ya da ?kod=)
    SESNOTA_IZINLI_KOKENLER  tarayıcıdan erişebilecek siteler, virgülle (varsayılan: hepsi, "*")
    SESNOTA_SAATLIK_IS       bir IP adresinin saatte başlatabileceği iş sayısı (varsayılan 6)
    SESNOTA_AZAMI_KUYRUK     sırada ve çalışan iş sınırı (varsayılan 3)
    SESNOTA_IS_OMRU_SAAT     biten işlerin dosyaları bu kadar saat sonra silinir (varsayılan 6)
    SESNOTA_AZAMI_MB         yükleme boyutu sınırı (varsayılan 200)
    SESNOTA_AZAMI_SURE_SN    kayıt süresi sınırı (varsayılan 900)

Erişim kodu kimlik doğrulamanın yerini tutmaz ama kişisel kullanımda sunucuyu yabancılara kapatır.
Kod tarayıcıdan başlıkla gönderilir; çerez kullanılmadığı için CORS "*" güvenlidir.
"""

from __future__ import annotations

import hmac
import os
import threading
import time
from collections import deque
from pathlib import Path

from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from .. import __version__
from ..audio import SUPPORTED_SUFFIXES
from ..config import PipelineConfig
from .jobs import JobManager, RunFn, default_run

STATIC = Path(__file__).parent / "static"
DEMUCS_MODELS = ("htdemucs", "htdemucs_ft", "htdemucs_6s")
CHUNK = 1 << 20
CODE_HEADER = "X-Erisim-Kodu"


def _env_int(name: str, default: int) -> int:
    try:
        return int(os.environ.get(name, default))
    except ValueError:
        return default


class RateLimiter:
    """Kayan pencere: bir anahtar (IP) `window_s` içinde en çok `limit` iş başlatabilir."""

    def __init__(self, limit: int, window_s: float = 3600):
        self.limit, self.window_s = limit, window_s
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def allow(self, key: str, now: float | None = None) -> bool:
        if self.limit <= 0:
            return True
        now = time.time() if now is None else now
        with self._lock:
            hits = self._hits.setdefault(key, deque())
            while hits and now - hits[0] >= self.window_s:
                hits.popleft()
            if len(hits) >= self.limit:
                return False
            hits.append(now)
            return True


def client_ip(request: Request) -> str:
    # Hugging Face, Render, Cloud Run gibi barındırıcılar gerçek adresi X-Forwarded-For'un başına yazar.
    forwarded = request.headers.get("x-forwarded-for", "")
    return forwarded.split(",")[0].strip() or (request.client.host if request.client else "?")


def create_app(
    work_root: str | Path = "sesnota-isler",
    run: RunFn = default_run,
    max_mb: int | None = None,
    *,
    access_code: str | None = None,
    origins: list[str] | None = None,
    per_hour: int | None = None,
    max_queue: int | None = None,
    keep_hours: float | None = None,
    max_duration_s: float | None = None,
) -> FastAPI:
    max_bytes = int(max_mb or _env_int("SESNOTA_AZAMI_MB", 200)) * 1024 * 1024
    code = access_code if access_code is not None else os.environ.get("SESNOTA_ERISIM_KODU", "").strip()
    if origins is None:
        origins = [o.strip() for o in os.environ.get("SESNOTA_IZINLI_KOKENLER", "*").split(",") if o.strip()] or ["*"]
    limiter = RateLimiter(per_hour if per_hour is not None else _env_int("SESNOTA_SAATLIK_IS", 6))
    queue_limit = max_queue if max_queue is not None else _env_int("SESNOTA_AZAMI_KUYRUK", 3)
    keep_s = 3600 * (keep_hours if keep_hours is not None else float(os.environ.get("SESNOTA_IS_OMRU_SAAT", 6)))
    max_duration = max_duration_s or float(_env_int("SESNOTA_AZAMI_SURE_SN", 900))

    jobs = JobManager(Path(work_root), run)
    jobs.cleanup(keep_s, include_orphans=True)
    app = FastAPI(title="sesnota", version=__version__)
    app.state.jobs = jobs
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_methods=["GET", "POST"],
        allow_headers=[CODE_HEADER, "Content-Type"],
        expose_headers=["Content-Disposition"],
        max_age=600,
    )

    def given_code(request: Request) -> str:
        return request.headers.get(CODE_HEADER) or request.query_params.get("kod") or ""

    def require_code(request: Request) -> None:
        if code and not hmac.compare_digest(given_code(request).encode(), code.encode()):
            raise HTTPException(
                401,
                {"message": "Erişim kodu yanlış ya da eksik.", "hint": "Sunucuyu kuran kişiden kodu alıp ayarlara yazın."},
            )

    @app.get("/", include_in_schema=False)
    def index() -> FileResponse:
        return FileResponse(STATIC / "index.html")

    @app.get("/api/durum")
    def status(request: Request) -> dict:
        """Bağlantı denemesi: kod gerektirmez; verilen kodun doğru olup olmadığını söyler."""
        return {
            "ad": "sesnota",
            "surum": __version__,
            "kod_gerekli": bool(code),
            "kod_dogru": (not code) or hmac.compare_digest(given_code(request).encode(), code.encode()),
            "kuyruk": jobs.active_count(),
            "azami_mb": max_bytes // (1024 * 1024),
            "azami_sure_sn": max_duration,
        }

    @app.post("/api/isler", status_code=202, dependencies=[Depends(require_code)])
    async def create_job(
        request: Request,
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
            raise HTTPException(400, {"message": f"Desteklenmeyen biçim: {suffix or '(uzantısız)'}", "hint": "MP3, M4A, WAV, FLAC, OGG, AAC, AIFF ya da MP4/MOV (video) yükleyin."})
        if model not in DEMUCS_MODELS:
            raise HTTPException(400, {"message": f"Bilinmeyen Demucs modeli: {model}"})
        jobs.cleanup(keep_s)
        if queue_limit > 0 and jobs.active_count() >= queue_limit:
            raise HTTPException(429, {"message": f"Sunucu şu an meşgul (sırada {jobs.active_count()} iş var).", "hint": "Birkaç dakika sonra yeniden deneyin."})
        if not limiter.allow(client_ip(request)):
            raise HTTPException(429, {"message": f"Saatte en fazla {limiter.limit} şarkı işlenebilir.", "hint": "Biraz sonra yeniden deneyin."})

        job = jobs.new_job(name)
        input_path = job.dir / f"girdi{suffix}"
        size = 0
        with input_path.open("wb") as out:
            while chunk := await dosya.read(CHUNK):
                size += len(chunk)
                if size > max_bytes:
                    out.close()
                    jobs.discard(job)
                    raise HTTPException(413, {"message": f"Dosya çok büyük (sınır {max_bytes // (1024 * 1024)} MB)."})
                out.write(chunk)

        config = PipelineConfig(
            separator="demucs" if ayirma else "yok",
            separator_options={"model": model} if ayirma else {},
            drums="drumscript" if davul else None,
            chords="sablon" if akor else None,
            pdf=pdf,
            title=baslik.strip() or Path(name).stem,
            max_duration_s=max_duration,
        )
        jobs.start(job, input_path, config)
        return jobs.snapshot(job)

    @app.get("/api/isler/{job_id}", dependencies=[Depends(require_code)])
    def job_status(job_id: str) -> dict:
        job = jobs.get(job_id)
        if job is None:
            raise HTTPException(404, {"message": "İş bulunamadı.", "hint": "Sunucu yeniden başlamış ya da işin süresi dolmuş olabilir."})
        return jobs.snapshot(job)

    @app.get("/api/isler/{job_id}/dosya/{key}", dependencies=[Depends(require_code)])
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
