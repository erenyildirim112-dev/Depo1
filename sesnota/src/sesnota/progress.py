"""Aşama ağırlıklı ilerleme bildirimi.

Her aşamanın genel ilerlemedeki payı (ağırlığı) baştan bellidir. Aşama içi
ilerleme 0..1 arası bildirilir; ``ProgressTracker`` bunu genel 0..1 değerine
çevirip geri çağırma işlevine verir. Değer hiçbir zaman geri gitmez.
"""

from __future__ import annotations

import threading
from collections.abc import Callable, Sequence
from dataclasses import dataclass


@dataclass(frozen=True)
class ProgressEvent:
    stage: str             # aşama kimliği, ör. "ayirma"
    label: str             # kullanıcıya görünen ad, ör. "Parçalara ayırma"
    stage_fraction: float  # aşama içi ilerleme, 0..1
    overall: float         # genel ilerleme, 0..1
    message: str = ""
    state: str = "running"  # running | done | skipped | failed


ProgressCallback = Callable[[ProgressEvent], None]


@dataclass(frozen=True)
class Stage:
    key: str
    label: str
    weight: float


class StageProgress:
    """Bir aşamanın ilerleme kalemi. Aşama kodu yalnız bunu görür."""

    def __init__(self, tracker: ProgressTracker, stage: Stage, start: float, span: float):
        self._tracker = tracker
        self.stage = stage
        self._start = start
        self._span = span
        self._fraction = 0.0

    def update(self, fraction: float, message: str = "") -> None:
        fraction = min(1.0, max(self._fraction, float(fraction)))
        self._fraction = fraction
        self._tracker._emit(self.stage, fraction, self._start + self._span * fraction, message, "running")

    def sub(self, index: int, count: int) -> StageProgress:
        """Aşamanın ``index``. dilimi (ör. her parça için ayrı bir nota tanıma)."""
        count = max(1, count)
        span = self._span / count
        return StageProgress(self._tracker, self.stage, self._start + span * index, span)

    def finish(self, state: str, message: str = "") -> None:
        self._fraction = 1.0
        self._tracker._emit(self.stage, 1.0, self._start + self._span, message, state)


class ProgressTracker:
    def __init__(self, stages: Sequence[Stage], callback: ProgressCallback | None = None):
        total = sum(s.weight for s in stages) or 1.0
        self._spans: dict[str, tuple[Stage, float, float]] = {}
        acc = 0.0
        for s in stages:
            span = s.weight / total
            self._spans[s.key] = (s, acc, span)
            acc += span
        self._callback = callback
        self._overall = 0.0
        self._lock = threading.Lock()

    def begin(self, key: str, message: str = "") -> StageProgress:
        stage, start, span = self._spans[key]
        sp = StageProgress(self, stage, start, span)
        self._emit(stage, 0.0, start, message, "running")
        return sp

    def skip(self, key: str, message: str = "") -> None:
        stage, start, span = self._spans[key]
        self._emit(stage, 1.0, start + span, message, "skipped")

    def _emit(self, stage: Stage, fraction: float, overall: float, message: str, state: str) -> None:
        with self._lock:
            self._overall = max(self._overall, min(1.0, overall))
            event = ProgressEvent(stage.key, stage.label, fraction, self._overall, message, state)
        if self._callback is not None:
            self._callback(event)
