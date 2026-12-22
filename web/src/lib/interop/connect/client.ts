import { CONNECT_PATH, CONNECT_PORTS, CONNECT_PROTOCOL, CONNECT_SUBPROTOCOL, type Envelope, type ErrorCode, type Request, type Responses, type Session, type Snapshot } from './protocol';

export const TOKEN_KEY = 'stabileo.connect.token';

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** A session as the protocol defines it, so a malformed one never reaches the dialog. */
export function isSession(v: unknown): v is Session {
  return isObject(v) && typeof v.id === 'string' && typeof v.program === 'string' && typeof v.programVersion === 'string'
    && isObject(v.document) && typeof v.document.title === 'string' && typeof v.document.path === 'string'
    && isObject(v.can) && typeof v.can.read === 'boolean' && Array.isArray(v.can.write) && v.can.write.every((w) => typeof w === 'string');
}

/** Whether a message has the shape of the answer to a request of `type`: anything else with its id is ignored. */
function answers(type: Request['type'], m: Record<string, unknown>): boolean {
  switch (type) {
    case 'hello': return isObject(m.connect) && typeof m.connect.version === 'string' && typeof m.paired === 'boolean';
    case 'pair': return typeof m.token === 'string' && m.token.length > 0;
    case 'sessions': return Array.isArray(m.sessions) && m.sessions.every(isSession);
    case 'read': return isObject(m.snapshot) && typeof m.snapshot.format === 'string' && 'data' in m.snapshot;
    case 'write': return typeof m.applied === 'number' && Number.isFinite(m.applied) && Array.isArray(m.report);
  }
}

export class ConnectError extends Error {
  constructor(readonly code: ErrorCode, message: string) { super(message); }
}

type Socket = Pick<WebSocket, 'send' | 'close' | 'readyState'> & {
  onopen: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onclose: ((ev: unknown) => void) | null;
  onerror: ((ev: unknown) => void) | null;
};

export interface ConnectOptions {
  WebSocket?: new (url: string, protocols?: string | string[]) => Socket;
  ports?: readonly number[];
  host?: string;
  /** How long to wait for Connect to answer on a port, ms. */
  probeMs?: number;
  /** How long a read or write may take, ms: a large model takes its program a while. */
  workMs?: number;
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  version?: string;
}

export type ConnectState = 'idle' | 'searching' | 'absent' | 'unpaired' | 'ready' | 'closed';

/**
 * The app's side of Stabileo Connect: finds it on the local ports, proves it was paired (or pairs
 * it with the code Connect shows), and asks it for sessions, snapshots and writes.
 */
export class ConnectClient {
  state: ConnectState = 'idle';
  connectVersion = '';
  private socket: Socket | null = null;
  private next = 1;
  private pending = new Map<string, { type: Request['type']; resolve: (v: Record<string, unknown>) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  private sessionListeners = new Set<(s: Session[]) => void>();
  private closeListeners = new Set<() => void>();
  private readonly o: Required<Omit<ConnectOptions, 'storage'>> & { storage: ConnectOptions['storage'] };

  constructor(opts: ConnectOptions = {}) {
    this.o = {
      WebSocket: opts.WebSocket ?? (globalThis.WebSocket as unknown as NonNullable<ConnectOptions['WebSocket']>),
      ports: opts.ports ?? CONNECT_PORTS,
      host: opts.host ?? '127.0.0.1',
      probeMs: opts.probeMs ?? 1500,
      workMs: opts.workMs ?? 180_000,
      storage: opts.storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined),
      version: opts.version ?? 'web',
    };
  }

  /** Find Connect and say hello: `absent` when nothing answers, `unpaired` when it needs the code. */
  async connect(): Promise<'absent' | 'unpaired' | 'ready'> {
    this.state = 'searching';
    for (const port of this.o.ports) {
      const socket = await this.open(port);
      if (!socket) continue;
      this.attach(socket);
      try {
        const token = this.o.storage?.getItem(TOKEN_KEY) ?? undefined;
        const hello = await this.request({ type: 'hello', client: 'stabileo-web', version: this.o.version, ...(token ? { token } : {}) }, this.o.probeMs * 2);
        this.connectVersion = hello.connect.version;
        if (!hello.paired && token) this.o.storage?.removeItem(TOKEN_KEY);
        this.state = hello.paired ? 'ready' : 'unpaired';
        return this.state;
      } catch {
        this.detach();
      }
    }
    this.state = 'absent';
    return 'absent';
  }

