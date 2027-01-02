import type { Plugin } from 'vite';
import type { OutputAsset, OutputBundle, OutputChunk } from 'rollup';

/** The JavaScript files App.svelte needs before it can mount, past what the page's entry already loads, and their CSS. */
export function editorFiles(bundle: OutputBundle): { js: string[]; css: string[] } | null {
  const chunks = new Map<string, OutputChunk>();
  for (const item of Object.values(bundle)) if (item.type === 'chunk') chunks.set(item.fileName, item);
  const app = [...chunks.values()].find((c) => c.isDynamicEntry && c.moduleIds.some((id) => id.endsWith('/src/App.svelte')));
  const entry = [...chunks.values()].find((c) => c.isEntry && c.facadeModuleId?.endsWith('/index.html'));
  if (!app) return null;
  const walk = (file: string, into: Set<string>) => {
    if (into.has(file)) return;
    into.add(file);
    for (const dep of chunks.get(file)?.imports ?? []) walk(dep, into);
  };
  const loaded = new Set<string>();
  if (entry) walk(entry.fileName, loaded);
  const graph = new Set<string>();
  walk(app.fileName, graph);
  const sheets = (files: Iterable<string>) => new Set([...files].flatMap((file) => [...(chunks.get(file)?.viteMetadata?.importedCss ?? [])]));
  const loadedCss = sheets(loaded);
  const js = [...graph].filter((file) => !loaded.has(file));
  return { js, css: [...sheets(js)].filter((sheet) => !loadedCss.has(sheet)) };
}

const bytes = (item: OutputChunk | OutputAsset): number =>
  item.type === 'chunk' ? Buffer.byteLength(item.code) : typeof item.source === 'string' ? Buffer.byteLength(item.source) : item.source.byteLength;

/** The editor's page from the landing's: the same head without the link naming the homepage as this page's address, plus the editor's files. */
export function editorShell(landing: string, links: string): string {
  const head = landing.split('\n').filter((line) => !line.includes('rel="canonical"')).join('\n');
  return head.replace('</head>', () => `    ${links}\n  </head>`);
}

/**
 * `app.html`: the page shell for the editor's addresses, which starts downloading the application
 * with the entry instead of after it, and lists those files and their sizes for the loading card.
 * `editor-chunks.json` lists them for a page that opens the editor without that shell.
 */
export function editorShellPlugin(): Plugin {
  let base = '/';
  return {
    name: 'editor-shell',
    apply: 'build',
    enforce: 'post',
    configResolved(config) { base = config.base; },
    generateBundle(_options, bundle) {
      const shell = bundle['index.html'];
      const files = editorFiles(bundle);
      if (!files || !shell || shell.type !== 'asset' || typeof shell.source !== 'string') return;
      const listed = [...files.js, ...files.css].map((file) => [`${base}${file}`, bytes(bundle[file]!)] as const);
      const manifest = JSON.stringify(listed).replace(/</g, '\\u003c');
      // CSS without crossorigin: Vite inserts the stylesheet without it, and a preload in another mode is fetched twice.
      const links = [
        ...files.js.map((file) => `<link rel="modulepreload" crossorigin href="${base}${file}">`),
        ...files.css.map((file) => `<link rel="preload" as="style" href="${base}${file}">`),
        `<script type="application/json" id="editor-chunks">${manifest}</script>`,
      ].join('\n    ');
      this.emitFile({ type: 'asset', fileName: 'app.html', source: editorShell(shell.source, links) });
      this.emitFile({ type: 'asset', fileName: 'editor-chunks.json', source: manifest });
    },
  };
}
