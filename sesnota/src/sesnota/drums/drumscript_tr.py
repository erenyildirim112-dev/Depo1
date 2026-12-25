"""DrumScript (Apache-2.0) ile davul notası.

DrumScript makine öğrenmesi kullanmaz: tempo + vuruş başı (onset) bulma + öznitelik tabanlı
sınıflandırma (kick / snare / hi-hat …). Demucs zaten davul parçasını ayırdığı için
``full_song=False`` ile çağrılır. Kurulum: ``pip install 'sesnota[davul]'`` (torch'u <2.9 tutar).
"""

from __future__ import annotations

import contextlib
import io
from pathlib import Path

from ..errors import MissingDependencyError, StageError
from ..models import AnalysisInfo, NoteEvent, Stem, Track
from ..progress import StageProgress


def dedupe_hits(notes: list[NoteEvent], window_s: float = 0.03) -> list[NoteEvent]:
    """Aynı çalgıya ``window_s`` içinde düşen ikinci vuruşu atar (DrumScript bazen çift yazar)."""
    last: dict[int, float] = {}
    out = []
    for n in notes:
        if n.start - last.get(n.pitch, -1.0) >= window_s:
            out.append(n)
            last[n.pitch] = n.start
    return out


class DrumScriptTranscriber:
    def __init__(self, is_rudiment: bool = False):
        self.is_rudiment = is_rudiment

    def transcribe(self, stem: Stem, analysis: AnalysisInfo, work_dir: Path, progress: StageProgress) -> Track:
        try:
            import drumscript
        except ImportError as exc:
            raise MissingDependencyError("drumscript", "davul") from exc
        import pretty_midi

        progress.update(0.1, "DrumScript: vuruşlar sınıflandırılıyor")
        work_dir.mkdir(parents=True, exist_ok=True)
        log = io.StringIO()
        with contextlib.redirect_stdout(log):  # DrumScript ilerlemesini print ile yazar
            result = drumscript.transcribe(
                str(stem.path),
                full_song=False,
                time_signature=analysis.time_signature,
                is_rudiment=self.is_rudiment,
                output_dir=str(work_dir),
                output_filename="davul_drumscript",
                midi_only=True,
            )
        midi_path = Path(result.get("midi_path") or "")
        if not midi_path.is_file():
            tail = " ".join(log.getvalue().strip().splitlines()[-3:])
            raise StageError("DrumScript MIDI dosyası üretmedi.", hint=tail or None)
        midi = pretty_midi.PrettyMIDI(str(midi_path))
        notes = sorted(
            (
                NoteEvent(start=float(n.start), end=float(n.end), pitch=int(n.pitch), velocity=int(n.velocity))
                for inst in midi.instruments
                for n in inst.notes
            ),
            key=lambda n: (n.start, n.pitch),
        )
        notes = dedupe_hits(notes)
        progress.update(1.0, f"Davul: {len(notes)} vuruş")
        return Track(name="Davul", stem=stem.name, program=0, is_drum=True, notes=notes)
