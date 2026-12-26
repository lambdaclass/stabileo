import { decodeDwg, type DwgDecodeRequest, type DwgDecodeResult } from './decode';

self.onmessage = async (e: MessageEvent<DwgDecodeRequest>) => {
  let result: DwgDecodeResult;
  try {
    result = await decodeDwg(e.data);
  } catch (err) {
    result = { ok: false, reason: /memory|OOM/i.test(String((err as Error)?.message ?? err)) ? 'outOfMemory' : 'damaged' };
  }
  (self as unknown as Worker).postMessage(result);
};
