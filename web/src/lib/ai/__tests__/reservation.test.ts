import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as reservation from '../reservation';
import { declaredOperation, ReservationMismatch, spendRun } from '../reservation';
import { operationOf, serviceHeaders } from '../operation';
import type { LlmRequest } from '../providers/types';

const hold = (operation: string, covers: string[]) => ({ id: `hold-${operation}`, model: 'anthropic/claude-sonnet-5.5', operation, covers });

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

function serverCovers(): Record<string, string[]> {
  const source = readFileSync(join(__dirname, '../../../../../backend/apps/stabileo_billing/lib/stabileo_billing/estimates.ex'), 'utf8');
  const table: Record<string, string[]> = {};
  for (const m of source.matchAll(/"(\w+)" => %\{\s*requests: \[([^\]]*)\]/g)) table[m[1]] = [...m[2].matchAll(/"(\w+)"/g)].map((r) => r[1]);
  return table;
}

describe('reservation', () => {
  it('has no tab-wide active hold: each run carries its own, whatever order runs start and finish in', async () => {
    expect(Object.keys(reservation)).not.toContain('activeReservation');
    expect(Object.keys(reservation)).not.toContain('withReservation');
    const a = spendRun(hold('build_model', ['edit_model']), 'intent-a');
    const b = spendRun(hold('chat', ['chat']), 'intent-b');
    const gateA = deferred();
    const gateB = deferred();
    const seen: string[] = [];
    const runA = (async () => { await gateA.promise; seen.push(`A:${a.hold.id}:${a.nextStep()}`); })();
    const runB = (async () => { await gateB.promise; seen.push(`B:${b.hold.id}:${b.nextStep()}`); })();
    gateB.resolve();
    await runB;
    gateA.resolve();
    await runA;
    expect(seen).toEqual(['B:hold-chat:intent-b:1', 'A:hold-build_model:intent-a:1']);
  });

  it('a request keeps its own operation, and one the quote does not cover is refused before it is sent', () => {
    expect(declaredOperation(hold('build_model', ['edit_model', 'build_shed']), 'edit_model')).toBe('edit_model');
    expect(() => declaredOperation(hold('chat', ['chat']), 'edit_model')).toThrow(ReservationMismatch);
    expect(() => declaredOperation(hold('chat', ['chat']), 'other')).toThrow(ReservationMismatch);
  });

  it("every call the panel makes for an operation is one the server's quote covers (StabileoBilling.Estimates), named as the AI service names it", () => {
    const covers = serverCovers();
    const tools = [{ name: 'create_model', description: '', input_schema: {} }] as never;
    const image = { mediaType: 'image/png' as const, data: 'AAAA' };
    const req = (over: Partial<LlmRequest>): LlmRequest => ({ system: 's', messages: [{ role: 'user', content: 'x' }], maxTokens: 10, ...over });
    const panel: Record<string, LlmRequest[]> = {
      build_model: [req({ tools }), req({ tools, messages: [{ role: 'user', content: 'x' }, { role: 'assistant', content: 'bad call' }, { role: 'user', content: 'fix it' }] })],
      edit_model: [req({ tools })],
      chat: [req({})],
      read_plan: [req({ tools, messages: [{ role: 'user', content: 'x', images: [image] }] }), req({ tools, messages: [{ role: 'user', content: 'x', images: [image] }, { role: 'assistant', content: 'bad' }, { role: 'user', content: 'fix it' }] })],
    };
    for (const [operation, requests] of Object.entries(panel)) {
      for (const r of requests) expect(covers[operation], `${operation} covers ${operationOf(r)}`).toContain(operationOf(r));
    }
    expect(covers.chat).not.toContain('edit_model');
  });

  it('tags a request with its hold and step only under a reservation', () => {
    const req = { system: 's', messages: [{ role: 'user' as const, content: 'x' }], maxTokens: 10 };
    expect(serviceHeaders(req)).not.toHaveProperty('X-Stabileo-AI-Reservation');
    const tagged = serviceHeaders({ ...req, reservation: { id: 'h1', model: 'm', step: 'intent-1:1' } });
    expect(tagged['X-Stabileo-AI-Reservation']).toBe('h1');
    expect(tagged['X-Stabileo-AI-Step']).toBe('intent-1:1');
  });
});
