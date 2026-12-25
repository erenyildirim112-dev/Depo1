"""Girdi denetimi ve hat başındaki ses analizi (süre, tempo, vuruşlar)."""

from __future__ import annotations

from pathlib import Path

import numpy as np

from .errors import InputError
from .models import AnalysisInfo

# .aac, .mp4, .mov (telefonda kayıt ve video): ffmpeg kurulu olmalı (Docker kalıbında var).
SUPPORTED_SUFFIXES = {".mp3", ".wav", ".flac", ".ogg", ".m4a", ".aif", ".aiff", ".aac", ".mp4", ".mov"}
ANALYSIS_SR = 22050


def validate_input(path: Path, max_duration_s: float) -> float:
    """Dosyayı denetler, süresini (saniye) döndürür."""
    path = Path(path)
    if not path.is_file():
        raise InputError(f"Dosya bulunamadı: {path.name}")
    if path.suffix.lower() not in SUPPORTED_SUFFIXES:
        raise InputError(
            f"Desteklenmeyen biçim: {path.suffix or '(uzantısız)'}",
            hint="MP3, M4A, WAV, FLAC, OGG, AAC, AIFF ya da MP4/MOV (video) yükleyin.",
        )
    import librosa

    try:
        duration = float(librosa.get_duration(path=str(path)))
    except Exception as exc:  # bozuk dosya, eksik çözücü…
        hint = "Dosya bozuk olabilir."
        if path.suffix.lower() in {".m4a", ".mp3"}:
            hint += " M4A/MP3 için ffmpeg kurulu olmalı."
        raise InputError(f"Ses dosyası okunamadı ({exc.__class__.__name__}).", hint=hint) from exc
    if duration < 1.0:
        raise InputError("Kayıt çok kısa (1 saniyeden az).")
    if duration > max_duration_s:
        raise InputError(
            f"Kayıt çok uzun ({duration / 60:.1f} dk). Sınır {max_duration_s / 60:.0f} dk.",
            hint="Kaydı bölerek yükleyin ya da PipelineConfig.max_duration_s'i artırın.",
        )
    return duration


def analyze(path: Path) -> AnalysisInfo:
    """Tempo ve vuruşları bulur. Notalar ve akorlar bu ızgaraya hizalanır."""
    import librosa

    y, sr = librosa.load(str(path), sr=ANALYSIS_SR, mono=True)
    tempo, beats = librosa.beat.beat_track(y=y, sr=sr, units="time")
    low_onsets = librosa.onset.onset_strength(y=y, sr=sr, fmax=200, n_mels=32)  # kick + bas
    beats = _fix_phase(np.atleast_1d(beats), low_onsets, sr)
    # Vuruş zamanlarına doğru uydurmak, librosa'nın genel tempo tahmininden daha isabetli: tahmin
    # 23 ms'lik çerçeve adımına yuvarlanır (120 bpm'lik kayıtta 117,45 verir; doğru eğimi 120,0).
    if beats.size >= 4:
        bpm = 60.0 / float(np.polyfit(np.arange(beats.size), beats, 1)[0])
    else:
        bpm = float(np.atleast_1d(tempo)[0]) if np.size(tempo) else 0.0
    if not 40.0 <= bpm <= 240.0:  # sessiz ya da ritimsiz kayıt
        bpm = 120.0
    return AnalysisInfo(
        duration=len(y) / sr,
        tempo_bpm=round(bpm, 2),
        beat_times=[float(t) for t in np.atleast_1d(beats)],
        sample_rate=sr,
    )


def _fix_phase(beats: np.ndarray, onset_env: np.ndarray, sr: int) -> np.ndarray:
    """Vuruş izleyici bazen ara sekizliklere (hi-hat) kilitlenir: vuruşlar yarım vuruş kaymış çıkar.
    Alçak bantta (kick, bas) başlangıçlar asıl vuruşlarda yoğunlaşır; yarım vuruş kaydırılmış
    konumlar bu bantta belirgin biçimde güçlüyse vuruşlar oraya taşınır."""
    if beats.size < 4:
        return beats
    import librosa

    half = float(np.median(np.diff(beats))) / 2

    def strength(times: np.ndarray) -> float:
        frames = librosa.time_to_frames(times, sr=sr)
        frames = frames[(frames >= 2) & (frames < len(onset_env) - 2)]
        if frames.size == 0:
            return 0.0
        return float(np.mean([onset_env[f - 2 : f + 3].max() for f in frames]))

    shifted = beats - half
    if shifted[0] < 0:
        shifted = shifted[1:]
    if strength(shifted) > 1.25 * strength(beats):
        return shifted
    return beats


def rms_dbfs(path: Path) -> float:
    """Parçanın ortalama seviyesi (dBFS). Sessiz parçalar (ör. enstrümantal eserde vokal) atlanır."""
    import soundfile as sf

    data, _ = sf.read(str(path), dtype="float32", always_2d=True)
    rms = float(np.sqrt(np.mean(np.square(data)))) if data.size else 0.0
    return 20.0 * np.log10(max(rms, 1e-9))
