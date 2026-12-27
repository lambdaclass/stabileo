import { randomBytes } from 'node:crypto';
import type { ModelView } from './view';
import { ToolRefusal } from './workspace';
import type { McpTool } from './tool';

export const VIEW_META = 'stabileo/view';
export const VIEW_TOOL = 'view_data';
const KEPT = 16;
const KEPT_CHARS = 48_000_000;
export const CHUNK_CHARS = 400_000;

const views = new Map<string, string>();

export function keepView(view: ModelView): string {
  const id = `v-${randomBytes(12).toString('hex')}`;
  views.set(id, JSON.stringify(view));
  let chars = [...views.values()].reduce((n, v) => n + v.length, 0);
  for (const [old, text] of views) {
    if (views.size <= 1 || (views.size <= KEPT && chars <= KEPT_CHARS)) break;
    views.delete(old);
    chars -= text.length;
  }
  return id;
}

export const viewData: McpTool = {
  name: VIEW_TOOL,
  title: 'Drawing data for the viewer',
  description: 'The drawing of an earlier answer, in parts, for the viewer shown in the chat. Its content is compressed drawing data, not results.',
  inputSchema: { type: 'object', properties: { view: { type: 'string', description: 'The view_id of the answer' }, offset: { type: 'integer', description: 'Where the part starts. Default 0' } }, required: ['view'] },
  annotations: { readOnlyHint: true, idempotentHint: true },
  appOnly: true,
  run: async (args) => {
    const text = views.get(String(args.view));
    if (text === undefined) throw new ToolRefusal('That drawing is no longer kept: ask for the result again.');
    const offset = Math.max(0, Number(args.offset ?? 0));
    const data = text.slice(offset, offset + CHUNK_CHARS);
    const next = offset + data.length;
    return { data: { data, offset, total: text.length, ...(next < text.length ? { next_offset: next } : {}) } };
  },
};
