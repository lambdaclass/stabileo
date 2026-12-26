export type CadFormat = 'dxf' | 'dwg';

export function cadFormatOfName(name: string): CadFormat | null {
  const lower = name.toLowerCase();
  if (lower.endsWith('.dxf')) return 'dxf';
  if (lower.endsWith('.dwg')) return 'dwg';
  return null;
}

/** DWG releases by the version string their first six bytes carry. */
export const DWG_RELEASES: Record<string, string> = {
  AC1012: 'R13', AC1014: 'R14', AC1015: '2000', AC1018: '2004', AC1021: '2007', AC1024: '2010', AC1027: '2013', AC1032: '2018',
};

export type Sniffed =
  | { kind: 'dwg'; version: string; release: string }
  | { kind: 'dwgTooOld'; version: string }
  | { kind: 'dwgUnknown'; version: string }
  | { kind: 'dxf' }
  | { kind: 'binaryDxf' }
  | { kind: 'empty' }
  | { kind: 'unknown' };

const BINARY_DXF = 'AutoCAD Binary DXF\r\n\x1a\0';

/** What the bytes of a file are, by their own signature and not by the name they came with. */
export function sniffCadBytes(bytes: Uint8Array): Sniffed {
  if (bytes.length === 0) return { kind: 'empty' };
  const head = String.fromCharCode(...bytes.subarray(0, Math.min(bytes.length, 22)));
  if (head === BINARY_DXF) return { kind: 'binaryDxf' };
  const tag = head.slice(0, 6);
  if (/^AC\d{4}$/.test(tag)) {
    if (DWG_RELEASES[tag]) return { kind: 'dwg', version: tag, release: DWG_RELEASES[tag]! };
    return Number(tag.slice(2)) < 1012 ? { kind: 'dwgTooOld', version: tag } : { kind: 'dwgUnknown', version: tag };
  }
  if (/^AC[12]\.\d/.test(head.slice(0, 5))) return { kind: 'dwgTooOld', version: head.slice(0, 6) };
  const start = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.length, 4096))).replace(/^﻿/, '');
  if (/^\s*0\s*[\r\n]+\s*(SECTION|EOF)\b/.test(start) || /^\s*999\s*[\r\n]/.test(start)) return { kind: 'dxf' };
  return { kind: 'unknown' };
}

/** The WHATWG encoding label for a DXF `$DWGCODEPAGE`, or null for one the browser cannot decode. */
export function encodingOfCodepage(codepage: string): string | null {
  const cp = codepage.trim().toUpperCase();
  const ansi = /^ANSI_(\d+)$/.exec(cp);
  if (ansi) {
    const n = Number(ansi[1]);
    if (n >= 1250 && n <= 1258) return `windows-${n}`;
    return ({ 874: 'windows-874', 932: 'shift_jis', 936: 'gbk', 949: 'euc-kr', 950: 'big5' } as Record<number, string>)[n] ?? null;
  }
  if (cp === 'DOS866') return 'ibm866';
  if (cp === 'BIG5') return 'big5';
  if (cp === 'GB2312') return 'gbk';
  if (cp === 'KSC5601') return 'euc-kr';
  if (cp === 'UTF8' || cp === 'UTF-8') return 'utf-8';
  if (/^ISO8859-(\d+)$/.test(cp)) return `iso-8859-${cp.slice(8)}`;
  return null;
}

/**
 * A DXF's bytes as text: UTF-8 when they are valid UTF-8, as every DXF from 2007 on is, and otherwise
 * in the code page the header declares, the way a DXF up to 2004 stores accented text; decoded as
 * UTF-8 regardless, such a file's «BAÑO» reads «BA�O».
 */
export function dxfText(bytes: Uint8Array): { text: string; encoding: string } {
  const body = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? bytes.subarray(3) : bytes;
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(body), encoding: 'utf-8' };
  } catch {
    const head = new TextDecoder('latin1').decode(body.subarray(0, Math.min(body.length, 1 << 16)));
    const declared = /\$DWGCODEPAGE\s*[\r\n]+\s*3\s*[\r\n]+\s*(\S+)/.exec(head)?.[1];
    const label = (declared && encodingOfCodepage(declared)) || 'windows-1252';
    try {
      return { text: new TextDecoder(label).decode(body), encoding: label };
    } catch {
      return { text: new TextDecoder('windows-1252').decode(body), encoding: 'windows-1252' };
    }
  }
}
