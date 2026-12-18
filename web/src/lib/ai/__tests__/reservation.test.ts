import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { activeReservation, COVERED, coveredOperation, withReservation } from '../reservation';
import { serviceHeaders } from '../operation';

const hold = { id: 'h1', model: 'anthropic/claude-sonnet-5.5', operation: 'build_model' };

describe('reservation', () => {
  it('is active only while the operation runs, and gone after it fails', async () => {
    expect(activeReservation()).toBeNull();
    await withReservation(hold, async () => expect(activeReservation()).toEqual(hold));
    expect(activeReservation()).toBeNull();
    await expect(withReservation(hold, async () => { throw new Error('x'); })).rejects.toThrow('x');
    expect(activeReservation()).toBeNull();
    await withReservation(null, async () => expect(activeReservation()).toBeNull());
  });

  it('a request declares an operation its hold covers', () => {
    expect(coveredOperation(hold, 'edit_model')).toBe('build_shed');
    expect(coveredOperation({ ...hold, operation: 'read_plan' }, 'read_image')).toBe('read_image');
    expect(coveredOperation({ ...hold, operation: 'chat' }, 'other')).toBe('chat');
  });

  it('covers what the server covers (StabileoBilling.Estimates)', () => {
    const source = readFileSync(join(__dirname, '../../../../../backend/apps/stabileo_billing/lib/stabileo_billing/estimates.ex'), 'utf8');
    for (const [op, requests] of Object.entries(COVERED)) {
      const line = source.split('\n').findIndex((l) => l.includes(`"${op}" => %{`));
      expect(line, op).toBeGreaterThan(-1);
      const block = source.split('\n').slice(line, line + 4).join(' ');
      for (const r of requests) expect(block, `${op} covers ${r}`).toContain(`"${r}"`);
    }
  });

  it('tags a request with its hold and step only under a reservation', () => {
    const req = { system: 's', messages: [{ role: 'user' as const, content: 'x' }], maxTokens: 10 };
    expect(serviceHeaders(req)).not.toHaveProperty('X-Stabileo-AI-Reservation');
    const tagged = serviceHeaders({ ...req, reservation: { id: 'h1', model: 'm', step: 'step-1' } });
    expect(tagged['X-Stabileo-AI-Reservation']).toBe('h1');
    expect(tagged['X-Stabileo-AI-Step']).toBe('step-1');
  });
});
