/** Standart MIDI dosyası (biçim 1): 1. iz tempo/usul, 2. iz ezgi, 3. iz akorlar. 480 PPQ (modelin tick'iyle aynı). */
import type { Project } from '../model/types';
import { buildTimeline, type Sound } from '../play/timeline';

const PROGRAM: Record<string, number> = { piyano: 0, klavye: 4, yayli: 48, flut: 73, klarnet: 71, saksafon: 65 };

function vlq(n: number): number[] {
  const out = [n & 0x7f];
  while ((n >>= 7)) out.unshift((n & 0x7f) | 0x80);
  return out;
}

const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u16 = (n: number) => [(n >>> 8) & 255, n & 255];
const str = (s: string) => Array.from(new TextEncoder().encode(s));

interface Ev {
  t: number;
  bytes: number[];
  order: number;
}

function track(events: Ev[]): number[] {
  events.sort((a, b) => a.t - b.t || a.order - b.order);
  const data: number[] = [];
  let last = 0;
  for (const e of events) {
    data.push(...vlq(e.t - last), ...e.bytes);
    last = e.t;
  }
  data.push(0, 0xff, 0x2f, 0);
  return [...str('MTrk'), ...u32(data.length), ...data];
}

function notesTrack(sounds: Sound[], ch: number, program: number, name: string, velScale: number): number[] {
  const ev: Ev[] = [
    { t: 0, bytes: [0xff, 0x03, ...vlq(str(name).length), ...str(name)], order: 0 },
    { t: 0, bytes: [0xc0 | ch, program], order: 1 },
  ];
  for (const s of sounds)
    for (const m0 of s.midi) {
      const m = Math.round(m0); // koma perdeleri MIDI'de en yakın yarım sese yuvarlanır
      const v = Math.max(1, Math.min(127, Math.round(s.velocity * velScale * 127)));
      ev.push({ t: s.at, bytes: [0x90 | ch, m, v], order: 3 });
      ev.push({ t: s.at + Math.max(1, s.len - 4), bytes: [0x80 | ch, m, 0], order: 2 });
    }
  return track(ev);
}

export function toMidi(p: Project): Uint8Array {
  const tl = buildTimeline(p);
  const usPerQuarter = Math.round(60_000_000 / p.tempo);
  const denomPow = Math.log2(p.meter.unit);
  const conductor = track([
    { t: 0, bytes: [0xff, 0x03, ...vlq(str(p.title).length), ...str(p.title)], order: 0 },
    { t: 0, bytes: [0xff, 0x51, 3, (usPerQuarter >> 16) & 255, (usPerQuarter >> 8) & 255, usPerQuarter & 255], order: 1 },
    { t: 0, bytes: [0xff, 0x58, 4, p.meter.count, denomPow, 24, 8], order: 2 },
    { t: 0, bytes: [0xff, 0x59, 2, p.key.fifths & 255, p.key.mode === 'minor' ? 1 : 0], order: 3 },
    { t: tl.total, bytes: [0xff, 0x01, 0], order: 9 },
  ]);
  const tracks = [conductor, notesTrack(tl.notes, 0, PROGRAM[p.instrument] ?? 0, 'Ezgi', 1)];
  if (tl.chords.length) tracks.push(notesTrack(tl.chords, 1, 0, 'Akorlar', 0.9));
  const header = [...str('MThd'), ...u32(6), ...u16(1), ...u16(tracks.length), ...u16(480)];
  return new Uint8Array([...header, ...tracks.flat()]);
}
