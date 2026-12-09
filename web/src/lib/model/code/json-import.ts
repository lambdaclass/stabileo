/**
 * JSON from a `.ded`, read into model code.
 *
 * People paste what they have: a whole project file, its `snapshot`, or a few of its blocks
 * (`loadCases`, `combinations`, `loads`…) that someone wrote for them. All three become model
 * code, so the editor shows exactly what would change and the user applies it when they mean to.
 * A whole model replaces the open one; a few blocks replace only those families of the open model.
 *
 * Pure: no store.
 */
import type { ModelSnapshot } from '../../store/history.svelte';
import { COVERED_FIELDS } from './coverage';

export type JsonImport =
  | { ok: true; snapshot: ModelSnapshot; whole: boolean; fields: string[] }
  | { ok: false; reason: 'invalid'; detail: string; line: number }
  | { ok: false; reason: 'empty' };

const ENTRY_FIELDS = new Set(['materials', 'sections', 'nodes', 'elements', 'plates', 'quads', 'supports', 'connectors', 'groups', 'footings']);

/** Whether a text is JSON rather than model code: model code never starts with a brace. */
export function looksLikeJson(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 0xfeff || c === 32 || c === 9 || c === 10 || c === 13) continue;
    return c === 123;
  }
  return false;
}

/** Where a text stops being JSON: the offset of its first syntax error, found by reading it, not the parser's message. */
function syntaxErrorAt(text: string): number {
  let i = 0;
  const ws = () => { while (i < text.length && ' \t\n\r'.includes(text[i]!)) i++; };
  const fail = (): never => { throw i; };
  const lit = (word: string) => { if (text.startsWith(word, i)) i += word.length; else fail(); };
  const str = () => {
    i++;
    while (i < text.length && text[i] !== '"') { if (text[i] === '\\') i++; else if (text.charCodeAt(i) < 32) fail(); i++; }
    if (i >= text.length) fail();
    i++;
  };
  const num = () => { const m = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][-+]?\d+)?/.exec(text.slice(i, i + 64)); if (!m) fail(); i += m![0].length; };
  const value = (): void => {
    ws();
    const c = text[i];
    if (c === '{') {
      i++; ws();
      if (text[i] === '}') { i++; return; }
      for (;;) { ws(); if (text[i] !== '"') fail(); str(); ws(); if (text[i] !== ':') fail(); i++; value(); ws(); if (text[i] === ',') { i++; continue; } if (text[i] === '}') { i++; return; } fail(); }
    }
    if (c === '[') {
      i++; ws();
      if (text[i] === ']') { i++; return; }
      for (;;) { value(); ws(); if (text[i] === ',') { i++; continue; } if (text[i] === ']') { i++; return; } fail(); }
    }
    if (c === '"') return str();
    if (c === 't') return lit('true');
    if (c === 'f') return lit('false');
    if (c === 'n') return lit('null');
    num();
  };
  try { value(); ws(); return i < text.length ? i : text.length; } catch (at) { return at as number; }
}

function errorLine(text: string): number {
  return text.slice(0, syntaxErrorAt(text)).split('\n').length;
}

/** `[id, entity]` pairs, accepting the plain `{ id, … }` objects a hand-written block often has. */
function entries(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  return value.map((e) => (Array.isArray(e) ? e : e && typeof e === 'object' && 'id' in e ? [(e as { id: number }).id, e] : e));
}

export function importJson(text: string, base: ModelSnapshot): JsonImport {
  const clean = text.replace(/^﻿/, '');
  let parsed: unknown;
  try { parsed = JSON.parse(clean); } catch (e) {
    const detail = (e as Error).message;
    return { ok: false, reason: 'invalid', detail, line: errorLine(clean) };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ok: false, reason: 'empty' };
  const root = parsed as Record<string, unknown>;
  const body = (root.snapshot && typeof root.snapshot === 'object' ? root.snapshot : root) as Record<string, unknown>;
  const fields = COVERED_FIELDS.filter((f) => body[f] !== undefined);
  if (!fields.length) return { ok: false, reason: 'empty' };
  const whole = body.nodes !== undefined && body.elements !== undefined;
  const picked: Record<string, unknown> = {};
  for (const f of fields) picked[f] = ENTRY_FIELDS.has(f) ? entries(body[f]) : body[f];
  if (whole && root.name !== undefined && picked.name === undefined) picked.name = root.name;
  const snapshot = (whole ? picked : { ...JSON.parse(JSON.stringify(base)), ...picked }) as unknown as ModelSnapshot;
  return { ok: true, snapshot, whole, fields };
}