  /** Pair with the code Connect shows; the token it gives is kept for the next visit. */
  async pair(code: string): Promise<void> {
    const out = await this.request({ type: 'pair', code: code.replace(/\D/g, '') });
    this.o.storage?.setItem(TOKEN_KEY, out.token);
    this.state = 'ready';
  }

  async sessions(): Promise<Session[]> { return (await this.request({ type: 'sessions' })).sessions; }

  async read(session: string, what: 'model' | 'results' = 'model'): Promise<Snapshot> {
    return (await this.request({ type: 'read', session, ...(what === 'results' ? { what } : {}) }, this.o.workMs)).snapshot;
  }

  async write(session: string, changes: Snapshot): Promise<Responses['write']> { return this.request({ type: 'write', session, changes }, this.o.workMs); }

  onSessions(fn: (s: Session[]) => void): () => void { this.sessionListeners.add(fn); return () => this.sessionListeners.delete(fn); }

  onClose(fn: () => void): () => void { this.closeListeners.add(fn); return () => this.closeListeners.delete(fn); }

  close(): void {
    this.detach();
    this.state = 'closed';
  }

  private open(port: number): Promise<Socket | null> {
    return new Promise((resolve) => {
      let socket: Socket;
      try {
        socket = new this.o.WebSocket(`ws://${this.o.host}:${port}${CONNECT_PATH}`, CONNECT_SUBPROTOCOL);
      } catch {
        resolve(null);
        return;
      }
      const timer = setTimeout(() => { done(null); try { socket.close(); } catch { /* already gone */ } }, this.o.probeMs);
      let settled = false;
      const done = (s: Socket | null) => { if (settled) return; settled = true; clearTimeout(timer); resolve(s); };
      socket.onopen = () => done(socket);
      socket.onerror = () => done(null);
      socket.onclose = () => done(null);
    });
  }

  private attach(socket: Socket): void {
    this.socket = socket;
    socket.onmessage = (ev) => this.receive(ev.data);
    socket.onclose = () => {
      if (this.socket !== socket) return;
      this.socket = null;
      this.failAll(new ConnectError('protocol', 'Connect closed the connection'));
      this.state = 'closed';
      for (const fn of this.closeListeners) fn();
    };
    socket.onerror = () => {};
  }

  private detach(): void {
    const s = this.socket;
    this.socket = null;
    this.failAll(new ConnectError('protocol', 'closed'));
    if (s) { s.onclose = null; s.onmessage = null; try { s.close(); } catch { /* already gone */ } }
  }

  private failAll(e: Error): void {
    for (const p of this.pending.values()) { clearTimeout(p.timer); p.reject(e); }
    this.pending.clear();
  }

  private receive(raw: unknown): void {
    let msg: Envelope;
    try { msg = JSON.parse(String(raw)) as Envelope; } catch { return; }
    if (!msg || typeof msg !== 'object' || msg.v !== CONNECT_PROTOCOL) return;
    if ('re' in msg) {
      const p = typeof msg.re === 'string' ? this.pending.get(msg.re) : undefined;
      if (!p) return;
      const failed = msg.ok === false && isObject(msg.error) && typeof msg.error.code === 'string';
      if (!failed && !(msg.ok === true && answers(p.type, msg as Record<string, unknown>))) return;
      this.pending.delete(msg.re);
      clearTimeout(p.timer);
      if (msg.ok) p.resolve(msg as Record<string, unknown>);
      else p.reject(new ConnectError(msg.error.code, typeof msg.error.message === 'string' ? msg.error.message : 'error'));
      return;
    }
    if ('type' in msg && msg.type === 'event.sessions' && Array.isArray(msg.sessions) && msg.sessions.every(isSession)) for (const fn of this.sessionListeners) fn(msg.sessions);
  }

  private request<T extends Request>(req: T, timeoutMs = 15_000): Promise<Responses[T['type']]> {
    const socket = this.socket;
    if (!socket) return Promise.reject(new ConnectError('protocol', 'not connected'));
    const id = String(this.next++);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new ConnectError('timeout', `${req.type} took too long`)); }, timeoutMs);
      this.pending.set(id, { type: req.type, resolve: resolve as (v: Record<string, unknown>) => void, reject, timer });
      socket.send(JSON.stringify({ v: CONNECT_PROTOCOL, id, ...req }));
    });
  }
}
