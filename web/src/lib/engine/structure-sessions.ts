/**
 * The factorized structures of a run of solves, the least used let go first. An active-set loop
 * comes back to the same few structures combination after combination, each with other loads.
 */
interface Session { free(): void }

const NODES_KEPT = 12_000, MOST = 6, HEAVY = 30_000;

/** How many structures of this size are kept at once: their factors stay in the engine's memory. */
export const sessionsKept = (nodes: number): number => Math.max(nodes > HEAVY ? 1 : 2, Math.min(MOST, Math.floor(NODES_KEPT / Math.max(1, nodes))));

export function structureSessions<S extends Session>() {
  const kept = new Map<string, S>();
  return {
    /** The session of `key`, opened if there is none; what `open` throws is thrown and nothing is kept. */
    of(key: string, nodes: number, open: () => S): S {
      const found = kept.get(key);
      if (found) {
        kept.delete(key);
        kept.set(key, found);
        return found;
      }
      const most = sessionsKept(nodes);
      while (kept.size >= most) {
        const [oldest, session] = kept.entries().next().value!;
        kept.delete(oldest);
        session.free();
      }
      const session = open();
      kept.set(key, session);
      return session;
    },
    get size() { return kept.size; },
    free() {
      const all = [...kept.values()];
      kept.clear();
      let failed: { error: unknown } | undefined;
      for (const s of all) try { s.free(); } catch (error) { failed ??= { error }; }
      if (failed) throw failed.error;
    },
  };
}
