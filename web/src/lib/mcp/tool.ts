import type { Workspace } from './workspace';
import type { ModelView } from './view';

/** What a tool answers: data for the assistant, and optionally what the viewer draws. */
export interface ToolOutput {
  data: unknown;
  view?: ModelView;
}

export interface ToolContext {
  /** Set when the client cancels the call; long tools stop between steps. */
  signal?: AbortSignal;
  /** Tells a client that asked for it how far a long tool is. */
  progress?: (done: number, total: number, message: string) => void;
}

export interface McpTool {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  /** Drawn by the viewer in hosts that show MCP Apps. */
  ui?: boolean;
  /** Called by the viewer, never by the assistant: listed only for clients that show apps. */
  appOnly?: boolean;
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean; openWorldHint?: boolean };
  run: (args: Record<string, unknown>, ws: Workspace, ctx?: ToolContext) => Promise<ToolOutput>;
}

export const SERVER_VERSION = '0.4.0-beta.5';
export const VIEWER_URI = 'ui://stabileo/viewer.html';

export const MODEL_ARG = { type: 'string', description: 'Model id (m1, m2…). Default: the current model, which naming another here does not change' } as const;

/** Six significant figures: what answers carry, small enough for a context and finer than any engineering use. verify_result compares at full precision. */
export const sig = (v: number) => (Number.isFinite(v) ? Number(v.toPrecision(6)) : v);
