/// <reference lib="webworker" />
import createVerovioModule from 'verovio/wasm';
import { VerovioToolkit } from 'verovio/esm';
import { EngraveLog, engrave, engraveLines, engravePages } from './engraver';

const log = new EngraveLog();
let toolkit: Promise<VerovioToolkit> | null = null;
const getToolkit = () =>
  (toolkit ??= (createVerovioModule as unknown as (o: object) => Promise<object>)({ printErr: log.push, print: () => {} }).then(
    (mod) => new VerovioToolkit(mod as never),
  ));

self.onmessage = async (ev: MessageEvent<{ id: number; kind: 'lines' | 'single' | 'pages'; req: never }>) => {
  const { id, kind, req } = ev.data;
  let tk: VerovioToolkit;
  try {
    tk = await getToolkit();
  } catch (err) {
    toolkit = null;
    (self as unknown as Worker).postMessage({ id, ok: false, init: true, error: String(err) });
    return;
  }
  try {
    const res = kind === 'lines' ? engraveLines(tk, req) : kind === 'pages' ? engravePages(tk, req) : engrave(tk, req);
    (self as unknown as Worker).postMessage({ id, ok: true, res });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, ok: false, error: String(err) });
  }
};
