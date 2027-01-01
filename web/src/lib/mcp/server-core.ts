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
import { callTool, mcpTools, MCP_INSTRUCTIONS, remoteInstructions, type CallResult } from './registry';
import { isRemote } from './hosting';
import { keepView, VIEW_META } from './view-store';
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

/**
 * What goes over the wire. Many clients hand structuredContent to their model, so the drawing never
 * travels in it: it goes in _meta, and because some hosts drop _meta, under a view_id the viewer
 * can fetch it with. A client that shows no apps gets the text alone.
 */
export function answerFor(out: CallResult, apps: boolean): Record<string, unknown> {
  const { data, view, ...rest } = out;
  if (!apps || !data) return rest;
  if (!view) return { ...rest, structuredContent: data };
  return { ...rest, structuredContent: { ...data, view_id: keepView(view) }, _meta: { [VIEW_META]: view } };
}

export function makeServer(parts: ServerParts, ws = new Workspace()): Server {
  const server = new Server(
    { name: 'stabileo', title: isRemote() ? 'Stabileo (beta)' : 'Stabileo MCP Local (beta)', version: SERVER_VERSION, websiteUrl: 'https://stabileo.com' } as never,
    { capabilities: { tools: {}, resources: {}, prompts: {} }, instructions: isRemote() ? remoteInstructions() : MCP_INSTRUCTIONS },
  );
  const showsApps = () => {
    const caps = server.getClientCapabilities() as { extensions?: Record<string, unknown>; experimental?: Record<string, unknown> } | undefined;
    return !!(caps?.extensions?.[UI_EXTENSION] ?? caps?.experimental?.[UI_EXTENSION]) || /openai|chatgpt/i.test(server.getClientVersion()?.name ?? '');
  };
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: mcpTools().filter((t) => !t.appOnly || showsApps()).map((t) => ({
      name: t.name,
      title: t.title,
      description: t.description,
      inputSchema: t.inputSchema as never,
      annotations: { title: t.title, readOnlyHint: false, destructiveHint: false, openWorldHint: false, ...t.annotations },
      ...(t.appOnly ? { _meta: { ui: { visibility: ['app'] } } } : t.ui ? { _meta: { ui: { resourceUri: VIEWER_URI }, 'ui/resourceUri': VIEWER_URI } } : {}),
    })),
  }));
  server.setRequestHandler(CallToolRequestSchema, async (req, extra) => {
    const apps = showsApps();
    const token = req.params._meta?.progressToken;
    const progress = token === undefined ? undefined : (done: number, total: number, message: string) => { void extra.sendNotification({ method: 'notifications/progress', params: { progressToken: token, progress: done, total, message } }).catch(() => {}); };
    return answerFor(await callTool(ws, req.params.name, req.params.arguments, { signal: extra.signal, requestId: extra.requestId, progress, view: apps ? 'full' : 'none' }), apps) as never;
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
