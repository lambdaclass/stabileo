import type { ExchangeModel } from './exchange';
import type { ExchangeReport } from './report';

export type FormatId = 'staad' | 'saf' | 'ifc';

export interface InteropFormat {
  id: FormatId;
  /** The program or standard, as its makers write it. */
  label: string;
  extensions: string[];
  /** The programs that write and read it, by their makers' names. */
  programs?: string;
  read?: (file: { name: string; bytes: Uint8Array }) => Promise<{ model: ExchangeModel; report: ExchangeReport }>;
  write?: (model: ExchangeModel) => Promise<{ data: Uint8Array | string; mime: string; extension: string; report: ExchangeReport }>;
}

const decode = (bytes: Uint8Array) => new TextDecoder('utf-8').decode(bytes);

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
    id: 'ifc', label: 'IFC 4', extensions: ['.ifc'], programs: 'Structural Analysis View',
    read: async ({ name, bytes }) => (await import('./ifc/read')).readIfcAnalysis(decode(bytes), name),
    write: async (model) => {
      const { text, report } = (await import('./ifc/write')).writeIfcAnalysis(model);
      return { data: text, mime: 'application/x-step', extension: '.ifc', report };
    },
  },
];

export function formatFor(fileName: string): InteropFormat | null {
  const lower = fileName.toLowerCase();
  return FORMATS.find((f) => f.read && f.extensions.some((e) => lower.endsWith(e))) ?? null;
}
