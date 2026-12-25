# sesnota sunucusu (yalnız CPU): Demucs + Basic Pitch + MuseScore.
#
# Aynı dosya iki biçimde çalışır:
#   1. Bu klasörde:  docker build -t sesnota .
#                    docker run -p 7860:7860 -e SESNOTA_ERISIM_KODU=gizli-kod sesnota
#   2. Hugging Face Space'te (Space'te yalnız bu Dockerfile ve README.md bulunur): kaynak kod derleme
#      sırasında GitHub'dan indirilir (SESNOTA_DEPO / SESNOTA_DAL). Güncellemek için Space'i yeniden derleyin.
#
# Ortam değişkenleri (erişim kodu, sınırlar) için bkz. src/sesnota/web/app.py ve BULUT.md.
FROM python:3.11-slim-bookworm

# ffmpeg: MP3/M4A çözme · libsndfile1: WAV/FLAC · musescore3: PDF (ekransız çalışır)
ARG APT_PACKAGES="ffmpeg libsndfile1 musescore3"
RUN if [ -n "$APT_PACKAGES" ]; then \
      apt-get update && apt-get install -y --no-install-recommends $APT_PACKAGES && rm -rf /var/lib/apt/lists/*; \
    fi

# Barındırıcıların çoğu (Hugging Face dahil) kapsayıcıyı 1000 numaralı kullanıcıyla çalıştırır.
RUN useradd -m -u 1000 user
USER user
ENV HOME=/home/user \
    VIRTUAL_ENV=/home/user/venv \
    PATH=/home/user/venv/bin:/home/user/.local/bin:$PATH \
    PYTHONUNBUFFERED=1 \
    QT_QPA_PLATFORM=offscreen \
    NUMBA_CACHE_DIR=/tmp/numba \
    TORCH_HOME=/home/user/.cache/torch \
    HF_HOME=/home/user/.cache/huggingface
WORKDIR /home/user/app

# torch'un yalnız CPU sürümü: CUDA'lı sürümden ~2 GB küçük.
ARG TORCH_INDEX=https://download.pytorch.org/whl/cpu
RUN pip install --no-cache-dir --user uv \
 && uv venv "$VIRTUAL_ENV" \
 && uv pip install --no-cache --index-url "$TORCH_INDEX" torch

ARG SESNOTA_DEPO=https://github.com/erenyildirim112-dev/Depo1
ARG SESNOTA_DAL=claude/nota-defteri-pwa-setup-95duvh
COPY --chown=user . /tmp/baglam
RUN if [ -f /tmp/baglam/pyproject.toml ]; then \
      cp -r /tmp/baglam/. . ; \
    else \
      python -c "import io, tarfile, urllib.request as u; \
t = tarfile.open(fileobj=io.BytesIO(u.urlopen('$SESNOTA_DEPO/archive/refs/heads/$SESNOTA_DAL.tar.gz').read())); \
root = t.getnames()[0].split('/')[0] + '/sesnota/'; \
[t.extract(m, '/tmp/depo', filter='data') for m in t.getmembers() if m.name.startswith(root)]" \
      && cp -r /tmp/depo/*/sesnota/. . && rm -rf /tmp/depo; \
    fi \
 && rm -rf /tmp/baglam \
 && uv pip install --no-cache --override overrides.txt .

# Demucs modeli kalıba gömülür: ilk şarkı indirme beklemez.
ARG PRELOAD_MODEL=htdemucs
RUN if [ -n "$PRELOAD_MODEL" ]; then python -c "from demucs.pretrained import get_model; get_model('$PRELOAD_MODEL')"; fi

EXPOSE 7860
CMD ["sh", "-c", "exec sesnota sunucu --host 0.0.0.0 --port ${PORT:-7860} --is-klasoru /tmp/sesnota-isler"]
