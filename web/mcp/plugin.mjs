import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const PLUGIN_REPOSITORY = 'lambdaclass/stabileo-claude-plugin';

const README = (version) => `# Stabileo for Claude

Structural analysis of 3D frames and trusses for engineers, with Stabileo's open-source engine running on your computer. Describe a beam, a portal frame or a shed in plain words; Claude models it, solves it and shows reactions, moments, shears, axial forces, the deformed shape and the 3D model, with a statement of what was proved about each result.

\`\`\`
/plugin install stabileo --marketplace ${PLUGIN_REPOSITORY}
\`\`\`

It starts \`@stabileo/mcp@${version}\` from npm with \`npx\`, so it needs Node.js 20 or later. It works in Claude Code and Cowork. For the chat of Claude Desktop, use the extension: https://stabileo.com/mcp

- No account, no keys and no telemetry: the server opens no network connection.
- It reads and writes in one folder, \`Stabileo MCP\` in Documents.
- It does not check members or connections against a design code, and it does not replace an engineer's review: https://github.com/lambdaclass/stabileo/blob/main/web/mcp/docs/LIMITATIONS.md

Try: "Using Stabileo, model a 6 m simply supported IPE 300 beam with 12 kN/m and give me the largest moment and the deflection."

Source, documentation and issues: https://github.com/lambdaclass/stabileo/tree/main/web/mcp. Licence: AGPL-3.0.
`;

export function writePlugin(folder, { name, version, description, licence }) {
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(join(folder, '.claude-plugin'), { recursive: true });
  const json = (file, content) => writeFileSync(join(folder, file), `${JSON.stringify(content, null, 2)}\n`);
  json('.claude-plugin/plugin.json', {
    name: 'stabileo', displayName: 'Stabileo', version, description, author: { name: 'Stabileo', url: 'https://stabileo.com' },
    homepage: 'https://stabileo.com/mcp', repository: 'https://github.com/lambdaclass/stabileo', license: 'AGPL-3.0-only',
    keywords: ['structural-analysis', 'structural-engineering', 'civil-engineering', 'finite-element'],
  });
  json('.claude-plugin/marketplace.json', { name: 'stabileo', owner: { name: 'Stabileo', url: 'https://stabileo.com' }, description, plugins: [{ name: 'stabileo', source: './', description }] });
  json('.mcp.json', { mcpServers: { stabileo: { command: 'npx', args: ['-y', `${name}@${version}`] } } });
  writeFileSync(join(folder, 'README.md'), README(version));
  copyFileSync(licence, join(folder, 'LICENSE'));
}
