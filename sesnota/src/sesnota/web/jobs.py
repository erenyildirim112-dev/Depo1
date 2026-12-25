"""Arka plan işleri.

Ağır modeller (Demucs, Basic Pitch) bellekte bir kez tutulur ve işler tek bir işçi iş
parçacığında sırayla çalışır: bir GPU/CPU'yu iki iş aynı anda paylaşmaz. Ölçeklemek için
bu sınıf bir iş kuyruğuyla (RQ, Celery, Arq) değiştirilebilir; API aynı kalır.
"""

from __future__ import annotations

import logging
import shutil
import threading
import time
import uuid
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from pathlib import Path

from ..config import PipelineConfig
from ..errors import SesNotaError
from ..models import PipelineResult
from ..pipeline import STAGES, Pipeline
from ..progress import ProgressCallback, ProgressEvent

log = logging.getLogger("sesnota.web")

RunFn = Callable[[Path, Path, PipelineConfig, ProgressCallback], PipelineResult]


def default_run(input_path: Path, out_dir: Path, config: PipelineConfig, on_progress: ProgressCallback) -> PipelineResult:
    return Pipeline(config).run(input_path, out_dir, on_progress)


@dataclass
class Job:
    id: str
    dir: Path
    filename: str
    state: str = "sirada"  # sirada | calisiyor | bitti | hata
    progress: float = 0.0
    stage: str | None = None
    message: str = ""
    stages: dict[str, str] = field(default_factory=lambda: {s.key: "bekliyor" for s in STAGES})
    warnings: list[str] = field(default_factory=list)
    error: dict | None = None
    files: dict[str, str] = field(default_factory=dict)
    created: float = field(default_factory=time.time)

    @property
    def out_dir(self) -> Path:
        return self.dir / "cikti"

    def public(self) -> dict:
        return {
            "id": self.id,
            "dosya": self.filename,
            "durum": self.state,
            "ilerleme": round(self.progress, 4),
            "asama": self.stage,
            "mesaj": self.message,
            "asamalar": [{"anahtar": s.key, "ad": s.label, "durum": self.stages[s.key]} for s in STAGES],
            "uyarilar": self.warnings,
            "hata": self.error,
            "dosyalar": sorted(self.files),
        }


_STATE = {"running": "calisiyor", "done": "bitti", "skipped": "atlandi", "failed": "hata"}


class JobManager:
    def __init__(self, root: Path, run: RunFn = default_run):
        self.root = Path(root).resolve()  # hat mutlak yollar döndürür; karşılaştırma için şart
        self.root.mkdir(parents=True, exist_ok=True)
        self._run_fn = run
        self._jobs: dict[str, Job] = {}
        self._lock = threading.Lock()
        self._executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="sesnota-is")

    def new_job(self, filename: str) -> Job:
        job_id = uuid.uuid4().hex[:12]
        job = Job(id=job_id, dir=self.root / job_id, filename=filename)
        job.dir.mkdir(parents=True)
        with self._lock:
            self._jobs[job_id] = job
        return job

    def start(self, job: Job, input_path: Path, config: PipelineConfig) -> None:
        self._executor.submit(self._run, job, input_path, config)

    def active_count(self) -> int:
        """Sırada bekleyen ve çalışan işler."""
        with self._lock:
            return sum(j.state in ("sirada", "calisiyor") for j in self._jobs.values())

    def discard(self, job: Job) -> None:
        """Başlatılmadan vazgeçilen iş (ör. dosya sınırı aşıldı)."""
        with self._lock:
            self._jobs.pop(job.id, None)
        shutil.rmtree(job.dir, ignore_errors=True)

    def cleanup(self, max_age_s: float, include_orphans: bool = False, now: float | None = None) -> int:
        """Biten (ya da hatalı) ve ``max_age_s``'den eski işleri bellekten ve diskten siler.
        ``include_orphans``: önceki çalıştırmadan kalmış, bellekte olmayan eski klasörleri de siler."""
        now = time.time() if now is None else now
        with self._lock:
            old = [j for j in self._jobs.values() if j.state in ("bitti", "hata") and now - j.created > max_age_s]
            for j in old:
                del self._jobs[j.id]
            known = set(self._jobs)
        for j in old:
            shutil.rmtree(j.dir, ignore_errors=True)
        removed = len(old)
        if include_orphans:
            for d in self.root.iterdir():
                if d.is_dir() and d.name not in known and now - d.stat().st_mtime > max_age_s:
                    shutil.rmtree(d, ignore_errors=True)
                    removed += 1
        return removed

    def get(self, job_id: str) -> Job | None:
        with self._lock:
            return self._jobs.get(job_id)

    def snapshot(self, job: Job) -> dict:
        with self._lock:
            return job.public()

    def _run(self, job: Job, input_path: Path, config: PipelineConfig) -> None:
        def on_progress(ev: ProgressEvent) -> None:
            with self._lock:
                job.state = "calisiyor"
                job.progress = ev.overall
                job.stage = ev.stage
                job.message = ev.message
                job.stages[ev.stage] = _STATE.get(ev.state, ev.state)

        with self._lock:
            job.state = "calisiyor"
        try:
            result = self._run_fn(input_path, job.out_dir, config, on_progress)
        except SesNotaError as exc:
            with self._lock:
                job.state, job.error = "hata", exc.to_dict()
                if exc.stage in job.stages:
                    job.stages[exc.stage] = "hata"
        except Exception as exc:  # beklenmeyen: ayrıntı kayda, kullanıcıya kısa ileti
            log.exception("İş %s başarısız", job.id)
            with self._lock:
                job.state = "hata"
                job.error = {"type": exc.__class__.__name__, "message": "Beklenmeyen bir hata oluştu.", "hint": str(exc), "stage": job.stage}
        else:
            with self._lock:
                job.files = {
                    key: str(path.relative_to(job.out_dir))
                    for key, path in result.files.items()
                    if job.out_dir in path.parents
                }
                job.warnings = list(result.warnings)
                job.progress, job.state = 1.0, "bitti"
