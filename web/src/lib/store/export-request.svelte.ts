export type ExportKind = 'report' | 'data' | 'drawings' | 'ifc';
let request = $state<ExportKind | null>(null);

export const exportRequest = {
  get request(): ExportKind | null { return request; },
  ask(kind: ExportKind): void { request = kind; },
  take(): ExportKind | null { const r = request; request = null; return r; },
};
