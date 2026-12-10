import { describe, expect, it } from 'vitest';
import type { OutputBundle } from 'rollup';
import { editorProgress } from '../editor-progress';
import { editorFiles } from '../../../scripts/editor-shell';

describe('editorProgress', () => {
  const files = [['/assets/App-a.js', 600], ['/assets/dict-b.js', 300], ['/assets/App-c.css', 100]] as const;

  it('counts the bytes of the listed files the page has fetched, whatever its origin and query', () => {
    expect(editorProgress(files, [])).toBe(0);
    expect(editorProgress(files, [{ name: 'https://stabileo.com/assets/dict-b.js' }, { name: 'https://stabileo.com/assets/other.js' }])).toBeCloseTo(0.3, 12);
    expect(editorProgress(files, [{ name: 'https://stabileo.com/assets/App-a.js?v=1' }, { name: 'https://stabileo.com/assets/App-a.js' }, { name: 'https://stabileo.com/assets/App-c.css' }])).toBeCloseTo(0.7, 12);
    expect(editorProgress(files, files.map(([path]) => ({ name: `https://stabileo.com${path}` })))).toBe(1);
  });

  it('reads an empty list as done', () => {
    expect(editorProgress([], [])).toBe(1);
  });
});

describe('editorFiles', () => {
  const chunk = (fileName: string, o: { imports?: string[]; css?: string[]; modules?: string[]; entry?: string; dynamic?: boolean }) => ({
    type: 'chunk', fileName, code: '', imports: o.imports ?? [], moduleIds: o.modules ?? [], isEntry: !!o.entry, facadeModuleId: o.entry ?? null,
    isDynamicEntry: !!o.dynamic, viteMetadata: { importedCss: new Set(o.css ?? []), importedAssets: new Set() },
  });

  it('lists the application chunk and its static imports the entry does not already load, and their CSS', () => {
    const bundle = Object.fromEntries([
      chunk('assets/index.js', { entry: '/w/index.html', imports: ['assets/shared.js'] }),
      chunk('assets/shared.js', {}),
      chunk('assets/App.js', { dynamic: true, modules: ['/w/src/App.svelte'], imports: ['assets/shared.js', 'assets/dict.js'], css: ['assets/App.css'] }),
      chunk('assets/dict.js', { imports: ['assets/strings.js'] }),
      chunk('assets/strings.js', { css: ['assets/strings.css'] }),
      chunk('assets/lazy.js', { dynamic: true, modules: ['/w/src/Lazy.svelte'] }),
    ].map((c) => [c.fileName, c])) as unknown as OutputBundle;
    expect(editorFiles(bundle)).toEqual({ js: ['assets/App.js', 'assets/dict.js', 'assets/strings.js'], css: ['assets/App.css', 'assets/strings.css'] });
  });

  it('finds nothing in a bundle without the application', () => {
    expect(editorFiles({} as OutputBundle)).toBeNull();
  });
});
