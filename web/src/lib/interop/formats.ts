import type { ExchangeModel } from './exchange';
import type { ExchangeReport } from './report';

export type FormatId = 'staad' | 'saf';

export interface InteropFormat {
  id: FormatId;
  /** The program or standard, as its makers write it. */
  label: string;
  extensions: string[];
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
];

export function formatFor(fileName: string): InteropFormat | null {
  const lower = fileName.toLowerCase();
  return FORMATS.find((f) => f.read && f.extensions.some((e) => lower.endsWith(e))) ?? null;
}
