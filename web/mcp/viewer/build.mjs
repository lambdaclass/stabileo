// Bundles the viewer into one self-contained HTML file: what the MCP server serves as ui://stabileo/viewer.html.
import { build } from 'vite';
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const out = here('../dist/.viewer-build');
await build({
  configFile: false, logLevel: 'warn', publicDir: false,
  build: { lib: { entry: here('./main.ts'), formats: ['iife'], name: 'StabileoViewer', fileName: () => 'viewer.js' }, outDir: out, emptyOutDir: true, minify: true, target: 'es2020' },
});
const js = readFileSync(`${out}/viewer.js`, 'utf8').replace(/<\/script/gi, '<\\/script');
const html = readFileSync(here('./template.html'), 'utf8').replace('<script>/*VIEWER*/</script>', () => `<script>${js}</script>`);
mkdirSync(here('../dist'), { recursive: true });
writeFileSync(here('../dist/viewer.html'), html);
rmSync(out, { recursive: true, force: true });
console.log(`viewer.html: ${(html.length / 1024).toFixed(0)} KB`);
