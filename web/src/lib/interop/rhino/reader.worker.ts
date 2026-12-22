import rhino3dm from 'rhino3dm/rhino3dm.module.js';
import wasm from 'rhino3dm/rhino3dm.wasm?url';
import { decode3dm } from './decode';

// One file per worker. Terminating it releases the complete openNURBS heap.
self.onmessage = async ({ data }: MessageEvent<Uint8Array>) => {
  try {
    const r = await rhino3dm({ locateFile: () => wasm });
    self.postMessage(decode3dm(r, data));
  } catch {
    self.postMessage(null);
  }
};
