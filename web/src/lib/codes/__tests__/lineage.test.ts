/**
 * The lineage registry and the graph in research/papers/building-codes/docs/README.md are one: every
 * edge in one is in the other, with the same kind of arrow and the same label.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fillChainOf, LINEAGE_EDGES, LINEAGE_NODES, LINEAGE_OF_ADAPTER, lineageNode } from '../lineage';
import { FAMILY_STACKS } from '../families/stacks';
import { loadCodeFor } from '../families';
import { SHIPPED_PROFILES } from '../../code-profiles/registry';

const README = readFileSync(fileURLToPath(new URL('../../../../../research/papers/building-codes/docs/README.md', import.meta.url)), 'utf8');
const MERMAID = README.slice(README.indexOf('```mermaid'), README.indexOf('```', README.indexOf('```mermaid') + 3));

/** `parent|child|solid` or `parent|child|dotted|label` for every arrow of the graph. */
function graphEdges(): string[] {
  const out: string[] = [];
  const id = String.raw`([A-Za-z0-9]+)(?:\["[^"]*"\])?`;
  const re = new RegExp(String.raw`^\s*${id}\s*(-->|-\.->|-\.\s*"([^"]*)"\s*\.->)\s*${id}\s*$`);
  for (const line of MERMAID.split('\n')) {
    const m = re.exec(line);
    if (!m) continue;
    const [, parent, arrow, label, child] = m;
    out.push(arrow === '-->' ? `${parent}|${child}|solid` : `${parent}|${child}|dotted${label ? `|${label}` : ''}`);
  }
  return out.sort();
}

const registryEdges = (): string[] => LINEAGE_EDGES.map((e) =>
  e.relation === 'derives' ? `${e.parent}|${e.child}|solid` : `${e.parent}|${e.child}|dotted${e.label ? `|${e.label}` : ''}`).sort();

describe('the lineage registry', () => {
  it('has the same edges as the documentation graph', () => {
    expect(graphEdges().length).toBeGreaterThan(30);
    expect(registryEdges()).toEqual(graphEdges());
  });

  it('names every node it links, once', () => {
    const ids = LINEAGE_NODES.map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of LINEAGE_EDGES) expect([lineageNode(e.parent)?.id, lineageNode(e.child)?.id]).toEqual([e.parent, e.child]);
  });

  it('has no cycle', () => {
    for (const n of LINEAGE_NODES) expect(fillChainOf(n.id).some((e) => e.parent === n.id)).toBe(false);
  });

  it('places every applied adapter and every shipped profile on an implemented node', () => {
    const ids = [
      ...Object.values(FAMILY_STACKS).flatMap((s) => Object.values(s)).filter((x): x is string => !!x),
      ...SHIPPED_PROFILES.map((p) => (p as { meta: { id: string } }).meta.id),
    ];
    for (const id of ids) expect([id, lineageNode(LINEAGE_OF_ADAPTER[id] ?? '')?.implemented]).toEqual([id, true]);
  });
});

describe('where a silent code looks', () => {
  it('a derived code looks to its mother first', () => {
    expect(fillChainOf('C101').map((e) => e.parent)).toEqual(['ASCE7', 'NEHRP']);
    expect(fillChainOf('C201').map((e) => e.parent)).toEqual(['ACI']);
    expect(fillChainOf('BSEC2').map((e) => e.parent)).toEqual(['EC2']);
  });

  it('a code drawn from two mothers looks to each for the part it took', () => {
    const chain = fillChainOf('BNBC');
    expect(chain.map((e) => `${e.parent}:${e.label}`).slice(0, 2).sort()).toEqual(['ASCE7:7-05', 'EN:EN 1998 spectrum']);
  });

  it('a code that only resembles another takes nothing from it', () => {
    expect(fillChainOf('TS500')).toEqual([]);
    expect(fillChainOf('NBR')).toEqual([]);
  });
});

describe('a family that is not CIRSOC never falls back to CIRSOC 101', () => {
  const hooks = ['occupancies', 'roofOccupancies', 'partition', 'partitionInput', 'roofLive'] as const;
  for (const [family, stack] of Object.entries(FAMILY_STACKS)) {
    if (family === 'cirsoc' || !stack.loads) continue;
    it(`${family} gives every rule whose absence means CIRSOC 101's`, () => {
      const m = loadCodeFor(stack.loads) as unknown as Record<string, unknown>;
      expect(hooks.filter((h) => m[h] === undefined)).toEqual([]);
    });
  }
});

describe('the copy the formal checks read', () => {
  it('is the registry itself: research/papers/building-codes/stabileo-sources/lineage.ts (make sync.building-codes)', () => {
    const copy = readFileSync(fileURLToPath(new URL('../../../../../research/papers/building-codes/stabileo-sources/lineage.ts', import.meta.url)), 'utf8');
    const own = readFileSync(fileURLToPath(new URL('../lineage.ts', import.meta.url)), 'utf8');
    expect(copy).toBe(own);
  });
});
