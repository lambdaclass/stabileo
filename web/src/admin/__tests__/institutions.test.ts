import { describe, it, expect } from 'vitest';
import { parseDomains } from '../admin-institutions.svelte';

describe('institution domains as typed', () => {
  it('splits on lines, commas and spaces, drops the @, lowercases and keeps each once', () => {
    expect(parseDomains('@FI.uba.ar\ning.unlp.edu.ar, fi.uba.ar  ;  ')).toEqual(['fi.uba.ar', 'ing.unlp.edu.ar']);
  });

  it('leaves nothing for an empty box: an institution may have no domain', () => {
    expect(parseDomains('  \n ')).toEqual([]);
  });
});

describe('the institutions store', () => {
  it('exposes the options it loaded, not a copy taken before', async () => {
    const { vi } = await import('vitest');
    vi.resetModules();
    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) });
    const answers = [
      new Response(JSON.stringify({ access_token: 'a', refresh_token: 'r', expires_in: 900, account: { id: 'x', email: 'a@b.c', name: 'A', company: null, job_title: null, country: null, locale: 'es', email_verified_at: null, inserted_at: '2026-10-15T12:00:00Z' } }), { status: 200, headers: { 'Content-Type': 'application/json' } }),
      new Response(JSON.stringify({ data: [{ id: 'i1', name: 'FIUBA' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    ];
    vi.stubGlobal('fetch', vi.fn(async () => answers.shift()!));
    const { adminAuth } = await import('../admin-auth.svelte');
    const { adminInstitutions } = await import('../admin-institutions.svelte');
    await adminAuth.login({ email: 'a@b.c', password: 'pw' });

    expect(adminInstitutions.options).toEqual([]);
    await adminInstitutions.refreshOptions();
    expect(adminInstitutions.options).toEqual([{ id: 'i1', name: 'FIUBA' }]);
    vi.unstubAllGlobals();
  });
});
