/// <reference lib="webworker" />
import createVerovioModule from 'verovio/wasm';
import { VerovioToolkit } from 'verovio/esm';
import { engrave, type EngraveRequest } from './engraver';

let toolkit: Promise<VerovioToolkit> | null = null;
const getToolkit = () =>
  (toolkit ??= createVerovioModule().then((mod) => {
    const tk = new VerovioToolkit(mod);
    return tk;
  }));

self.onmessage = async (ev: MessageEvent<{ id: number; req: EngraveRequest }>) => {
  const { id, req } = ev.data;
  let tk: VerovioToolkit;
  try {
    tk = await getToolkit();
  } catch (err) {
    toolkit = null;
    (self as unknown as Worker).postMessage({ id, ok: false, init: true, error: String(err) });
    return;
  }
  try {
    const res = engrave(tk, req);
    (self as unknown as Worker).postMessage({ id, ok: true, ...res });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, ok: false, error: String(err) });
  }
};
