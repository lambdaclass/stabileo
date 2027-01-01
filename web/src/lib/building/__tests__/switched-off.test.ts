import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { transformSync } from 'esbuild';
import { describe, expect, it } from 'vitest';
import { prunePublicBuildBranches } from '../../../../scripts/prune-public-build-branches.mjs';
import features from '../../../../config/features.json';

const shared = execFileSync('git', ['grep', '-l', '__PUBLIC_FEATURES__.buildingModes', '--', 'src/*.svelte'], { encoding: 'utf8' }).split('\n').filter((f) => f && !f.includes('/building/Building') && !f.startsWith('src/components/building/'));

describe('a shared component with the building modes off', () => {
  it.each(shared)('%s keeps nothing of them', (file) => {
    const off = { ...features.production, buildingModes: false };
    const { code } = prunePublicBuildBranches(readFileSync(file, 'utf8'), off);
    const script = [...code.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
    const built = transformSync(script, { loader: 'ts', minifySyntax: true, define: Object.fromEntries(Object.entries(off).map(([k, v]) => [`__PUBLIC_FEATURES__.${k}`, String(v)])) }).code;
    expect(built).not.toMatch(/\$effect\(\(\) => \{\s*\}\)/);
    const added = [...script.matchAll(/import \{ (\w+) \} from '[^']*(?:scene-cover\.svelte|storey-owner)'/g)].map((m) => m[1]);
    for (const name of added) expect(built.replace(/import .*/g, '')).not.toContain(name);
    expect(code.slice(code.lastIndexOf('</script>'))).not.toContain('buildingModes');
  });
});
