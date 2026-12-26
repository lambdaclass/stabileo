/**
 * The MCP server of one session: its tools, its resources (the viewer and the reference texts)
 * and its prompts, on a workspace of its own. Node only.
 */
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import {
  CallToolRequestSchema, GetPromptRequestSchema, ListPromptsRequestSchema, ListResourcesRequestSchema,
  ListToolsRequestSchema, ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { Workspace } from './workspace';
import { callTool, mcpTools, MCP_INSTRUCTIONS } from './registry';
import { SERVER_VERSION, VIEWER_URI } from './tool';

export const UI_MIME = 'text/html;profile=mcp-app';
export const UI_EXTENSION = 'io.modelcontextprotocol/ui';

export interface McpResource {
  uri: string;
  name: string;
  title?: string;
  description: string;
  mimeType: string;
  read: () => string;
  /** Kept out of resources/list: the viewer, which hosts find through the tools. */
  hidden?: boolean;
  meta?: Record<string, unknown>;
}

export interface McpPrompt {
  name: string;
  title: string;
  description: string;
  arguments?: Array<{ name: string; description: string; required?: boolean }>;
  text: (args: Record<string, string>) => string;
}

export interface ServerParts {
  resources: () => McpResource[];
  prompts: () => McpPrompt[];
}

export function makeServer(parts: ServerParts, ws = new Workspace()): Server {
  const server = new Server(
    { name: 'stabileo', title: 'Stabileo MCP Local (beta)', version: SERVER_VERSION, websiteUrl: 'https://stabileo.com' } as never,
    { capabilities: { tools: {}, resources: {}, prompts: {} }, instructions: MCP_INSTRUCTIONS },
  );
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: mcpTools().map((t) => ({
      name: t.name,
      title: t.title,
      description: t.description,
      inputSchema: t.inputSchema as never,
      ...(t.annotations ? { annotations: { title: t.title, ...t.annotations } } : {}),
      ...(t.ui ? { _meta: { ui: { resourceUri: VIEWER_URI }, 'ui/resourceUri': VIEWER_URI } } : {}),
    })),
  }));
  server.setRequestHandler(CallToolRequestSchema, async (req, extra) => {
    const caps = server.getClientCapabilities() as { extensions?: Record<string, unknown>; experimental?: Record<string, unknown> } | undefined;
    const apps = !!(caps?.extensions?.[UI_EXTENSION] ?? caps?.experimental?.[UI_EXTENSION]);
    return callTool(ws, req.params.name, req.params.arguments, { signal: extra.signal, requestId: extra.requestId, fullView: apps }) as never;
  });
  server.setRequestHandler(ListResourcesRequestSchema, async () => ({
    resources: parts.resources().filter((r) => !r.hidden).map((r) => ({ uri: r.uri, name: r.name, ...(r.title ? { title: r.title } : {}), description: r.description, mimeType: r.mimeType })),
  }));
  server.setRequestHandler(ReadResourceRequestSchema, async (req) => {
    const r = parts.resources().find((x) => x.uri === req.params.uri);
    if (!r) throw new Error(`No resource ${req.params.uri}`);
    return { contents: [{ uri: r.uri, mimeType: r.mimeType, text: r.read(), ...(r.meta ? { _meta: r.meta } : {}) }] };
  });
  server.setRequestHandler(ListPromptsRequestSchema, async () => ({
    prompts: parts.prompts().map((p) => ({ name: p.name, title: p.title, description: p.description, arguments: p.arguments ?? [] })),
  }));
  server.setRequestHandler(GetPromptRequestSchema, async (req) => {
    const p = parts.prompts().find((x) => x.name === req.params.name);
    if (!p) throw new Error(`No prompt ${req.params.name}`);
    return { description: p.description, messages: [{ role: 'user' as const, content: { type: 'text' as const, text: p.text((req.params.arguments ?? {}) as Record<string, string>) } }] };
  });
  return server;
}
