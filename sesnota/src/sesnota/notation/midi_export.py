"""Partileri (Track) tek bir çok kanallı MIDI dosyasına yazar (pretty_midi, MIT)."""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import replace
from pathlib import Path

from ..models import Track


_TR = str.maketrans("ıİşŞğĞ", "iIsSgG")


def midi_safe(name: str) -> str:
    """MIDI parça adları Latin-1 olmalı: Türkçe harfler sadeleşir, kalanlar '?' olur."""
    return name.translate(_TR).encode("latin-1", "replace").decode("latin-1")


def shift_tracks(tracks: Iterable[Track], seconds: float) -> list[Track]:
    """Bütün notaları ``seconds`` kaydırır (notasyon için vuruşları dörtlük ızgarasına oturtmak)."""
    return [
        replace(t, notes=[replace(n, start=n.start + seconds, end=n.end + seconds) for n in t.notes])
        for t in tracks
    ]


def tracks_to_midi(tracks: Iterable[Track], tempo_bpm: float, path: Path, time_signature: str = "4/4") -> Path:
    import pretty_midi

    midi = pretty_midi.PrettyMIDI(initial_tempo=float(tempo_bpm))
    num, den = (int(x) for x in time_signature.split("/"))
    midi.time_signature_changes.append(pretty_midi.TimeSignature(num, den, 0.0))
    for track in tracks:
        inst = pretty_midi.Instrument(program=track.program, is_drum=track.is_drum, name=midi_safe(track.name))
        for n in track.notes:
            if n.end > n.start:
                inst.notes.append(pretty_midi.Note(velocity=n.velocity, pitch=n.pitch, start=max(0.0, n.start), end=n.end))
        midi.instruments.append(inst)
    path.parent.mkdir(parents=True, exist_ok=True)
    midi.write(str(path))
    return path
