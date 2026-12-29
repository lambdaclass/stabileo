/**
 * The messages between the app and Stabileo Connect, the Windows program that talks to STAAD.Pro,
 * Revit and Tekla on the user's computer (`connect/PROTOCOL.md`, the reference both sides follow).
 * JSON over a WebSocket on 127.0.0.1, one of `CONNECT_PORTS`, subprotocol `CONNECT_SUBPROTOCOL`.
 */

export const CONNECT_PROTOCOL = 1;
export const CONNECT_SUBPROTOCOL = 'stabileo-connect.v1';
export const CONNECT_PORTS = [47821, 47822, 47823] as const;
export const CONNECT_PATH = '/stabileo';

export type Program = 'staad' | 'revit' | 'tekla' | 'demo' | 'idea' | 'sap2000' | 'etabs';

/** What a session can be asked to write. */
export type WriteKind = 'std' | 'sections' | 'forces' | 'profiles' | 'connections';

export interface Session {
  id: string;
  program: Program;
  programVersion: string;
  document: { title: string; path: string };
  /** `results`: a read can ask for the program's analysis results (SAP2000, ETABS). */
  can: { read: boolean; write: WriteKind[]; results?: boolean };
}

export type SnapshotFormat = 'staad.std' | 'revit' | 'tekla' | 'idea' | 'csi' | 'csi.results';

export interface Snapshot {
  format: SnapshotFormat;
  /** `.std` text for STAAD; the add-in's JSON object for Revit and Tekla; SAP2000's tables for SAP2000 and ETABS. */
  data: unknown;
}

export interface WriteReportItem { level: 'applied' | 'skipped' | 'failed'; code: string; at?: string; params?: Record<string, string | number> }

export type Request =
  | { type: 'hello'; client: 'stabileo-web'; version: string; token?: string }
  | { type: 'pair'; code: string }
  | { type: 'sessions' }
  | { type: 'read'; session: string; what?: 'model' | 'results' }
  | { type: 'write'; session: string; changes: Snapshot };

export interface Responses {
  hello: { connect: { version: string; os: string }; paired: boolean };
  pair: { token: string };
  sessions: { sessions: Session[] };
  read: { snapshot: Snapshot };
  write: { applied: number; report: WriteReportItem[] };
}

export type ErrorCode = 'unpaired' | 'badCode' | 'tooManyTries' | 'noSession' | 'busy' | 'program' | 'timeout' | 'protocol' | 'noResults';

export type Envelope =
  | ({ v: number; id: string } & Request)
  | { v: number; re: string; ok: true; [k: string]: unknown }
  | { v: number; re: string; ok: false; error: { code: ErrorCode; message: string } }
  | { v: number; type: 'event.sessions'; sessions: Session[] };
