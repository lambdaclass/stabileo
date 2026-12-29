import { describe, expect, it } from 'vitest';
import { AiProviderError, AiServiceError, RETRYABLE_KINDS, abortError, kindForStatus, shortDetail, untypedFailure, withoutKey } from '../providers/types';

describe('what a provider failure is called', () => {
  it.each([
    [undefined, 'connection'], [401, 'invalidKey'], [402, 'billing'], [403, 'permission'], [429, 'rateLimited'],
    [500, 'unavailable'], [502, 'unavailable'], [503, 'unavailable'], [529, 'unavailable'],
    [400, 'badRequest'], [404, 'badRequest'], [413, 'badRequest'], [422, 'badRequest'],
    [408, 'unknown'], [409, 'unknown'], [418, 'unknown'], [499, 'unknown'], [302, 'unknown'],
  ])('status %s is %s', (status, kind) => {
    expect(kindForStatus(status)).toBe(kind);
  });

  it('retries only what time can fix', () => {
    expect([...RETRYABLE_KINDS].sort()).toEqual(['connection', 'rateLimited', 'unavailable']);
    expect(new AiProviderError('unavailable', 503).retryable).toBe(true);
    expect(new AiProviderError('invalidKey', 401).retryable).toBe(false);
    expect(new AiProviderError('badRequest', 400).status).toBe(400);
  });

  it('carries the detail after its own words, and its name', () => {
    const plain = new AiProviderError('unknown');
    const detailed = new AiProviderError('unknown', undefined, 'boom');
    expect(detailed.message).toBe(`${plain.message} (boom)`);
    expect(detailed.name).toBe('AiProviderError');
    expect(new AiServiceError('busy', 409)).toMatchObject({ name: 'AiServiceError', message: 'busy', status: 409 });
    expect(abortError()).toMatchObject({ name: 'AbortError' });
  });
});

describe('a provider message shown to the person', () => {
  it('has the key and anything key-shaped taken out, on one line, at most 200 characters', () => {
    expect(shortDetail(undefined)).toBeUndefined();
    expect(shortDetail('')).toBeUndefined();
    expect(shortDetail('bad key sk-ant-abcdef123456 here', 'sk-ant-abcdef123456')).toBe('bad key [redacted] here');
    expect(shortDetail('leaked sk-proj-ABCDEFGH and more')).toBe('leaked [redacted] and more');
    expect(shortDetail('sk-12345 short')).toBe('sk-12345 short');
    expect(shortDetail('two\n  lines\tand  spaces ')).toBe('two lines and spaces');
    const long = shortDetail('x'.repeat(250))!;
    expect(long).toBe(`${'x'.repeat(200)}…`);
    expect(shortDetail('y'.repeat(200))).toBe('y'.repeat(200));
  });

  it('calls a fetch cut on its way a connection failure, and keeps the words of anything else', () => {
    for (const m of ['Failed to fetch', 'NetworkError when attempting', 'Load failed', 'terminated', 'The operation was aborted', 'connection reset']) {
      expect(untypedFailure(new TypeError(m)).kind).toBe('connection');
    }
    const other = untypedFailure(new TypeError('x is not a function'));
    expect(other.kind).toBe('unknown');
    expect(other.message).toContain('x is not a function');
    expect(untypedFailure('plain words').message).toContain('plain words');
    expect(untypedFailure(new Error('with sk-ant-0123456789 key'), 'sk-ant-0123456789').message).not.toContain('0123456789');
    expect(untypedFailure({ odd: true }).kind).toBe('unknown');
  });

  it('lets a cancellation through, types anything untyped, and drops a detail that quotes the key', () => {
    const abort = new DOMException('stop', 'AbortError');
    expect(withoutKey(abort, 'k')).toBe(abort);
    expect(withoutKey(new Error('raw'), 'k')).toBeInstanceOf(AiProviderError);
    const quoted = new AiProviderError('badRequest', 400, 'your key sk-ant-SECRETSECRET1234 is wrong');
    const clean = withoutKey(quoted, 'sk-ant-SECRETSECRET1234') as AiProviderError;
    expect(clean.message).not.toContain('SECRET');
    expect(clean).toMatchObject({ kind: 'badRequest', status: 400 });
    const fine = new AiProviderError('badRequest', 400, 'no key here');
    expect(withoutKey(fine, 'sk-ant-SECRETSECRET1234')).toBe(fine);
    expect(withoutKey(fine, '')).toBe(fine);
  });
});
