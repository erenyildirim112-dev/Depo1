"""Hat ayarları. Komut satırı ve web arayüzü bu sınıfı doldurur."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass
class PipelineConfig:
    # Aşama araçları (registry.BACKENDS adları). None: aşama atlanır.
    separator: str = "demucs"
    transcriber: str = "basic-pitch"
    drums: str | None = "drumscript"
    chords: str | None = "sablon"
    pdf: bool = True

    # Araçlara özel ayarlar (registry.create'e anahtar sözcük olarak geçer)
    separator_options: dict[str, Any] = field(default_factory=dict)  # demucs: {"model": "htdemucs_6s", "device": "cuda"}
    transcriber_options: dict[str, Any] = field(default_factory=dict)
    drums_options: dict[str, Any] = field(default_factory=dict)
    chords_options: dict[str, Any] = field(default_factory=dict)

    # Notasyon
    title: str | None = None
    time_signature: str = "4/4"
    triplets: bool = False          # nicemlemede sekizlik triole de kullanılsın mı
    musescore_path: str | None = None

    # Girdi sınırları
    max_duration_s: float = 15 * 60
