type Shell = typeof import('../../components/pro/shell');

let parts = $state.raw<Shell | null>(null);
let failed = $state(false);
let request: Promise<Shell> | null = null;

/** The PRO panel, the design desk, the reinforcement workspace and the bridge workbench: null until `loadProShell` has brought them. */
export const proShell = {
  get parts(): Shell | null { return parts; },
  get failed(): boolean { return failed; },
};

export function loadProShell(): Promise<Shell> {
  if (!request) {
    failed = false;
    request = import('../../components/pro/shell').then(
      (shell) => { parts = shell; return shell; },
      (error) => { request = null; failed = true; throw error; },
    );
  }
  return request;
}
