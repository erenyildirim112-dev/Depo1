"""Yerleşik akor tanıyıcı ("Chordify benzeri" yaklaşım; yalnız librosa, ISC lisansı).

1. Harmonik bileşen ayrılır (vurmalı sesler kroma'yı bozar).
2. CQT kroma, vuruşlara hizalanarak ortalanır (her vuruş bir gözlem).
3. Her vuruş, akor şablonlarıyla (kök × nitelik) kosinüs benzerliğiyle puanlanır.
4. Viterbi kod çözme, akorun sık sık zıplamasını engeller (aynı akorda kalma olasılığı yüksek).
5. Ardışık aynı akorlar birleştirilir. Çok sessiz vuruşlar "N" (akor yok) sayılır.
"""

from __future__ import annotations

from pathlib import Path

import numpy as np

from . import NOTE_NAMES
from ..models import AnalysisInfo, ChordSegment
from ..progress import StageProgress

INTERVALS = {
    "maj": (0, 4, 7), "min": (0, 3, 7), "7": (0, 4, 7, 10), "min7": (0, 3, 7, 10),
    "maj7": (0, 4, 7, 11), "dim": (0, 3, 6), "aug": (0, 4, 8), "sus4": (0, 5, 7), "sus2": (0, 2, 7),
}
SR = 22050
HOP = 512


class TemplateChordRecognizer:
    def __init__(
        self,
        qualities: tuple[str, ...] = ("maj", "min", "7", "min7"),
        self_transition: float = 0.8,
        sharpness: float = 12.0,
        silence_ratio: float = 0.05,
    ):
        self.qualities = qualities
        self.self_transition = self_transition
        self.sharpness = sharpness
        self.silence_ratio = silence_ratio

    def labels(self) -> list[str]:
        return [f"{NOTE_NAMES[r]}:{q}" for q in self.qualities for r in range(12)] + ["N"]

    def templates(self) -> np.ndarray:
        rows = []
        for q in self.qualities:
            for root in range(12):
                t = np.zeros(12)
                t[[(root + i) % 12 for i in INTERVALS[q]]] = 1.0
                t[root] += 0.5  # kök sesine biraz daha ağırlık: C ile Am7 vb. karışmasın
                rows.append(t / np.linalg.norm(t))
        return np.array(rows)

    def recognize(self, audio_path: Path, analysis: AnalysisInfo, progress: StageProgress) -> list[ChordSegment]:
        import librosa

        progress.update(0.05, "Akor: ses yükleniyor")
        y, sr = librosa.load(str(audio_path), sr=SR, mono=True)
        duration = len(y) / sr
        progress.update(0.2, "Akor: harmonik bileşen ayrılıyor")
        y_h = librosa.effects.harmonic(y, margin=4)
        chroma = librosa.feature.chroma_cqt(y=y_h, sr=sr, hop_length=HOP)
        rms = librosa.feature.rms(y=y_h, hop_length=HOP)[0]
        progress.update(0.6, "Akor: vuruşlara hizalanıyor")

        beat_frames = librosa.time_to_frames(analysis.beat_times, sr=sr, hop_length=HOP)
        beat_frames = np.unique(np.clip(beat_frames, 0, chroma.shape[1] - 1))
        bounds = librosa.util.fix_frames(beat_frames, x_min=0, x_max=chroma.shape[1])
        beat_chroma = librosa.util.sync(chroma, bounds, aggregate=np.median)
        beat_rms = librosa.util.sync(rms[None, :], bounds, aggregate=np.mean)[0]
        times = librosa.frames_to_time(bounds, sr=sr, hop_length=HOP)
        times = np.append(times, duration)[: beat_chroma.shape[1] + 1]

        # Gözlem olasılıkları: şablon benzerliği → softmax; sessiz vuruşta "N" baskın
        norm = beat_chroma / (np.linalg.norm(beat_chroma, axis=0, keepdims=True) + 1e-9)
        scores = self.templates() @ norm
        silent = beat_rms < self.silence_ratio * (beat_rms.max() + 1e-9)
        n_score = np.where(silent, 1.0, scores.max(axis=0) - 0.15)
        scores = np.vstack([scores, n_score[None, :]])
        probs = np.exp(self.sharpness * (scores - scores.max(axis=0, keepdims=True)))
        probs /= probs.sum(axis=0, keepdims=True)

        transition = librosa.sequence.transition_loop(len(probs), self.self_transition)
        path = librosa.sequence.viterbi(probs, transition)
        progress.update(0.9, "Akor: dizi çözüldü")

        labels = self.labels()
        segments: list[ChordSegment] = []
        for i, state in enumerate(path):
            start, end = float(times[i]), float(times[i + 1])
            label, conf = labels[state], float(probs[state, i])
            if end <= start:
                continue
            if segments and segments[-1].label == label:
                prev = segments[-1]
                prev.end = end
                prev.confidence = max(prev.confidence, conf)
            else:
                segments.append(ChordSegment(start, end, label, conf))
        progress.update(1.0, f"{sum(s.label != 'N' for s in segments)} akor")
        return segments
