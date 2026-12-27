import type { ConversationMessage } from './client';
import type { AiMode } from './modes';
import type { DraftFate } from './conversation';

export interface SavedMessage {
  role: 'user' | 'ai' | 'system';
  text: string;
  tone?: 'success' | 'info' | 'warning' | 'error';
  detail?: string;
  changeSummary?: string;
  trust?: string;
  meta?: { modelUsed: string; latencyMs: number; tokens: number };
  fate?: DraftFate;
}

/** Where a conversation was had: the account (null without one) and the project, by its tab and the name it had. */
export interface ChatPlace { owner: string | null; project: string; projectName: string }

export interface SavedChat {
  id: string;
  /** Missing in a conversation kept before places were: it is of no project, and shown to whoever uses this browser. */
  owner?: string | null;
  project?: string;
  projectName?: string;
  title: string;
  startedAt: number;
  updatedAt: number;
  mode: AiMode;
  messages: SavedMessage[];
  history: ConversationMessage[];
}

type LiveMessage = SavedMessage & { isBuilding?: boolean };

const DB = 'stabileo-ai-chats';
const STORE = 'chats';
export const KEPT_CHATS = 30;
const TITLE_CHARS = 80;

/** What a conversation keeps once left: its words and what the AI remembers, without drafts, pictures or cards that act on a model. */
export function savedChat(c: { id: string; startedAt: number; mode: AiMode; messages: readonly LiveMessage[]; history: readonly ConversationMessage[]; place?: ChatPlace }, now = Date.now()): SavedChat | null {
  const messages: SavedMessage[] = [];
  for (const m of c.messages) {
    if (m.isBuilding) continue;
    const kept: SavedMessage = { role: m.role, text: m.text };
    for (const k of ['tone', 'detail', 'changeSummary', 'trust', 'fate'] as const) if (m[k] !== undefined) (kept as unknown as Record<string, unknown>)[k] = m[k];
    if (m.meta) kept.meta = { modelUsed: m.meta.modelUsed, latencyMs: m.meta.latencyMs, tokens: m.meta.tokens };
    if (kept.text.trim() || kept.fate || kept.changeSummary) messages.push(kept);
  }
  const first = messages.find((m) => m.role === 'user' && m.text.trim());
  if (!first) return null;
  const title = first.text.trim().replace(/\s+/g, ' ');
  return {
    id: c.id,
    ...(c.place ? { owner: c.place.owner, project: c.place.project, projectName: c.place.projectName } : {}),
    title: title.length > TITLE_CHARS ? `${title.slice(0, TITLE_CHARS - 1)}…` : title,
    startedAt: c.startedAt,
    updatedAt: now,
    mode: c.mode,
    messages,
    history: c.history.map((h) => ({ role: h.role, content: h.content })),
  };
}

function openDb(): Promise<IDBDatabase> | null {
  if (typeof indexedDB === 'undefined') return null;
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE, { keyPath: 'id' }); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const done = (tx: IDBTransaction) => new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); });

function readAll(db: IDBDatabase): Promise<SavedChat[]> {
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result as SavedChat[]);
    req.onerror = () => reject(req.error);
  });
}

async function withDb<T>(run: (db: IDBDatabase) => Promise<T>, none: T): Promise<T> {
  const opening = openDb();
  if (!opening) return none;
  const db = await opening;
  try {
    return await run(db);
  } finally {
    db.close();
  }
}

export function storeChat(c: SavedChat): Promise<void> {
  return withDb(async (db) => {
    const all = await readAll(db);
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    store.put(c);
    const others = all.filter((x) => x.id !== c.id && sameOwner(x, c.owner)).sort((a, b) => b.updatedAt - a.updatedAt);
    for (const old of others.slice(KEPT_CHATS - 1)) store.delete(old.id);
    await done(tx);
  }, undefined);
}

const sameOwner = (c: SavedChat, owner: string | null | undefined): boolean => c.owner === undefined || c.owner === (owner ?? null);

/** The conversations kept on this device that the account may see (null: nobody signed in), the latest first: its own, and those kept before conversations had an owner. */
export function storedChats(owner: string | null): Promise<SavedChat[]> {
  return withDb(async (db) => (await readAll(db)).filter((c) => sameOwner(c, owner)).sort((a, b) => b.updatedAt - a.updatedAt), []);
}

/** A kept conversation is of this project when it was had in its tab; any other is taken up here only when the person says so. */
export const ofProject = (c: SavedChat, project: string): boolean => c.project === project;

export function forgetChat(id: string): Promise<void> {
  return withDb(async (db) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(id);
    await done(tx);
  }, undefined);
}
