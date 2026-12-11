import { describe, expect, it } from 'vitest';
import type { OutputBundle } from 'rollup';
import { arrivedPaths, editorProgress, parseEditorFiles } from '../editor-progress';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { editorFiles, editorShell } from '../../../scripts/editor-shell';

describe('editorProgress', () => {
  const files = [['/assets/App-a.js', 600], ['/assets/dict-b.js', 300], ['/assets/App-c.css', 100]] as const;

  const share = (entries: { name: string; responseStatus?: number }[]) => editorProgress(files, arrivedPaths(entries));

  it('counts the bytes of the listed files the page has fetched, whatever its origin and query', () => {
    expect(share([])).toBe(0);
    expect(share([{ name: 'https://stabileo.com/assets/dict-b.js' }, { name: 'https://stabileo.com/assets/other.js' }])).toBeCloseTo(0.3, 12);
    expect(share([{ name: 'https://stabileo.com/assets/App-a.js?v=1' }, { name: 'https://stabileo.com/assets/App-a.js' }, { name: 'https://stabileo.com/assets/App-c.css' }])).toBeCloseTo(0.7, 12);
    expect(share(files.map(([path]) => ({ name: `https://stabileo.com${path}` })))).toBe(1);
  });

  it('does not count a file whose request failed', () => {
    expect(share([{ name: 'https://stabileo.com/assets/App-a.js', responseStatus: 404 }, { name: 'https://stabileo.com/assets/dict-b.js', responseStatus: 200 }])).toBeCloseTo(0.3, 12);
  });

  it('reads an empty list as done', () => {
    expect(editorProgress([], [])).toBe(1);
  });

  it('reads the inline list, and none from a malformed one', () => {
    expect(parseEditorFiles('[["/assets/App-a.js",600]]')).toEqual([['/assets/App-a.js', 600]]);
    for (const bad of [null, '', '{', '{"a":1}', '[["/a.js","600"]]']) expect(parseEditorFiles(bad), String(bad)).toBeNull();
  });
});

describe('editorShell', () => {
  it('does not name the homepage as the address of the editor, and lists the editor files in the head', () => {
    const landing = readFileSync(join(__dirname, '../../../index.html'), 'utf8');
    expect(landing).toContain('<link rel="canonical" href="https://stabileo.com/" />');
    const shell = editorShell(landing, '<link rel="modulepreload" crossorigin href="/assets/App.js">');
    expect(shell).not.toContain('rel="canonical"');
    expect(shell).toContain('<link rel="modulepreload" crossorigin href="/assets/App.js">\n  </head>');
    expect(shell.replace('    <link rel="modulepreload" crossorigin href="/assets/App.js">\n  ', '')).toBe(landing.replace('    <link rel="canonical" href="https://stabileo.com/" />\n', ''));
  });
});

describe('editorShell with a file name the replacement would read as a pattern', () => {
  it('writes the links as they are', () => {
    const links = '<link rel="modulepreload" crossorigin href="/assets/a$&b$$c.js">';
    expect(editorShell('<html>\n  <head>\n  </head>\n</html>', links)).toBe(`<html>\n  <head>\n      ${links}\n  </head>\n</html>`);
  });
});

describe('editorFiles', () => {
  const chunk = (fileName: string, o: { imports?: string[]; css?: string[]; modules?: string[]; entry?: string; dynamic?: boolean }) => ({
    type: 'chunk', fileName, code: '', imports: o.imports ?? [], moduleIds: o.modules ?? [], isEntry: !!o.entry, facadeModuleId: o.entry ?? null,
    isDynamicEntry: !!o.dynamic, viteMetadata: { importedCss: new Set(o.css ?? []), importedAssets: new Set() },
  });

  it('lists the application chunk and its static imports the entry does not already load, and their CSS the entry has not linked', () => {
    const bundle = Object.fromEntries([
      chunk('assets/index.js', { entry: '/w/index.html', imports: ['assets/shared.js'] }),
      chunk('assets/shared.js', { css: ['assets/shared.css'] }),
      chunk('assets/App.js', { dynamic: true, modules: ['/w/src/App.svelte'], imports: ['assets/shared.js', 'assets/dict.js'], css: ['assets/App.css', 'assets/shared.css'] }),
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
