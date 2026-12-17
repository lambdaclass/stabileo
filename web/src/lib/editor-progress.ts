/** The application's files the editor waits for, each with its size in bytes (`scripts/editor-shell.ts`). */
export type EditorFiles = ReadonlyArray<readonly [path: string, bytes: number]>;

type Fetched = { name: string; responseStatus?: number };

/** The paths of `entries` that arrived: a failed request leaves an entry too. */
export function arrivedPaths(entries: readonly Fetched[]): string[] {
  return entries.filter((e) => !(e.responseStatus !== undefined && e.responseStatus >= 400)).map((e) => new URL(e.name, 'http://x').pathname);
}

/** The share of `files`, by size, among the `arrived` paths: 0 to 1. */
export function editorProgress(files: EditorFiles, arrived: Iterable<string>): number {
  const total = files.reduce((sum, [, bytes]) => sum + bytes, 0);
  if (total <= 0) return 1;
  const sizes = new Map(files);
  let done = 0;
  for (const path of new Set(arrived)) done += sizes.get(path) ?? 0;
  return Math.min(1, done / total);
}

/** The inline list, or null when it is missing or malformed. */
export function parseEditorFiles(text: string | null | undefined): EditorFiles | null {
  if (!text) return null;
  try {
    const list: unknown = JSON.parse(text);
    return Array.isArray(list) && list.every((row) => Array.isArray(row) && typeof row[0] === 'string' && typeof row[1] === 'number') ? list as EditorFiles : null;
  } catch { return null; }
}
