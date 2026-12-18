import { describe, expect, it } from 'vitest';
import { operationOf, serviceHeaders, workSessionId } from '../operation';
import type { LlmRequest } from '../providers/types';

const base: LlmRequest = { system: 'secret system prompt', messages: [{ role: 'user', content: 'a private model description' }], maxTokens: 100 };

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(key: string) { return this.map.get(key) ?? null; }
  setItem(key: string, value: string) { this.map.set(key, value); }
}

describe('AI operation for the cost report', () => {
  it('uses the operation the caller named, else infers it from the shape alone', () => {
    expect(operationOf({ ...base, operation: 'build_shed' })).toBe('build_shed');
    expect(operationOf(base)).toBe('chat');
    expect(operationOf({ ...base, tools: [{ name: 'create_beam', description: '', input_schema: {} } as never] })).toBe('edit_model');
    expect(operationOf({ ...base, json: { name: 'read_plan', schema: {} } })).toBe('other');
    expect(operationOf({ ...base, messages: [{ role: 'user', content: 'x', images: [{ mediaType: 'image/png', data: 'AAAA' }] }] })).toBe('read_image');
  });

  it('keeps one work session id per tab', () => {
    const storage = new MemoryStorage() as unknown as Storage;
    const first = workSessionId(storage);
    expect(first).toMatch(/^[0-9a-f]{24}$/);
    expect(workSessionId(storage)).toBe(first);
  });

  it('sends labels and ids only, never the request text', () => {
    const headers = serviceHeaders(base, 1);
    expect(Object.keys(headers).sort()).toEqual(['X-Stabileo-AI-Attempt', 'X-Stabileo-AI-Operation', 'X-Stabileo-AI-Session']);
    expect(headers['X-Stabileo-AI-Operation']).toBe('chat');
    expect(headers['X-Stabileo-AI-Attempt']).toBe('1');
    expect(JSON.stringify(headers)).not.toMatch(/secret|private/);
  });
});
