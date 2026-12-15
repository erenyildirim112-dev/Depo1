/// <reference lib="webworker" />
import { analyze } from './transcribe';

// Ses çözümleme ayrı iş parçacığında: arayüz donmaz.
self.onmessage = (e: MessageEvent<{ samples: Float32Array; sr: number }>) => {
  try {
    const notes = analyze(e.data.samples, e.data.sr, (p) => self.postMessage({ kind: 'progress', p }));
    self.postMessage({ kind: 'done', notes });
  } catch (err) {
    self.postMessage({ kind: 'error', message: (err as Error).message });
  }
};
