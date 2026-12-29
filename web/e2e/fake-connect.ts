/**
 * Stabileo Connect as the app sees it, in memory: pairing, sessions, snapshots and writes, by
 * `connect/PROTOCOL.md`. The unit tests drive the client against it, and the end-to-end test puts
 * it behind `page.routeWebSocket`, so neither needs Windows or the programs.
 */

export interface FakeSession {
  id: string;
  program: 'staad' | 'revit' | 'tekla' | 'demo' | 'sap2000' | 'etabs' | 'idea';
  programVersion: string;
  document: { title: string; path: string };
  can: { read: boolean; write: string[]; results?: boolean };
}

export interface FakeConnectOptions {
  code?: string;
  sessions: FakeSession[];
  snapshots: Record<string, { format: string; data: unknown }>;
  /** What a read of `what: "results"` gives, by session; `noResults` when the program has not analysed the model. */
  results?: Record<string, { format: string; data: unknown } | 'noResults'>;
  tokens?: string[];
}

export interface FakeConnect {
  /** Handle one message from the app; replies go through `send`. */
  receive(raw: string, send: (msg: string) => void): void;
  writes: Array<{ session: string; changes: { format: string; data: unknown } }>;
  /** Replace a session's snapshot, as when the engineer edits the model in the program. */
  setSnapshot(session: string, snapshot: { format: string; data: unknown }): void;
  tokens: Set<string>;
}

export function fakeConnect(o: FakeConnectOptions): FakeConnect {
  const code = o.code ?? '123456';
  const tokens = new Set(o.tokens ?? []);
  const snapshots = { ...o.snapshots };
  const writes: FakeConnect['writes'] = [];
  let tries = 0;
  let paired = false;
  return {
    writes, tokens,
    setSnapshot: (session, snapshot) => { snapshots[session] = snapshot; },
    receive(raw, send) {
      const msg = JSON.parse(raw) as { v: number; id: string; type: string; [k: string]: unknown };
      const ok = (body: Record<string, unknown>) => send(JSON.stringify({ v: 1, re: msg.id, ok: true, ...body }));
      const fail = (c: string, message: string) => send(JSON.stringify({ v: 1, re: msg.id, ok: false, error: { code: c, message } }));
      if (msg.v !== 1) return fail('protocol', 'version');
      switch (msg.type) {
        case 'hello':
          paired = typeof msg.token === 'string' && tokens.has(msg.token);
          return ok({ connect: { version: '0.1.0-test', os: 'Windows 11' }, paired });
        case 'pair': {
          if (tries >= 5) return fail('tooManyTries', 'restart Connect for a new code');
          if (msg.code !== code) { tries++; return fail('badCode', 'wrong code'); }
          const token = `tok-${tokens.size + 1}`;
          tokens.add(token);
          paired = true;
          return ok({ token });
        }
      }
      if (!paired) return fail('unpaired', 'pair first');
      switch (msg.type) {
        case 'sessions': return ok({ sessions: o.sessions });
        case 'read': {
          const s = snapshots[String(msg.session)];
          if (!s) return fail('noSession', 'no such session');
          if (msg.what === undefined || msg.what === 'model') return ok({ snapshot: s });
          if (msg.what !== 'results') return fail('protocol', `unknown what: ${String(msg.what)}`);
          const r = o.results?.[String(msg.session)];
          if (r === 'noResults') return fail('noResults', 'the model has not been analysed');
          return r ? ok({ snapshot: r }) : fail('protocol', 'this program gives no results');
        }
        case 'write': {
          if (!snapshots[String(msg.session)]) return fail('noSession', 'no such session');
          const changes = msg.changes as { format: string; data: unknown };
          writes.push({ session: String(msg.session), changes });
          const d = changes.data as { members?: unknown[]; parts?: unknown[] };
          const applied = typeof changes.data === 'string' ? 1 : (d.members ?? d.parts ?? []).length;
          return ok({ applied, report: [] });
        }
      }
      return fail('protocol', `unknown ${msg.type}`);
    },
  };
}
