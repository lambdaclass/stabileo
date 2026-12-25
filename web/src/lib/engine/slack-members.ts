import type { AnalysisResults3D, SolverInput3D } from './types-3d';

const RESIDUAL_AREA = 1e-6;
const UNBALANCED = 1e-4;

export const isMechanismError = (e: unknown): boolean => e instanceof Error && /mechanism|singular stiffness/i.test(e.message);

/**
 * The input with its slack members left in at a millionth of their area. A panel whose two
 * diagonals went slack at once has nothing to say how it would move, and either diagonal takes hold
 * as soon as it does: this is what lets the loop find which. Read the answer with `slackHoldsLoad`.
 */
export function withSlackSoftened(input: SolverInput3D, slack: ReadonlySet<number>): SolverInput3D {
  const sections = new Map(input.sections);
  const softOf = new Map<number, number>();
  let next = Math.max(0, ...sections.keys()) + 1;
  const elements = new Map(input.elements);
  for (const id of slack) {
    const e = elements.get(id);
    const own = e && sections.get(e.sectionId);
    if (!e || !own) continue;
    let soft = softOf.get(e.sectionId);
    if (soft === undefined) {
      soft = next++;
      softOf.set(e.sectionId, soft);
      sections.set(soft, { ...own, id: soft, a: own.a * RESIDUAL_AREA });
    }
    elements.set(id, { ...e, sectionId: soft });
  }
  return {
    ...input, sections, elements, supports: new Map(input.supports),
    loads: input.loads.filter((l) => { const id = (l.data as { elementId?: number }).elementId; return id === undefined || !slack.has(id); }),
  };
}

/** Whether the structure needs its slack members to stand: then it is a mechanism under this load, not a panel with nothing to carry. */
export function slackHoldsLoad(results: AnalysisResults3D, slack: ReadonlySet<number>): boolean {
  let held = 0, most = 0;
  for (const f of results.elementForces) {
    const n = Math.max(Math.abs(f.nStart), Math.abs(f.nEnd));
    if (slack.has(f.elementId)) held = Math.max(held, n);
    else most = Math.max(most, n);
  }
  return !(held <= UNBALANCED * most);
}

export const withoutRowsOf = (results: AnalysisResults3D, slack: ReadonlySet<number>): AnalysisResults3D =>
  ({ ...results, elementForces: results.elementForces.filter((f) => !slack.has(f.elementId)) });
