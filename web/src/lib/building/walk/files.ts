import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';

/** The originals of the site: drawings and photographs, by the hash of what they are, on this device. */
const DB = 'stabileo-site-files', STORE = 'files';
interface Kept { blob: Blob; name: string; at: string }

let opening: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  return (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('no storage')); return; }
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(STORE); };
    r.onsuccess = () => { r.result.onclose = () => { opening = null; }; resolve(r.result); };
    r.onerror = () => reject(r.error ?? new Error('no storage'));
  }).catch((e: unknown) => { opening = null; throw e; }));
}
async function ask<T>(mode: IDBTransactionMode, of: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode), r = of(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(r.result);
    tx.onerror = tx.onabort = () => reject(tx.error ?? r.error ?? new Error('not kept'));
  });
}

export async function hashOf(blob: Blob): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
/** Answers once the file is written on this device; throws if it could not be. */
export async function keepFile(blob: Blob, name: string): Promise<string> {
  const id = await hashOf(blob);
  await ask('readwrite', (s) => s.put({ blob, name, at: new Date().toISOString() } satisfies Kept, id));
  void navigator.storage?.persist?.().catch(() => false);
  return id;
}
export const fileOf = (id: string): Promise<Blob | null> => ask<Kept | undefined>('readonly', (s) => s.get(id) as IDBRequest<Kept | undefined>).then((k) => k?.blob ?? null, () => null);
export async function missingFiles(ids: Iterable<string>): Promise<string[]> {
  const all = [...new Set(ids)];
  try { const has = new Set(await ask('readonly', (s) => s.getAllKeys())); return all.filter((i) => !has.has(i)); } catch { return all; }
}

const EXT: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
/** The files of a project, to take them to another device beside its own file. */
export async function packFiles(ids: Iterable<string>): Promise<Uint8Array> {
  const out: Zippable = {}, names: Record<string, { name: string; type: string }> = {};
  for (const id of new Set(ids)) {
    const k = await ask<Kept | undefined>('readonly', (s) => s.get(id) as IDBRequest<Kept | undefined>);
    if (!k) continue;
    names[id] = { name: k.name, type: k.blob.type };
    out[`${id}.${EXT[k.blob.type] ?? 'bin'}`] = [new Uint8Array(await k.blob.arrayBuffer()), { level: 0 }];
  }
  return zipSync({ 'files.json': strToU8(JSON.stringify(names)), ...out });
}
/** Takes in what the project asks for and is what it says it is. Answers how many. */
export async function unpackFiles(zip: Uint8Array, wanted: ReadonlySet<string>): Promise<number> {
  const inside = unzipSync(zip), names = JSON.parse(strFromU8(inside['files.json'] ?? strToU8('{}'))) as Record<string, { name?: string; type?: string }>;
  let n = 0;
  for (const [path, bytes] of Object.entries(inside)) {
    const id = path.split('.')[0]!;
    if (!wanted.has(id)) continue;
    const type = names[id]?.type ?? '', blob = new Blob([bytes as BlobPart], { type: type in EXT ? type : '' });
    if ((await hashOf(blob)) !== id) continue;
    await keepFile(blob, names[id]?.name ?? path);
    n++;
  }
  return n;
}
