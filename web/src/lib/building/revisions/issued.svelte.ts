import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';
import { sha256Hex } from '../../provenance/sha256';
import type { SheetFormat } from '../../sheets/formats';
import type { Box } from './drawing-diff';

export interface IssuedDrawing { key: string; title: string; x: number; y: number; body: string; /** What changed since its copy before, as the cloud was drawn. */ boxes?: Box[] }
export interface IssuedSheet { key: string; number: string; title: string; format: SheetFormat; width: number; height: number; frame: string; drawings: IssuedDrawing[] }
/** A revision as it went out. It is never written again: a mistake is withdrawn, with its reason. */
export interface SheetIssue {
  id: string; code: string; date: string; reason: string; by: string; role?: string; at: string;
  sheets: IssuedSheet[]; looks: string;
  /** Numbers whose drawings the building no longer has. */
  retired?: string[];
  withdrawn?: { at: string; by: string; reason: string };
}
/** `bodies`: what is drawn, compressed, by the hash of what it says, so an equal drawing is kept once however many revisions hold it. */
export interface IssuedSheets { version: 1; issues: SheetIssue[]; bodies: Record<string, string> }

const none = (): IssuedSheets => ({ version: 1, issues: [], bodies: {} });
function create() {
  let data = $state.raw<IssuedSheets>(none());
  return { get data() { return data; }, set data(next: IssuedSheets) { data = next; } };
}
let held: ReturnType<typeof create> | undefined;
const store = () => (held ??= create());

export const issuedSheets = (): IssuedSheets => store().data;
export const capturedIssues = (): { issuedSheets?: IssuedSheets } => (store().data.issues.length ? { issuedSheets: store().data } : {});

const sound = (v: unknown): v is IssuedSheets => {
  const d = v as IssuedSheets | undefined;
  return !!d && d.version === 1 && Array.isArray(d.issues) && !!d.bodies && typeof d.bodies === 'object'
    && d.issues.every((i) => typeof i?.code === 'string' && typeof i.date === 'string' && Array.isArray(i.sheets) && i.looks in d.bodies && i.sheets.every((s) => s.frame in d.bodies && Array.isArray(s.drawings) && s.drawings.every((x) => x.body in d.bodies)));
};
/** What a file or a tab brings. An undo never comes through here: what was issued stays issued. */
export function adoptIssued(from: object): void {
  const v = (from as { issuedSheets?: unknown }).issuedSheets;
  if (v === undefined && !held) return;
  store().data = sound(v) ? v : none();
}
export function putIssued(next: IssuedSheets): void { store().data = next; }

const round = (_: string, v: unknown) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 || 0 : v);
const B64 = (b: Uint8Array): string => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };

/** What a body is called and says: its text, to a thousandth, and the hash of it. */
export function sealed(value: unknown): { key: string; text: string } {
  const text = JSON.stringify(value, round);
  return { key: sha256Hex(text).slice(0, 40), text };
}
export const packed = (text: string): string => B64(deflateSync(strToU8(text), { level: 9 }));

const opened = new Map<string, unknown>();
/** A body read back; the last ones are kept open. Throws on one that no longer says what its name vouches for. */
export function bodyOf<T>(key: string, bodies: IssuedSheets['bodies'] = issuedSheets().bodies): T {
  if (opened.has(key)) return opened.get(key) as T;
  const text = strFromU8(inflateSync(Uint8Array.from(atob(bodies[key] ?? ''), (c) => c.charCodeAt(0))));
  if (sha256Hex(text).slice(0, 40) !== key) throw new Error('issued sheet altered');
  const value = JSON.parse(text) as T;
  if (opened.size > 200) opened.clear();
  opened.set(key, value);
  return value;
}
