/** The resources and prompts the Node server offers beside its tools. Node only. */
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { knowledgePrompts, knowledgeResources } from './knowledge';
import { UI_MIME, type ServerParts } from './server-core';
import { VIEWER_URI } from './tool';
import { setViewerSource } from './viewer-source';

const NO_VIEWER = '<!DOCTYPE html><html><body style="font:14px system-ui;padding:16px">The Stabileo viewer was not built: run <code>npm run mcp:build</code>.</body></html>';

/** `base`: the folder the server runs from, where the build puts viewer.html. */
export function serverParts(base: URL): ServerParts {
  const candidates = [new URL('viewer.html', base), new URL('dist/viewer.html', base)].map((u) => fileURLToPath(u));
  let html: string | null = null;
  const viewer = () => {
    if (html) return html;
    const found = candidates.find((p) => existsSync(p));
    html = found ? readFileSync(found, 'utf8') : NO_VIEWER;
    return html;
  };
  setViewerSource(viewer);
  return {
    resources: () => [
      {
        uri: VIEWER_URI, name: 'stabileo-viewer', title: 'Stabileo 3D viewer', description: 'The model, its deformed shape, internal forces and modes, drawn in the chat',
        mimeType: UI_MIME, read: viewer, hidden: true, meta: { ui: { prefersBorder: true, csp: {} } },
      },
      ...knowledgeResources(),
    ],
    prompts: knowledgePrompts,
  };
}
