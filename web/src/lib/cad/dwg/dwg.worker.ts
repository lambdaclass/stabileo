import { decodeDwg, type DwgDecodeRequest, type DwgDecodeResult } from './decode';

self.onmessage = async (e: MessageEvent<DwgDecodeRequest>) => {
  let result: DwgDecodeResult;
  try {
    result = await decodeDwg(e.data);
  } catch {
    result = { ok: false, reason: 'damaged' };
  }
  (self as unknown as Worker).postMessage(result);
};
