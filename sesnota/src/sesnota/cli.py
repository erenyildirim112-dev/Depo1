"""Komut satırı.

    sesnota donustur sarki.mp3 -o cikti/
    sesnota donustur solo.wav --ayirma yok --akor yok
    sesnota sunucu --port 8000
"""

from __future__ import annotations

import argparse
import logging
import os
import shutil
import sys

from . import registry
from .config import PipelineConfig
from .errors import SesNotaError
from .pipeline import Pipeline
from .progress import ProgressEvent


def _off(value: str) -> str | None:
    return None if value == "yok" else value


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="sesnota", description="Ses kaydından düzenlenebilir notaya (MusicXML, MIDI, PDF).")
    sub = p.add_subparsers(dest="komut", required=True)

    d = sub.add_parser("donustur", help="Bir ses dosyasını notaya dönüştür")
    d.add_argument("girdi", help="MP3 / WAV / FLAC / OGG / M4A")
    d.add_argument("-o", "--cikti", default="cikti", help="Çıktı klasörü (varsayılan: cikti)")
    d.add_argument("--ayirma", default="demucs", choices=registry.names("separator"))
    d.add_argument("--model", default="htdemucs", help="Demucs modeli: htdemucs, htdemucs_ft, htdemucs_6s")
    d.add_argument("--model-klasoru", help="İndirilmiş Demucs modelleri (çevrimdışı)")
    d.add_argument("--cihaz", help="cpu, cuda, mps (varsayılan: varsa cuda)")
    d.add_argument("--tanima", default="basic-pitch", choices=registry.names("transcriber"))
    d.add_argument("--muscriptor-ticari-degil", action="store_true", help="MuScriptor'ın CC BY-NC ağırlıklarını kabul et")
    d.add_argument("--davul", default="drumscript", choices=[*registry.names("drums"), "yok"])
    d.add_argument("--akor", default="sablon", choices=[*registry.names("chords"), "yok"])
    d.add_argument("--olcu", default="4/4", help="Ölçü (varsayılan 4/4)")
    d.add_argument("--triole", action="store_true", help="Nicemlemede sekizlik triole de kullan (shuffle, swing)")
    d.add_argument("--baslik", help="Eser adı (varsayılan: dosya adı)")
    d.add_argument("--pdf-yok", action="store_true", help="MuseScore ile PDF üretme")
    d.add_argument("--musescore", help="MuseScore çalıştırılabilir dosyasının yolu")
    d.add_argument("-v", "--ayrintili", action="store_true")

    s = sub.add_parser("sunucu", help="Web arayüzünü başlat")
    s.add_argument("--host", default=os.environ.get("HOST", "127.0.0.1"), help="İnternete açmak için 0.0.0.0")
    s.add_argument("--port", type=int, default=int(os.environ.get("PORT", 8000)))
    s.add_argument("--is-klasoru", default="sesnota-isler", help="Yüklenen dosyalar ve çıktılar")
    return p


def config_from_args(a: argparse.Namespace) -> PipelineConfig:
    sep_opts: dict = {}
    if a.ayirma == "demucs":
        sep_opts = {"model": a.model, "device": a.cihaz, "model_repo": a.model_klasoru}
    tr_opts: dict = {}
    if a.tanima == "muscriptor":
        tr_opts = {"device": a.cihaz, "allow_noncommercial": a.muscriptor_ticari_degil}
    return PipelineConfig(
        separator=a.ayirma,
        separator_options=sep_opts,
        transcriber=a.tanima,
        transcriber_options=tr_opts,
        drums=_off(a.davul),
        chords=_off(a.akor),
        pdf=not a.pdf_yok,
        title=a.baslik,
        time_signature=a.olcu,
        triplets=a.triole,
        musescore_path=a.musescore,
    )


class ProgressBar:
    """Tek satırlık ilerleme çubuğu; aşama değişince alt satıra geçer."""

    def __init__(self) -> None:
        self.width = min(30, max(10, shutil.get_terminal_size((80, 20)).columns - 60))
        self.stage: str | None = None

    def __call__(self, ev: ProgressEvent) -> None:
        if self.stage is not None and ev.stage != self.stage:
            sys.stderr.write("\n")
        self.stage = ev.stage
        filled = int(round(ev.overall * self.width))
        mark = {"done": "✓", "skipped": "–", "failed": "✗"}.get(ev.state, " ")
        line = f"\r[{'#' * filled}{'.' * (self.width - filled)}] {ev.overall:4.0%} {mark} {ev.label}: {ev.message}"
        sys.stderr.write(line[: shutil.get_terminal_size((100, 20)).columns - 1].ljust(40))
        sys.stderr.flush()


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    if args.komut == "sunucu":
        import uvicorn

        from .web.app import create_app

        uvicorn.run(create_app(work_root=args.is_klasoru), host=args.host, port=args.port)
        return 0

    logging.basicConfig(level=logging.INFO if args.ayrintili else logging.WARNING, format="%(levelname)s %(name)s: %(message)s")
    try:
        result = Pipeline(config_from_args(args)).run(args.girdi, args.cikti, on_progress=ProgressBar())
    except SesNotaError as exc:
        sys.stderr.write(f"\n\nHata ({exc.stage or 'genel'}): {exc.message}\n")
        if exc.hint:
            sys.stderr.write(f"Öneri: {exc.hint}\n")
        return 1
    except KeyboardInterrupt:
        sys.stderr.write("\nDurduruldu.\n")
        return 130
    sys.stderr.write("\n\n")
    for w in result.warnings:
        print(f"Uyarı: {w}")
    print(f"♩ = {result.analysis.tempo_bpm:.0f} · {len(result.tracks)} parti · {len(result.chords)} akor bölümü")
    for key in ("musicxml", "midi", "pdf", "ozet"):
        if key in result.files:
            print(f"{key:9s} {result.files[key]}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
