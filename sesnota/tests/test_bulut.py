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


# --- GitHub Codespaces (ücretsiz yol) -------------------------------------------------------------

import json
import os
import re
import shutil
import stat
import subprocess
from urllib.parse import parse_qs, urldefrag

import pytest

CODESPACES = ROOT / "bulut" / "codespaces"
DEVCONTAINER = ROOT.parent / ".devcontainer" / "devcontainer.json"


def _jsonc(path: Path) -> dict:
    """devcontainer.json yorumlu JSON'dur: satır başındaki // yorumları atılıp okunur."""
    lines = [ln for ln in path.read_text(encoding="utf-8").splitlines() if not ln.lstrip().startswith("//")]
    return json.loads("\n".join(lines))


def test_devcontainer_betikleri_ve_port():
    cfg = _jsonc(DEVCONTAINER)
    assert cfg["forwardPorts"] == [7860]
    assert cfg["hostRequirements"]["memory"] == "8gb"
    # Yaşam döngüsü komutları depo kökünden çalışır; andıkları betikler var ve çalıştırılabilir
    for key in ("onCreateCommand", "postCreateCommand", "postStartCommand", "postAttachCommand"):
        script = cfg[key].split()[1]
        path = ROOT.parent / script
        assert path.is_file(), key
        assert path.stat().st_mode & stat.S_IXUSR, script
    assert cfg["customizations"]["codespaces"]["openFiles"] == ["sesnota/bulut/codespaces/BAGLANTI.md"]
    assert "bulut/codespaces/BAGLANTI.md" in (ROOT / ".gitignore").read_text(encoding="utf-8")


def test_acma_baglantisi_dockerfile_dalini_kullanir():
    dal = re.search(r"ARG SESNOTA_DAL=(\S+)", (ROOT / "Dockerfile").read_text(encoding="utf-8")).group(1)
    acma = f"https://codespaces.new/erenyildirim112-dev/Depo1/tree/{dal}?quickstart=1"
    assert acma in (CODESPACES / "ortak.sh").read_text(encoding="utf-8")
    assert acma in DEVCONTAINER.read_text(encoding="utf-8")


@pytest.mark.skipif(shutil.which("bash") is None, reason="bash yok")
def test_bilgi_sayfasi_nota_defteri_baglantisi(tmp_path):
    """Sayfadaki bağlantı, Nota Defteri'nin okuduğu biçimde: …/#sesnota=<adres>&kod=<kod>."""
    env = {
        **os.environ,
        "CODESPACE_NAME": "deneme-alani-x7k2",
        "GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN": "app.github.dev",
        "SESNOTA_DURUM_KLASORU": str(tmp_path / "durum"),
        "SESNOTA_BILGI_DOSYASI": str(tmp_path / "BAGLANTI.md"),
        "SESNOTA_ERISIM_KODU": "",
    }
    script = f'source "{CODESPACES / "ortak.sh"}"; k="$(erisim_kodu)"; bilgi_hazir "$k" acik; echo "$k"'
    out = subprocess.run(["bash", "-c", script], env=env, capture_output=True, text=True, check=True)
    kod = out.stdout.strip()
    assert re.fullmatch(r"[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}", kod)
    # Kod saklanır: ikinci açılışta aynı kalır
    again = subprocess.run(["bash", "-c", script], env=env, capture_output=True, text=True, check=True)
    assert again.stdout.strip() == kod

    page = (tmp_path / "BAGLANTI.md").read_text(encoding="utf-8")
    link = re.search(r"\[👉 Nota Defteri'ne bağla\]\(([^)]+)\)", page).group(1)
    base, frag = urldefrag(link)
    assert base == "https://erenyildirim112-dev.github.io/nota-defteri/"
    q = parse_qs(frag)
    assert q == {"sesnota": ["https://deneme-alani-x7k2-7860.app.github.dev"], "kod": [kod]}
    assert "herkese açık ✓" in page

    # Codespaces gizli değeri verilmişse o kullanılır
    env["SESNOTA_ERISIM_KODU"] = "benim kodum&"
    subprocess.run(["bash", "-c", script], env=env, capture_output=True, text=True, check=True)
    page = (tmp_path / "BAGLANTI.md").read_text(encoding="utf-8")
    assert "&kod=benim%20kodum%26)" in page
