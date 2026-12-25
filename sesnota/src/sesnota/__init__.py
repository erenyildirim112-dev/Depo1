"""sesnota: ses kaydından düzenlenebilir notaya.

Akış: girdi → analiz (tempo, vuruş) → parçalara ayırma → nota tanıma → davul → akor
→ MIDI + MusicXML → PDF (MuseScore). Her aşama ayrı bir alt pakettir ve
``sesnota.registry`` üzerinden değiştirilebilir.
"""

from .config import PipelineConfig
from .errors import SesNotaError
from .pipeline import Pipeline

__all__ = ["Pipeline", "PipelineConfig", "SesNotaError"]
__version__ = "0.1.0"
