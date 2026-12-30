export const MCP_VERSION = '0.4.0-beta.8';
export const MCP_PACKAGE = '@stabileo/mcp';
export const MCP_EXTENSION_URL = `https://github.com/lambdaclass/stabileo/releases/download/mcp-v${MCP_VERSION}/stabileo-mcp-${MCP_VERSION}.mcpb`;

export const MCP_ONE_CLICK = { desktop: 'Claude Desktop', cursor: 'Cursor' } as const;

const server = { command: 'npx', args: ['-y', MCP_PACKAGE] };
const run = `npx -y ${MCP_PACKAGE}`;

export const MCP_RUN = run;
export const MCP_DOCTOR = `${run} --doctor`;
export const MCP_CURSOR_FILE = JSON.stringify({ mcpServers: { stabileo: server } }, null, 2);
export const MCP_CURSOR_LINK = `cursor://anysphere.cursor-deeplink/mcp/install?name=stabileo&config=${encodeURIComponent(btoa(JSON.stringify(server)))}`;

/** One command per assistant that installs from a terminal. Each was run as written: options go before the name in Claude Code. */
export const MCP_COMMANDS: readonly { name: string; command: string }[] = [
  { name: 'Claude Code', command: `claude mcp add --scope user stabileo -- ${run}` },
  { name: 'Codex', command: `codex mcp add stabileo -- ${run}` },
  { name: 'VS Code', command: `code --add-mcp '${JSON.stringify({ name: 'stabileo', ...server })}'` },
  { name: 'Gemini CLI', command: `gemini mcp add -s user stabileo ${run}` },
];
