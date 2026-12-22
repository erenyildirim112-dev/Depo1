import { useState } from 'react';
import { AEU_ACCIDENTALS, SOLFEGE } from '../model/pitch';
import { JUMP_TEXT } from '../render/mei';
import type { Artic, Barline, DurBase, Duration, Dynamic, Jump, Step } from '../model/types';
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

const ARTICS: { value: Artic; label: string; name: string }[] = [
  { value: 'stacc', label: '·', name: 'Staccato' },
  { value: 'ten', label: '–', name: 'Tenuto' },
  { value: 'acc', label: '>', name: 'Aksan' },
  { value: 'marc', label: '^', name: 'Marcato' },
  { value: 'ferm', label: '𝄐', name: 'Fermata (durak)' },
];

const DYNAMICS: { value: Dynamic; label: string }[] = [
  { value: 'pp', label: 'pp' },
  { value: 'p', label: 'p' },
  { value: 'mp', label: 'mp' },
  { value: 'mf', label: 'mf' },
  { value: 'f', label: 'f' },
  { value: 'ff', label: 'ff' },
  { value: 'sfz', label: 'sfz' },
  { value: 'fp', label: 'fp' },
  { value: 'cresc', label: 'cresc.' },
  { value: 'dim', label: 'dim.' },
];

const JUMPS: Jump[] = ['fine', 'dc', 'dc-fine', 'dc-coda', 'ds', 'ds-fine', 'ds-coda', 'to-coda'];

interface Props {
  dur: Duration;
  onCommand: (c: Command) => void;
  onUndo: () => void;
  canUndo: boolean;
  /** Triole kipi açık mı. */
  tuplet?: boolean;
  /** Türk müziği koma işaretleri satırı. */
  aeu?: boolean;
  /** Porte seçimi (piyano: ["Sağ el", "Sol el"]). */
  staves?: string[];
  staff?: number;
}

/** Telefon için ekran klavyesi. Dokunma hedefleri en az 44 px. */
export function Keypad({ dur, onCommand, onUndo, canUndo, tuplet, aeu, staves, staff = 0 }: Props) {
  const [panel, setPanel] = useState<'lines' | 'marks' | null>(null);
  const lines = panel === 'lines';
  const marks = panel === 'marks';
  const toggle = (x: 'lines' | 'marks') => setPanel((cur) => (cur === x ? null : x));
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
        {B(<span className="glyph">³</span>, 'Triole (T)', { type: 'tuplet' }, { pressed: !!tuplet, cls: tuplet ? 'on' : undefined })}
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
        {B('Çizgi', 'Çizgiler', () => toggle('lines'), { cls: lines ? 'small on' : 'small', pressed: lines })}
        {B('İşaret', 'İşaretler: artikülasyon, dinamik, volta, D.C./D.S.', () => toggle('marks'), { cls: marks ? 'small on' : 'small', pressed: marks })}
        {B('Ölçüle', 'Ölçüle: eseri usule göre yeniden böl', { type: 'rebar' }, { cls: 'small' })}
      </div>
      {staves && staves.length > 1 && (
        <div className="row staves" role="group" aria-label="Porte">
          {staves.map((name, i) => B(name, `${name} portesine yaz`, { type: 'staff', staff: i }, { cls: staff === i ? 'small on' : 'small', pressed: staff === i }))}
        </div>
      )}
      {aeu && (
        <div className="row koma" role="group" aria-label="Koma işaretleri (AEU)">
          {AEU_ACCIDENTALS.map((a) => B(a.short, a.name, { type: 'koma', aeu: a.aeu }, { cls: 'small' }))}
        </div>
      )}
      {lines && (
        <div className="row lines">
          {BARLINES.map((b) =>
            B(b.label, b.label, () => {
              onCommand({ type: 'barline', kind: b.kind });
              setPanel(null);
            }, { cls: 'small' }),
          )}
        </div>
      )}
      {marks && (
        <>
          <div className="row marks" role="group" aria-label="Artikülasyon">
            {ARTICS.map((a) => B(<span className="glyph">{a.label}</span>, a.name, { type: 'artic', value: a.value }))}
          </div>
          <div className="row marks dyn" role="group" aria-label="Dinamik">
            {DYNAMICS.map((d) => B(<i>{d.label}</i>, `Dinamik ${d.label}`, { type: 'dynamic', value: d.value }, { cls: 'small' }))}
          </div>
          <div className="row marks" role="group" aria-label="Ölçü işaretleri">
            {B('1.', '1. son (volta)', { type: 'mark', field: 'ending', value: 1 }, { cls: 'small' })}
            {B('2.', '2. son (volta)', { type: 'mark', field: 'ending', value: 2 }, { cls: 'small' })}
            {B('𝄋', 'Segno', { type: 'mark', field: 'sign', value: 'segno' })}
            {B('𝄌', 'Coda', { type: 'mark', field: 'sign', value: 'coda' })}
            <select
              aria-label="Yönlendirme (ölçü sonuna)"
              value=""
              onChange={(e) => {
                if (e.target.value) onCommand({ type: 'mark', field: 'jump', value: e.target.value as Jump });
              }}
            >
              <option value="">D.C. / D.S. / Fine…</option>
              {JUMPS.map((j) => (
                <option key={j} value={j}>
                  {JUMP_TEXT[j]}
                </option>
              ))}
            </select>
          </div>
        </>
      )}
    </div>
  );
}
