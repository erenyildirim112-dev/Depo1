#!/usr/bin/env bash
# Uygulamayı derleyip sitenin /nota/ klasörüne kopyalar (GitHub Pages yayını).
set -euo pipefail
cd "$(dirname "$0")/.."
npm run build
rm -rf ../nota
cp -r dist ../nota
echo "Hazır: ../nota  → commit + push sonrası https://<site>/nota/"
