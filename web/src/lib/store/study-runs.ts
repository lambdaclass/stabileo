/** The analyses whose settings and results live in a panel, run from outside it: the panel says how while it is on screen. */
export interface StudyOutcome { ok: boolean; error?: string; data?: Record<string, unknown> }
export type StudySettings = Readonly<Record<string, unknown>>;
export type StudyRunner = (settings: StudySettings) => StudyOutcome | Promise<StudyOutcome>;

const runners = new Map<string, StudyRunner>();
const waiting = new Map<string, Set<(r: StudyRunner) => void>>();

/** Called as the panel mounts; what it returns, as it goes. */
export function offerStudy(id: string, runner: StudyRunner): () => void {
  runners.set(id, runner);
  waiting.get(id)?.forEach((take) => take(runner));
  waiting.delete(id);
  return () => { if (runners.get(id) === runner) runners.delete(id); };
}

function runnerFor(id: string, waitMs: number): Promise<StudyRunner | null> {
  const here = runners.get(id);
  if (here) return Promise.resolve(here);
  return new Promise((resolve) => {
    const queue = waiting.get(id) ?? new Set();
    waiting.set(id, queue);
    const take = (r: StudyRunner) => { clearTimeout(timer); resolve(r); };
    const timer = setTimeout(() => { queue.delete(take); if (!queue.size && waiting.get(id) === queue) waiting.delete(id); resolve(null); }, waitMs);
    queue.add(take);
  });
}

/** Runs it once its panel is there; null when the panel never came. */
export async function runStudy(id: string, settings: StudySettings = {}, waitMs = 8000): Promise<StudyOutcome | null> {
  const run = await runnerFor(id, waitMs);
  return run ? run(settings) : null;
}
