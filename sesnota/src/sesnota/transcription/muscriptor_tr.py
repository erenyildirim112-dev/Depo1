"""MuScriptor (Kyutai + Mirelo) ile çok enstrümanlı nota tanıma.

DİKKAT — lisans: kod MIT, model ağırlıkları CC BY-NC 4.0 (ticari kullanım YOK). Ağırlıklar
Hugging Face'te lisans onayı istenerek dağıtılır. Bu yüzden sınıf, ``allow_noncommercial=True``
açıkça verilmeden çalışmaz.

Not: MuScriptor davulu da yazar (``drums``); bu partiler ``is_drum`` olarak işaretlenir.
"""

from __future__ import annotations

from collections import defaultdict

from ..errors import LicenseError, MissingDependencyError, ModelLoadError
from ..models import AnalysisInfo, NoteEvent, Stem, Track
from ..progress import StageProgress

# MuScriptor çalgı grubu → General MIDI programı (bilinmeyenler piyano)
GM_PROGRAM = {
    "acoustic_piano": 0, "electric_piano": 4, "chromatic_percussion": 11, "organ": 16,
    "acoustic_guitar": 24, "clean_electric_guitar": 27, "distorted_electric_guitar": 30,
    "acoustic_bass": 32, "electric_bass": 33, "violin": 40, "viola": 41, "cello": 42,
    "contrabass": 43, "orchestral_harp": 46, "timpani": 47, "string_ensemble": 48,
    "synth_strings": 50, "voice": 53, "trumpet": 56, "trombone": 57, "tuba": 58,
    "french_horn": 60, "brass_section": 61, "soprano_and_alto_sax": 65, "tenor_sax": 66,
    "baritone_sax": 67, "oboe": 68, "english_horn": 69, "bassoon": 70, "clarinet": 71, "flutes": 73,
}


_SHARED: dict[tuple, object] = {}  # (boyut, cihaz) → yüklenmiş model; süreç boyunca paylaşılır


class MuScriptorTranscriber:
    def __init__(
        self,
        size: str = "medium",
        device: str | None = None,
        instruments: list[str] | None = None,
        allow_noncommercial: bool = False,
    ):
        self.size = size
        self.device = device
        self.instruments = instruments
        self.allow_noncommercial = allow_noncommercial
        self._model = None

    def _load_model(self):
        if not self.allow_noncommercial:
            raise LicenseError(
                "MuScriptor model ağırlıkları yalnız ticari olmayan kullanım içindir (CC BY-NC 4.0).",
                hint="Ticari olmayan bir iş için kullanıyorsanız allow_noncommercial=True "
                "(komut satırında --muscriptor-ticari-degil) ile açın.",
            )
        if self._model is None and (self.size, self.device) in _SHARED:
            self._model = _SHARED[(self.size, self.device)]
        if self._model is None:
            try:
                from muscriptor import TranscriptionModel
            except ImportError as exc:
                raise MissingDependencyError("muscriptor", "muscriptor") from exc
            try:
                self._model = TranscriptionModel.load_model(weights_path=self.size, device=self.device)
                _SHARED[(self.size, self.device)] = self._model
            except Exception as exc:
                raise ModelLoadError(
                    f"MuScriptor modeli yüklenemedi ({exc.__class__.__name__}).",
                    hint="Hugging Face'te MuScriptor model sayfasında lisansı onaylayıp "
                    "'hf auth login' ile giriş yapın.",
                ) from exc
        return self._model

    def transcribe(self, stem: Stem, analysis: AnalysisInfo, progress: StageProgress) -> list[Track]:
        model = self._load_model()
        from muscriptor import NoteEndEvent
        from muscriptor.events import ProgressEvent

        by_instrument: dict[str, list[NoteEvent]] = defaultdict(list)
        for event in model.transcribe(str(stem.path), instruments=self.instruments):
            if isinstance(event, ProgressEvent) and event.total:
                progress.update(event.completed / event.total, "MuScriptor çalışıyor")
            elif isinstance(event, NoteEndEvent):
                start = event.start_event
                by_instrument[start.instrument].append(NoteEvent(start.start_time, event.end_time, start.pitch, 90))
        tracks = []
        for instrument, notes in sorted(by_instrument.items()):
            notes.sort(key=lambda n: (n.start, n.pitch))
            tracks.append(
                Track(
                    name=instrument.replace("_", " "),
                    stem=stem.name,
                    program=GM_PROGRAM.get(instrument, 0),
                    is_drum=instrument == "drums",
                    notes=notes,
                )
            )
        return tracks
