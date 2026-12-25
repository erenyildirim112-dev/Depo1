"""Bulut dosyaları: Hugging Face Space'in Dockerfile'ı depodakiyle aynı olmalı (biri değişince öbürü de)."""

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SPACE = ROOT / "bulut" / "huggingface"


def test_space_dockerfile_depodakiyle_ayni():
    assert (SPACE / "Dockerfile").read_text(encoding="utf-8") == (ROOT / "Dockerfile").read_text(encoding="utf-8")


def test_space_readme_ust_bilgisi():
    text = (SPACE / "README.md").read_text(encoding="utf-8")
    head = text.split("---")[1]
    fields = dict(line.split(":", 1) for line in head.strip().splitlines())
    assert fields["sdk"].strip() == "docker"
    assert fields["app_port"].strip() == "7860"


def test_dockerfile_space_icin_kaynak_indirir():
    text = (ROOT / "Dockerfile").read_text(encoding="utf-8")
    assert "ARG SESNOTA_DAL=claude/nota-defteri-pwa-setup-95duvh" in text
    assert "USER user" in text and "7860" in text
    assert (ROOT / "overrides.txt").exists()
