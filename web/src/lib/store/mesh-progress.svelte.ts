/**
 * The plates being meshed right now, for the progress card at the viewer's foot: what for (the
 * analysis or the plates' own dialog), planned, then put in, of how many. Null when none.
 */
export type MeshProgressFor = 'analysis' | 'plates';
export const meshProgress = $state<{ now: { phase: 'planning' | 'meshing'; done: number; total: number; for: MeshProgressFor } | null }>({ now: null });

const running = $derived(!!meshProgress.now);
export const meshRunning = (): boolean => running;

/** `count` as last read outside a plate-mesh run; null while a run holds it and it was never read. */
export function heldWhileMeshing(count: () => number): () => number | null {
  let last: number | null = null;
  return () => (__PUBLIC_FEATURES__.proPlatesUnified && meshRunning() ? last : (last = count()));
}

/** `read` as last read outside a plate-mesh run; read afresh during a run that started before it ever was. */
export function keptWhileMeshing<T>(read: () => T): () => T {
  let last: { value: T } | null = null;
  return () => {
    if (!(__PUBLIC_FEATURES__.proPlatesUnified && meshRunning())) return (last = { value: read() }).value;
    return last ? last.value : read();
  };
}

export function setMeshProgress(phase: 'planning' | 'meshing', done: number, total: number, why: MeshProgressFor = 'analysis'): void {
  meshProgress.now = { phase, done, total, for: why };
}

let atMeshEnd: Array<() => void> = [];

export function whenMeshEnds(run: () => void): void {
  if (meshProgress.now) atMeshEnd.push(run);
  else run();
}

export function endMeshProgress(): void {
  meshProgress.now = null;
  const waiting = atMeshEnd;
  atMeshEnd = [];
  const failures: unknown[] = [];
  for (const run of waiting) {
    try { run(); } catch (error) { failures.push(error); }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'mesh-end waiters failed');
}

/**
 * Resolves after the page has drawn a frame: a bare `setTimeout(0)` can run before any paint. A
 * hidden tab draws none, so it also resolves after 50 ms.
 */
export function nextFrame(): Promise<void> {
  if (typeof requestAnimationFrame !== 'function') return new Promise((r) => setTimeout(r, 0));
  return new Promise((r) => {
    let done = false;
    const go = () => { if (!done) { done = true; r(); } };
    requestAnimationFrame(() => setTimeout(go, 0));
    setTimeout(go, 50);
  });
}
