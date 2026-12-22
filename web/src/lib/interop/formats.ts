import type { ReadOutcome } from './apply';
import type { ExchangeModel } from './exchange';
import type { ExchangeReport } from './report';

export type FormatId = 'staad' | 'sap2000' | 'etabs' | 'saf' | 'ifc' | 'revit' | 'tekla' | 'rhino';

export interface InteropFormat {
  id: FormatId;
  /** The program or standard, as its makers write it. */
  label: string;
  extensions: string[];
  /** The programs that write and read it, by their makers' names. */
  programs?: string;
  read?: (file: { name: string; bytes: Uint8Array }) => Promise<ReadOutcome>;
  write?: (model: ExchangeModel) => Promise<{ data: Uint8Array | string; mime: string; extension: string; report: ExchangeReport }>;
}

const decode = (bytes: Uint8Array) => new TextDecoder('utf-8').decode(bytes);

/** UTF-8 when the bytes are, else Windows-1252, as SAP2000 and ETABS write on a Windows set to a Western locale. */
export function decodeText(bytes: Uint8Array): string {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
}

export const FORMATS: InteropFormat[] = [
  {
    id: 'staad', label: 'STAAD.Pro', extensions: ['.std'],
    read: async ({ name, bytes }) => (await import('./staad/read')).readStaad(decode(bytes), name),
    write: async (model) => {
      const { text, report } = (await import('./staad/write')).writeStaad(model);
      return { data: text, mime: 'text/plain', extension: '.std', report };
    },
  },
  {
    id: 'sap2000', label: 'SAP2000', extensions: ['.s2k', '.$2k'], programs: 'SAP2000 · CSiBridge',
    read: async ({ name, bytes }) => (await import('./csi/read')).readSap2000(decodeText(bytes), name),
    write: async (model) => {
      const { text, report } = (await import('./csi/write')).writeS2k(model);
      return { data: text, mime: 'text/plain', extension: '.s2k', report };
    },
  },
  {
    id: 'etabs', label: 'ETABS', extensions: ['.e2k', '.$et'],
    read: async ({ name, bytes }) => (await import('./etabs/read')).readEtabs(decodeText(bytes), name),
    write: async (model) => {
      const { text, report } = (await import('./etabs/write')).writeE2k(model);
      return { data: text, mime: 'text/plain', extension: '.e2k', report };
    },
  },
  {
    id: 'saf', label: 'SAF', extensions: ['.xlsx'], programs: 'RFEM · SCIA Engineer · FEM-Design · RISA-3D · Archicad · IDEA StatiCa Checkbot',
    read: async ({ name, bytes }) => {
      const XLSX = await import('xlsx');
      (await import('../excel-import/apply')).checkWorkbookArchive(bytes);
      const wb = XLSX.read(bytes, { type: 'array' });
      const sheets = Object.fromEntries(wb.SheetNames.map((n) => [n, XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[n]!, { header: 1, defval: '', blankrows: false })]));
      return (await import('./saf/read')).readSaf(sheets, name);
    },
    write: async (model) => {
      const XLSX = await import('xlsx');
      const { sheets, report } = (await import('./saf/write')).writeSaf(model);
      const wb = XLSX.utils.book_new();
      for (const [name, rows] of Object.entries(sheets)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
      const data = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
      return { data, mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', extension: '.xlsx', report };
    },
  },
  {
    id: 'rhino', label: 'Rhino', extensions: ['.3dm'], programs: 'Rhino · Grasshopper',
    read: async ({ name, bytes }) => (await import('./rhino/read')).readRhino(bytes, name),
  },
  {
    id: 'ifc', label: 'IFC 4', extensions: ['.ifc'], programs: 'Structural Analysis View',
    read: async ({ name, bytes }) => (await import('./ifc/read')).readIfcAnalysis(decode(bytes), name),
    write: async (model) => {
      const { text, report } = (await import('./ifc/write')).writeIfcAnalysis(model);
      return { data: text, mime: 'application/x-step', extension: '.ifc', report };
    },
  },
];

/** A snapshot file one of the Stabileo add-ins wrote, refused when it is another program's. */
async function snapshotFile(bytes: Uint8Array, check: (d: unknown) => boolean, program: string): Promise<unknown> {
  let data: unknown;
  try { data = JSON.parse(decode(bytes)); } catch { throw new Error(`not a ${program} file from the Stabileo add-in`); }
  if (!check(data)) throw new Error(`not a ${program} file from the Stabileo add-in`);
  return data;
}

FORMATS.push(
  {
    id: 'revit', label: 'Revit', extensions: ['.json'], programs: 'Autodesk Revit 2024–2027 · Stabileo add-in',
    read: async ({ bytes }) => {
      const m = await import('./revit/read');
      return m.readRevit(await snapshotFile(bytes, m.isRevitSnapshot, 'Revit') as never);
    },
  },
  {
    id: 'tekla', label: 'Tekla Structures', extensions: ['.json'], programs: 'Tekla Structures 2024–2026 · Stabileo extension',
    read: async ({ bytes }) => {
      const m = await import('./tekla/read');
      return m.readTekla(await snapshotFile(bytes, m.isTeklaSnapshot, 'Tekla Structures') as never);
    },
  },
);

export function formatFor(fileName: string): InteropFormat | null {
  const lower = fileName.toLowerCase();
  return FORMATS.find((f) => f.read && f.extensions.some((e) => lower.endsWith(e))) ?? null;
}
