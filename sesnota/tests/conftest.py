from __future__ import annotations

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parent))

from sentez import make_song  # noqa: E402

from sesnota.models import Stem  # noqa: E402


@pytest.fixture(scope="session")
def song(tmp_path_factory) -> dict[str, Path]:
    """Yapay şarkının parçaları ve karışımı (oturum boyunca bir kez üretilir)."""
    return make_song(tmp_path_factory.mktemp("sarki"))


class FileSeparator:
    """Demucs yerine hazır parça dosyalarını döndüren test ikizi ("kusursuz ayırma")."""

    def __init__(self, files: dict[str, Path]):
        self.files = files

    def separate(self, audio_path, out_dir, progress):
        progress.update(1.0, "hazır parçalar")
        return [Stem(name, path, is_drums=(name == "drums")) for name, path in self.files.items() if name != "mix"]


@pytest.fixture
def file_separator(song):
    return FileSeparator(song)


def has(module: str) -> bool:
    try:
        __import__(module)
        return True
    except ImportError:
        return False
