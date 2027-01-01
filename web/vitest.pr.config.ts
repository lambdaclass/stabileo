import { execFileSync } from 'node:child_process';
import { defineConfig, mergeConfig } from 'vitest/config';
import type { TestSpecification } from 'vitest/node';
import config from './vite.config';
import { prioritizeUnitTests } from './scripts/pr-unit-order';
import { DurationSequencer } from './scripts/unit-shards';

// Shards are dealt before sorting. Keep that selection and Vitest's history-based
// order within each priority group, including when the diff is unavailable.
class PullRequestSequencer extends DurationSequencer {
  override async sort(files: TestSpecification[]) {
    const sorted = await super.sort(files);
    const base = process.env.STABILEO_UNIT_BASE;
    const head = process.env.STABILEO_UNIT_HEAD;
    const sha = /^[0-9a-f]{40}$/;
    if (!base || !head || !sha.test(base) || !sha.test(head)) {
      console.warn('Missing or invalid PR revisions. Using the default Vitest order.');
      return sorted;
    }
    const root = this.ctx.config.root;
    let changed: string;
    try {
      changed = execFileSync('git', [
        'diff', '--name-only', '--no-renames', '--relative', '-z', base, head, '--', '.',
      ], { cwd: root, encoding: 'utf8', timeout: 5000 });
    } catch {
      console.warn('PR diff unavailable. Using the default Vitest order.');
      return sorted;
    }
    return prioritizeUnitTests(sorted, root, changed.split('\0').filter(Boolean));
  }
}

export default mergeConfig(config, defineConfig({
  test: { sequence: { sequencer: PullRequestSequencer } },
}));
