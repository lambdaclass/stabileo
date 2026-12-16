import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { mapAnthropicError } from '../providers/anthropic';
import { mapOpenAiError } from '../providers/openai';
import { AiProviderError, kindForStatus, withoutKey } from '../providers/types';

/**
 * Whatever a provider, its SDK or the network throws, the person sees an AiProviderError of a known
 * kind, or the request's own cancellation, and never the API key: not the one in use, not any other
 * key-shaped text the provider's message carries. Fixed seed; FC_SEED and FC_RUNS search longer.
 */

const opts = { numRuns: Number(process.env.FC_RUNS ?? 300), seed: Number(process.env.FC_SEED ?? 20261216) };
const KINDS = ['invalidKey', 'permission', 'billing', 'rateLimited', 'unavailable', 'connection', 'badRequest', 'refusal', 'truncated', 'badResponse', 'unknown'];

const key = fc.stringMatching(/^[A-Za-z0-9_-]{20,40}$/).map((s) => `sk-ant-${s}`);
const words = fc.string({ maxLength: 60 });
const status = fc.oneof(fc.constant(undefined), fc.constantFrom(400, 401, 402, 403, 404, 408, 409, 413, 422, 429, 500, 502, 503, 529), fc.integer({ min: 100, max: 599 }));

/** A message that may carry the key, or another key-shaped string, anywhere in it. */
const leaky = (k: string) => fc.tuple(words, words, fc.constantFrom('', k, `Bearer ${k}`, 'sk-proj-ABCDEFGHIJKLMNOP', `key=${k.slice(0, 20)}`)).map(([a, b, c]) => `${a}${c}${b}`);

function thrown(k: string): fc.Arbitrary<unknown> {
  return fc.oneof(
    fc.tuple(status, leaky(k)).map(([s, m]) => new Anthropic.APIError(s, { error: { message: m } }, m, new Headers())),
    fc.tuple(status, leaky(k)).map(([s, m]) => new OpenAI.APIError(s, { message: m }, m, new Headers())),
    leaky(k).map((m) => new Anthropic.AnthropicError(m)),
    leaky(k).map((m) => new OpenAI.OpenAIError(m)),
    leaky(k).map((m) => new TypeError(m)),
    leaky(k).map((m) => new Error(m)),
    leaky(k),
    fc.constantFrom(null, undefined, 0, {}, [], new DOMException('cancelled', 'AbortError')),
  );
}

function check(out: unknown, k: string) {
  if (out instanceof DOMException) { expect(out.name).toBe('AbortError'); return; }
  expect(out).toBeInstanceOf(AiProviderError);
  const e = out as AiProviderError;
  expect(KINDS).toContain(e.kind);
  expect(e.message).not.toContain(k);
  expect(e.message).not.toContain(k.slice(0, 20));
  expect(e.message).not.toMatch(/sk-[A-Za-z0-9_-]{6,}/);
  if (e.status !== undefined && e.status >= 400 && e.kind !== 'billing') expect([kindForStatus(e.status), 'unavailable', 'rateLimited']).toContain(e.kind);
}

describe('a provider failure reaches the person as a known kind, without the key', () => {
  it('through the Anthropic mapping', () => {
    fc.assert(fc.property(key, fc.integer(), (k) => fc.assert(fc.property(thrown(k), (err) => check(withoutKey(mapAnthropicError(err, k), k), k)), { numRuns: 5, seed: opts.seed })), { numRuns: Math.ceil(opts.numRuns / 5), seed: opts.seed });
  });

  it('through the OpenAI and OpenRouter mapping', () => {
    fc.assert(fc.property(key, fc.integer(), (k) => fc.assert(fc.property(thrown(k), (err) => check(withoutKey(mapOpenAiError(err, k), k), k)), { numRuns: 5, seed: opts.seed })), { numRuns: Math.ceil(opts.numRuns / 5), seed: opts.seed });
  });
});
