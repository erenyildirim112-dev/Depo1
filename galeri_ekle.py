#!/usr/bin/env python3
"""Galeriye fotoğraf ve video ekler.

Kullanım:  python3 galeri_ekle.py <klasör>

Klasördeki dosyalar hizmet önekiyle adlandırılmış olmalı (gelin-alma-1.jpg, zaffe-2.mp4 ...).
Önekler build.py içindeki ONEK sözlüğündedir. Her dosya:
  - fotoğraf: img/galeri/<ad>.webp (en fazla 1600 px) ve img/galeri/k/<ad>.webp (küçük, 800 px)
  - video:    vid/galeri/<ad>.mp4 (sıkıştırılmış, hızlı başlar) ve vid/galeri/<ad>.jpg (kapak)
olarak kaydedilir ve galeri-liste.json'a eklenir. Sonra build.py çalıştırılır.
Gerekenler: Pillow (fotoğraf), ffmpeg (video).
"""
import json, re, subprocess, sys
from pathlib import Path

KOK = Path(__file__).resolve().parent
sys.path.insert(0, str(KOK))
import build  # noqa: E402  (main() yalnızca doğrudan çalıştırılınca çalışır)

FOTO = {'.jpg', '.jpeg', '.png', '.webp'}
VIDEO = {'.mp4', '.mov', '.m4v'}
LISTE = KOK / 'galeri-liste.json'


def hizmet_bul(ad):
    # en uzun eşleşen önek kazanır (ör. "dugun-bandosu-3" -> dugun-bandosu)
    for hid, onek in sorted(build.ONEK.items(), key=lambda x: -len(x[1])):
        if re.fullmatch(re.escape(onek) + r'-\d+', ad):
            return hid
    return None


def foto_ekle(kaynak, ad):
    from PIL import Image, ImageOps
    im = ImageOps.exif_transpose(Image.open(kaynak)).convert('RGB')
    im.thumbnail((1600, 1600), Image.LANCZOS)
    (KOK / 'img/galeri/k').mkdir(parents=True, exist_ok=True)
    im.save(KOK / f'img/galeri/{ad}.webp', quality=76, method=6)
    k = im.copy(); k.thumbnail((800, 800), Image.LANCZOS)
    k.save(KOK / f'img/galeri/k/{ad}.webp', quality=72, method=6)
    return {'tip': 'foto', 'src': f'img/galeri/{ad}.webp', 'w': im.width, 'h': im.height}


def video_ekle(kaynak, ad):
    (KOK / 'vid/galeri').mkdir(parents=True, exist_ok=True)
    mp4, jpg = KOK / f'vid/galeri/{ad}.mp4', KOK / f'vid/galeri/{ad}.jpg'
    subprocess.run(['ffmpeg', '-nostdin', '-y', '-loglevel', 'error', '-i', str(kaynak),
                    '-vf', "scale='if(gt(iw,ih),min(1280,iw),-2)':'if(gt(iw,ih),-2,min(1280,ih))'",
                    '-c:v', 'libx264', '-preset', 'slow', '-crf', '27', '-maxrate', '1300k', '-bufsize', '2600k',
                    '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k', '-ac', '2', '-movflags', '+faststart', str(mp4)], check=True)
    subprocess.run(['ffmpeg', '-nostdin', '-y', '-loglevel', 'error', '-ss', '1', '-i', str(mp4), '-frames:v', '1',
                    '-vf', "scale='if(gt(iw,ih),min(960,iw),-2)':'if(gt(iw,ih),-2,min(960,ih))'", '-q:v', '4', str(jpg)], check=True)
    olc = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height',
                          '-of', 'csv=p=0', str(mp4)], capture_output=True, text=True, check=True).stdout.strip().split(',')
    return {'tip': 'video', 'src': f'vid/galeri/{ad}.mp4', 'poster': f'vid/galeri/{ad}.jpg', 'w': int(olc[0]), 'h': int(olc[1])}


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    veri = json.loads(LISTE.read_text(encoding='utf-8'))
    adlar = {s['id']: s['n'] for s in build.SVC}
    eklenen, atlanan = 0, []
    for f in sorted(Path(sys.argv[1]).iterdir(), key=lambda p: [int(t) if t.isdigit() else t for t in re.split(r'(\d+)', p.name)]):
        uz, ad = f.suffix.lower(), f.stem.lower()
        hid = hizmet_bul(ad)
        if not hid or uz not in FOTO | VIDEO:
            atlanan.append(f.name); continue
        o = foto_ekle(f, ad) if uz in FOTO else video_ekle(f, ad)
        L = veri['hizmetler'].setdefault(hid, [])
        eski = next((x for x in L if x['src'] == o['src']), None)
        o['alt'] = eski['alt'] if eski else f"{adlar[hid]} {'videosu' if o['tip'] == 'video' else 'fotoğrafı'} {ad.rsplit('-', 1)[1]}"
        if eski: L[L.index(eski)] = o
        else: L.append(o)
        eklenen += 1
        print('+', f.name, '->', adlar[hid])
    LISTE.write_text(json.dumps(veri, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(f'{eklenen} dosya eklendi.' + (f' Atlanan (adı tanınmadı): {", ".join(atlanan)}' if atlanan else ''))
    print('Önekler:', ', '.join(f'{o}-1.jpg' for o in build.ONEK.values()))


if __name__ == '__main__':
    main()
