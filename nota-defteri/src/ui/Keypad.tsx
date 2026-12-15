import { useState } from 'react';
import { SOLFEGE } from '../model/pitch';
import type { Barline, DurBase, Duration, Step } from '../model/types';
import type { Command } from './editor';

const DURS: { base: DurBase; key: string; label: string; name: string }[] = [
  { base: 1, key: '3', label: '𝅝', name: 'Birlik' },
  { base: 2, key: '2', label: '𝅗𝅥', name: 'İkilik' },
  { base: 4, key: '1', label: '♩', name: 'Dörtlük' },
  { base: 8, key: '4', label: '♪', name: 'Sekizlik' },
  { base: 16, key: '5', label: '𝅘𝅥𝅯', name: 'On altılık' },
  { base: 32, key: '6', label: '𝅘𝅥𝅰', name: 'Otuz ikilik' },
];

const STEPS: Step[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];

const BARLINES: { kind: Barline; label: string }[] = [
  { kind: 'single', label: 'Ölçü çizgisi' },
  { kind: 'double', label: 'Çift çizgi' },
  { kind: 'repeat-start', label: 'Tekrar başı' },
  { kind: 'repeat-end', label: 'Tekrar sonu' },
  { kind: 'end', label: 'Bitiş çizgisi' },
];

interface Props {
  dur: Duration;
  onCommand: (c: Command) => void;
  onUndo: () => void;
  canUndo: boolean;
}

/** Telefon için ekran klavyesi. Dokunma hedefleri en az 44 px. */
export function Keypad({ dur, onCommand, onUndo, canUndo }: Props) {
  const [lines, setLines] = useState(false);
  const B = (label: React.ReactNode, aria: string, cmd: Command | (() => void), extra: { cls?: string; pressed?: boolean; disabled?: boolean } = {}) => (
    <button
      type="button"
      className={extra.cls}
      aria-label={aria}
      title={aria}
      aria-pressed={extra.pressed}
      disabled={extra.disabled}
      // Odağı porteden almasın; çift dokunma yakınlaştırmasın.
      onPointerDown={(e) => e.preventDefault()}
      onClick={() => (typeof cmd === 'function' ? cmd() : onCommand(cmd))}
    >
      {label}
    </button>
  );

  return (
    <div className="keypad" role="toolbar" aria-label="Nota klavyesi">
      <div className="row durs">
        {DURS.map((d) =>
          B(
            <span className="glyph">{d.label}</span>,
            `${d.name} (${d.key})`,
            { type: 'duration', base: d.base },
            { pressed: dur.base === d.base, cls: dur.base === d.base ? 'on' : undefined },
          ),
        )}
        {B(<span className="glyph">·</span>, 'Noktalı (.)', { type: 'dot' }, { pressed: dur.dots > 0, cls: dur.dots > 0 ? 'on' : undefined })}
        {B(<span className="glyph">𝄽</span>, 'Es (0)', { type: 'rest' })}
      </div>
      <div className="row notes">
        {STEPS.map((s) =>
          B(
            <>
              {SOLFEGE[s]}
              <small>{s.toLowerCase()}</small>
            </>,
            `${SOLFEGE[s]} yaz (${s})`,
            { type: 'letter', step: s },
          ),
        )}
        {B('⏎ Yaz', 'İmlecin perdesine yaz (Enter)', { type: 'write' }, { cls: 'primary wide' })}
      </div>
      <div className="row">
        {B('♯', 'Diyez (+)', { type: 'accidental', alter: 1 })}
        {B('♭', 'Bemol (−)', { type: 'accidental', alter: -1 })}
        {B('♮', 'Natürel (=)', { type: 'accidental', alter: 0 })}
        {B('8va▲', 'Oktav yukarı (⇧▲)', { type: 'up', octave: true }, { cls: 'small' })}
        {B('8va▼', 'Oktav aşağı (⇧▼)', { type: 'down', octave: true }, { cls: 'small' })}
        {B('⁀', 'Bağ', { type: 'tie' })}
        {B('⌫', 'Sil (⌫)', { type: 'delete' })}
        {B('↶', 'Geri al (⌘Z)', onUndo, { disabled: !canUndo })}
      </div>
      <div className="row">
        {B('◀', 'İmleç sola (◀)', { type: 'left' })}
        {B('▲', 'Perde yukarı (▲)', { type: 'up' })}
        {B('▼', 'Perde aşağı (▼)', { type: 'down' })}
        {B('▶', 'İmleç sağa (▶)', { type: 'right' })}
        {B('＋Ölçü', 'Ölçü ekle', { type: 'addMeasure' }, { cls: 'small' })}
        {B('Çizgi', 'Çizgiler', () => setLines((x) => !x), { cls: lines ? 'small on' : 'small', pressed: lines })}
        {B('Ölçüle', 'Ölçüle: eseri usule göre yeniden böl', { type: 'rebar' }, { cls: 'small' })}
      </div>
      {lines && (
        <div className="row lines">
          {BARLINES.map((b) =>
            B(b.label, b.label, () => {
              onCommand({ type: 'barline', kind: b.kind });
              setLines(false);
            }, { cls: 'small' }),
          )}
        </div>
      )}
    </div>
  );
}
