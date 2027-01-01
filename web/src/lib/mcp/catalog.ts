/** The tool catalogue as Markdown, written from the tools themselves so the documentation cannot drift from what the server offers. */
import { mcpTools } from './registry';
import { SERVER_VERSION } from './tool';

const CHANGES = new Set(['generate_structure', 'select_model', 'create_model', 'edit_model', 'edit_plates', 'set_combinations', 'copy_model', 'delete_model', 'undo', 'import_model', 'replay_bundle']);
const WRITES = new Set(['export_model', 'export_bundle', 'report', 'figure']);

function params(schema: Record<string, unknown>): string[] {
  const props = (schema.properties ?? {}) as Record<string, { type?: unknown; description?: string; enum?: unknown[] }>;
  const required = new Set((schema.required as string[] | undefined) ?? []);
  return Object.entries(props).map(([name, p]) => {
    const type = Array.isArray(p.type) ? p.type.join(' or ') : String(p.type ?? 'any');
    const values = p.enum ? ` (${p.enum.map((v) => `\`${String(v)}\``).join(', ')})` : '';
    return `| \`${name}\` | ${type}${values} | ${required.has(name) ? 'yes' : ''} | ${(p.description ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ')} |`;
  });
}

export function toolCatalogue(): string {
  const tools = mcpTools().filter((t) => !t.appOnly);
  const out = [
    `# Stabileo MCP Local ${SERVER_VERSION}: tool catalogue`,
    '',
    'Generated from the server (`node server.js --catalog`); a test fails when this file and the server disagree.',
    '',
    `${tools.length} tools. "Changes the session" means it makes or changes a model of the session; "Writes a file" means it writes in the server's folder.`,
    '',
    '| Tool | Title | Effect |',
    '|---|---|---|',
    ...tools.map((t) => `| [\`${t.name}\`](#${t.name}) | ${t.title} | ${CHANGES.has(t.name) ? 'Changes the session' : WRITES.has(t.name) ? 'Writes a file' : t.annotations?.readOnlyHint ? 'Reads only' : 'Computes'} |`),
    '',
  ];
  for (const t of tools) {
    const rows = params(t.inputSchema);
    out.push(`## ${t.name}`, '', `**${t.title}.** ${t.description}`, '');
    if (rows.length) out.push('| Argument | Type | Required | Description |', '|---|---|---|---|', ...rows, '');
    else out.push('No arguments.', '');
  }
  return `${out.join('\n')}\n`;
}
