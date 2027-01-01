/**
 * Share a PRO model as a link that carries its code.
 *
 * The compact link format (`#data=`) is Basic's: it carries nodes, members, materials, sections,
 * supports, loads, cases and combinations, and PRO models are more than that — shells, groups,
 * a mass source, foundations, settings. A PRO link now carries the model code instead, compressed,
 * so it carries exactly what the code does and nothing is dropped on the way.
 *
 * A link has a practical ceiling (`MAX_URL_SAFE`): past it, whatever it is pasted into starts to
 * break it. A model above the ceiling is not offered a link at all; its code is shared instead,
 * which has no length.
 */
import { readSetup, type ProjectSetup } from '../project-setup';
import { deflateSync, strToU8, strFromU8 } from 'fflate';
import { inflateBounded } from '../../utils/bounded-inflate';
import { fromB64Url, toB64Url } from '../../utils/b64url';
import { modelToCode, codeToModel, type CodeError } from './format';
import type { ModelSnapshot } from '../../store/history.svelte';

export const CODE_HASH = '#code=';


export function encodeCode(code: string): string {
  return toB64Url(deflateSync(strToU8(code), { level: 9 }));
}

export const PLAIN_PREFIX = 't.';
const MAX_PLAIN_LENGTH = 2_000_000;

export function plainCodeFragment(code: string): string {
  return `${CODE_HASH}${PLAIN_PREFIX}${encodeURIComponent(code)}`;
}

/** Percent-decoding that keeps what is not a valid escape as written: an assistant writing a link by hand leaves a stray % or space. */
function decodeLenient(text: string): string {
  return text.replace(/(?:%[0-9A-Fa-f]{2})+/g, (run) => {
    try { return decodeURIComponent(run); } catch { return run; }
  });
}

/** Whether a `#code=` fragment carries the code as plain text, the form an assistant writes. */
export function isPlainCodeFragment(hash: string): boolean {
  return hash.startsWith(`${CODE_HASH}${PLAIN_PREFIX}`);
}

export function decodeCode(payload: string): string | null {
  if (payload.startsWith(PLAIN_PREFIX)) {
    if (payload.length > MAX_PLAIN_LENGTH) return null;
    return decodeLenient(payload.slice(PLAIN_PREFIX.length));
  }
  // Bounded: a link is untrusted input, and an unbounded inflate is a decompression bomb.
  try { return strFromU8(inflateBounded(fromB64Url(payload))); } catch { return null; }
}

/** A comment to every reader of the code, older ones included; how the project is read to this one. */
const SETUP_LINE = '# project-setup ';

/** The link for a snapshot, and its length. */
export function codeShareUrl(snapshot: ModelSnapshot, base: string, setup?: ProjectSetup): { url: string; length: number } {
  const code = modelToCode(snapshot);
  const url = `${base}${CODE_HASH}${encodeCode(setup ? `${code}\n${SETUP_LINE}${JSON.stringify(setup)}\n` : code)}`;
  return { url, length: url.length };
}

function setupIn(code: string): ProjectSetup | null {
  const line = code.split(/\r?\n/).findLast((l) => l.startsWith(SETUP_LINE));
  try { return line ? readSetup(JSON.parse(line.slice(SETUP_LINE.length))) : null; } catch { return null; }
}

/** A `#code=` fragment read back into covered snapshot fields, or its errors. */
export function readCodeFragment(hash: string): { snapshot: Partial<ModelSnapshot> | null; errors: CodeError[]; setup?: ProjectSetup } {
  const code = decodeCode(hash.slice(CODE_HASH.length));
  if (code === null) return { snapshot: null, errors: [{ line: 0, message: 'the link is damaged' }] };
  const setup = setupIn(code);
  return { ...codeToModel(code), ...(setup ? { setup } : {}) };
}
