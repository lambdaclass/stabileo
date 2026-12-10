/** The application's files the editor waits for, each with its size in bytes (`scripts/editor-shell.ts`). */
export type EditorFiles = ReadonlyArray<readonly [path: string, bytes: number]>;

/** The share of `files`, by size, that `entries` show downloaded: 0 to 1. */
export function editorProgress(files: EditorFiles, entries: readonly { name: string }[]): number {
  const total = files.reduce((sum, [, bytes]) => sum + bytes, 0);
  if (total <= 0) return 1;
  const sizes = new Map(files);
  const fetched = new Set<string>();
  for (const entry of entries) {
    const path = new URL(entry.name, 'http://x').pathname;
    if (sizes.has(path)) fetched.add(path);
  }
  let done = 0;
  for (const path of fetched) done += sizes.get(path)!;
  return Math.min(1, done / total);
}
