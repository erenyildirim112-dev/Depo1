"""Kullanıcıya gösterilen hatalar.

Her hata Türkçe bir ``message``, varsa bir çözüm önerisi (``hint``) ve oluştuğu
aşamanın kimliğini (``stage``) taşır. Web arayüzü ve komut satırı bu alanları
olduğu gibi gösterir; yığın izi yalnız kayıt dosyasına gider.
"""

from __future__ import annotations


class SesNotaError(Exception):
    """Uygulamanın bütün hatalarının tabanı."""

    def __init__(self, message: str, *, hint: str | None = None, stage: str | None = None):
        super().__init__(message)
        self.message = message
        self.hint = hint
        self.stage = stage

    def to_dict(self) -> dict:
        return {"type": type(self).__name__, "message": self.message, "hint": self.hint, "stage": self.stage}


class InputError(SesNotaError):
    """Girdi dosyası yok, biçimi desteklenmiyor, okunamıyor ya da çok uzun."""


class MissingDependencyError(SesNotaError):
    """Seçilen araç kurulu değil."""

    def __init__(self, package: str, extra: str | None = None, *, stage: str | None = None):
        hint = f"Kurmak için: pip install 'sesnota[{extra}]'" if extra else f"Kurmak için: pip install {package}"
        super().__init__(f"'{package}' paketi kurulu değil.", hint=hint, stage=stage)
        self.package = package


class ModelLoadError(SesNotaError):
    """Model ağırlıkları indirilemedi ya da yüklenemedi."""


class LicenseError(SesNotaError):
    """Seçilen aracın lisansı bu kullanım için açıkça onaylanmadı (ör. ticari olmayan ağırlıklar)."""


class StageError(SesNotaError):
    """Bir aşama beklenmedik bir nedenle başarısız oldu."""


class MuseScoreError(SesNotaError):
    """MuseScore bulunamadı ya da PDF üretemedi."""
