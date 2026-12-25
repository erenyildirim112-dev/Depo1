"""Arka uç kayıt defteri: her aşama için "ad → modül:sınıf".

Yeni bir araç eklemek için o aşamanın arayüzünü (``*/base.py`` içindeki Protocol)
uygulayan bir sınıf yazıp buraya bir satır eklemek yeter. İçe aktarma tembeldir:
kurulu olmayan bir araç yalnız seçildiğinde hata verir.
"""

from __future__ import annotations

from importlib import import_module
from typing import Any

from .errors import SesNotaError

BACKENDS: dict[str, dict[str, str]] = {
    "separator": {
        "demucs": "sesnota.separation.demucs_sep:DemucsSeparator",
        "yok": "sesnota.separation.passthrough:NoSeparation",
    },
    "transcriber": {
        "basic-pitch": "sesnota.transcription.basic_pitch_tr:BasicPitchTranscriber",
        "muscriptor": "sesnota.transcription.muscriptor_tr:MuScriptorTranscriber",
    },
    "drums": {
        "drumscript": "sesnota.drums.drumscript_tr:DrumScriptTranscriber",
    },
    "chords": {
        "sablon": "sesnota.chords.template:TemplateChordRecognizer",
        "libretta": "sesnota.chords.libretta_ch:LibrettaChordRecognizer",
    },
}


def names(kind: str) -> list[str]:
    return list(BACKENDS[kind])


def create(kind: str, name: str, **kwargs: Any) -> Any:
    try:
        target = BACKENDS[kind][name]
    except KeyError:
        raise SesNotaError(
            f"Bilinmeyen {kind} aracı: {name!r}.", hint=f"Seçenekler: {', '.join(names(kind))}"
        ) from None
    module_name, _, class_name = target.partition(":")
    cls = getattr(import_module(module_name), class_name)
    return cls(**kwargs)
