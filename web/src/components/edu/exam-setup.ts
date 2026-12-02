export type ExamSetup<T> = { built: T } | { failed: 'engine' | 'exercise' };

export async function prepareExam<T>(start: () => Promise<unknown>, build: () => T): Promise<ExamSetup<T>> {
  try { await start(); } catch { return { failed: 'engine' }; }
  try { return { built: build() }; } catch { return { failed: 'exercise' }; }
}
