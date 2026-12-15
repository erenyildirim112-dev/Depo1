import { describe, expect, it } from 'vitest';
import { toMidi } from '../../src/io/midi';
import { sampleProject } from '../../src/model/sample';

/** Basit MIDI okuyucu: izleri ve nota açma olaylarını sayar. */
function read(bytes: Uint8Array) {
  const dv = new DataView(bytes.buffer);
  const tag = (o: number) => String.fromCharCode(...bytes.slice(o, o + 4));
  expect(tag(0)).toBe('MThd');
  const ntracks = dv.getUint16(10);
  const ppq = dv.getUint16(12);
  let o = 14;
  const tracks: { noteOns: { t: number; n: number }[]; tempo?: number }[] = [];
  for (let k = 0; k < ntracks; k++) {
    expect(tag(o)).toBe('MTrk');
    const len = dv.getUint32(o + 4);
    let i = o + 8;
    const end = i + len;
    let t = 0;
    let status = 0;
    const tr: { noteOns: { t: number; n: number }[]; tempo?: number } = { noteOns: [] };
    while (i < end) {
      let d = 0;
      let b;
      do {
        b = bytes[i++];
        d = (d << 7) | (b & 0x7f);
      } while (b & 0x80);
      t += d;
      if (bytes[i] & 0x80) status = bytes[i++];
      if (status === 0xff) {
        const type = bytes[i++];
        const l = bytes[i++];
        if (type === 0x51) tr.tempo = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
        i += l;
      } else if ((status & 0xf0) === 0x90) {
        tr.noteOns.push({ t, n: bytes[i] });
        i += 2;
      } else if ((status & 0xf0) === 0xc0) i += 1;
      else i += 2;
    }
    expect(i).toBe(end);
    tracks.push(tr);
    o = end;
  }
  return { ntracks, ppq, tracks };
}

describe('MIDI', () => {
  it('geçerli dosya: tempo, 480 PPQ, notalar ve akorlar', () => {
    const p = sampleProject();
    const m = read(toMidi(p));
    expect(m.ppq).toBe(480);
    expect(m.ntracks).toBe(3);
    expect(m.tracks[0].tempo).toBe(Math.round(60_000_000 / 96));
    expect(m.tracks[1].noteOns).toHaveLength(28); // bağlı notalar tek nota
    expect(m.tracks[1].noteOns[0]).toEqual({ t: 0, n: 69 });
    expect(m.tracks[2].noteOns.length).toBe(6 * 4 + 2 * 5); // 6 üçlü akor (bas+3), 2 × E7 (bas+4)
  });
});
