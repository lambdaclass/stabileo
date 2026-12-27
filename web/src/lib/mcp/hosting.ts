/** Where the server runs: on the engineer's machine, or behind the remote gateway (mcp/remote.mjs), which gives each session a folder and an address its files are downloaded from. */
const filesUrl = () => (typeof process !== 'undefined' && process.env?.STABILEO_MCP_FILES_URL?.trim().replace(/\/+$/, '')) || null;

export const isRemote = () => filesUrl() !== null;

export function downloadOf(file: string): string | null {
  const base = filesUrl();
  return base ? `${base}/${file.split(/[\\/]/).map(encodeURIComponent).join('/')}` : null;
}

/** How long a session is kept after its last use, as the gateway says it. */
export const keptFor = () => process.env.STABILEO_MCP_KEPT_FOR?.trim() || 'some hours';
