import { execFileSync } from 'node:child_process';

/** Tracked and untracked files of a checkout, without the ignored ones. */
export function repoFiles(root) {
  const listed = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--'], { cwd: root, maxBuffer: 256 * 1024 * 1024 });
  return [...new Set(listed.toString().split('\0').filter(Boolean))];
}
