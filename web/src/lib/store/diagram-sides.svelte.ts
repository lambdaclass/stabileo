import type { Diagram3DKind } from '../engine/diagrams-3d';

const KEY = 'stabileo-diagram-sides';
const SPACE_DIAGRAMS: readonly Diagram3DKind[] = ['axial', 'shearZ', 'momentY', 'shearY', 'momentZ', 'torsion'];
const PLANE_DIAGRAMS = ['axial', 'shear', 'moment'] as const;

/** A plane's M and V are the space's My and Vz: inverting one inverts it in both workspaces. */
const SPACE_KIND: Readonly<Record<string, Diagram3DKind>> = {
  moment: 'momentY', shear: 'shearZ', ...Object.fromEntries(SPACE_DIAGRAMS.map((k) => [k, k])),
};

export type SidedDiagram = Diagram3DKind | (typeof PLANE_DIAGRAMS)[number];

interface Kept { towardLocal: boolean; inverted: Diagram3DKind[] }

function stored(): Kept {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Kept> | null;
    const inverted: unknown[] = Array.isArray(kept?.inverted) ? kept.inverted : [];
    return { towardLocal: kept?.towardLocal === true, inverted: SPACE_DIAGRAMS.filter((k) => inverted.includes(k)) };
  } catch {
    return { towardLocal: false, inverted: [] };
  }
}

const kept = stored();
let towardLocal = $state(kept.towardLocal);
let inverted = $state.raw<readonly Diagram3DKind[]>(kept.inverted);

function keep(): void {
  try { localStorage.setItem(KEY, JSON.stringify({ towardLocal, inverted })); } catch { /* private mode */ }
}

export const hasSide = (diagram: string): diagram is SidedDiagram => Object.hasOwn(SPACE_KIND, diagram);
export const sidedDiagrams = (is3D: boolean): readonly SidedDiagram[] => (is3D ? SPACE_DIAGRAMS : PLANE_DIAGRAMS);

/** Which side of its member each diagram is drawn on, kept in this browser. Values and signs never change. */
export const diagramSides = {
  get towardLocal(): boolean { return towardLocal; },
  set towardLocal(v: boolean) { towardLocal = v; keep(); },
  get inverted(): readonly Diagram3DKind[] { return inverted; },
  isInverted(diagram: string): boolean { return hasSide(diagram) && inverted.includes(SPACE_KIND[diagram]!); },
  setInverted(diagram: SidedDiagram, v: boolean): void {
    const kind = SPACE_KIND[diagram]!;
    inverted = SPACE_DIAGRAMS.filter((k) => (k === kind ? v : inverted.includes(k)));
    keep();
  },
};
