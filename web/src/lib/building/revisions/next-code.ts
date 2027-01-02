import { issuedSheets, type IssuedSheets } from './issued.svelte';

/** The next letter over the highest there is; a code of another kind asks for its next number. */
export function nextCode(d: IssuedSheets = issuedSheets()): string {
  const last = d.issues.at(-1)?.code.trim();
  if (!last) return 'A';
  if (/^[A-Z]+$/.test(last)) {
    const n = [...last].reduce((s, c) => s * 26 + c.charCodeAt(0) - 64, 0) + 1;
    let out = '';
    for (let k = n; k > 0; k = Math.floor((k - 1) / 26)) out = String.fromCharCode(65 + ((k - 1) % 26)) + out;
    return out;
  }
  const m = /^(.*?)(\d+)$/.exec(last);
  return m ? `${m[1]}${String(Number(m[2]) + 1).padStart(m[2]!.length, '0')}` : '';
}
