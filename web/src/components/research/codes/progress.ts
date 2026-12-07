import { LEAN_TREE, REPO_URL } from './data';
import { ADDING_A_CODE, OPEN_PROBLEMS_URL, VERIFY_URL } from './hub';

export const RELEASE_NOTES = [`${REPO_URL}/blob/main/research/papers/CHANGELOG.md`, `${REPO_URL}/blob/main/research/papers/codecheck/CHANGELOG.md`] as const;

export type Layer = 0 | 1 | 2 | 3;
export type LibraryId =
  | 'FrictionalDuality' | 'GeomechanicsLimit' | 'CertifiedTrussOpt' | 'TensegrityCables' | 'RareGapBuckling' | 'ContinuumFEM' | 'UnifiedContinuum'
  | 'RockingOverturning' | 'FrictionIsolator' | 'NoPreviewIsolation' | 'SpectralLoadCapacity' | 'SeismicJointSeparation' | 'BiaxialTorsion'
  | 'NonlinearPounding' | 'BiaxialCollapse' | 'FirstYieldCollapseClock' | 'StochasticFragility' | 'CodeContradictions' | 'BuildingCodes';

export type Library = { id: LibraryId; layer: 1 | 2 | 3; declarations: number; released: string };

export const LIBRARIES: readonly Library[] = [
  { id: 'FrictionalDuality', layer: 1, declarations: 149, released: '2026-11-28' },
  { id: 'GeomechanicsLimit', layer: 1, declarations: 82, released: '2026-11-28' },
  { id: 'CertifiedTrussOpt', layer: 1, declarations: 41, released: '2026-11-28' },
  { id: 'TensegrityCables', layer: 1, declarations: 53, released: '2026-11-28' },
  { id: 'RareGapBuckling', layer: 1, declarations: 58, released: '2026-12-02' },
  { id: 'ContinuumFEM', layer: 1, declarations: 213, released: '2026-11-28' },
  { id: 'UnifiedContinuum', layer: 1, declarations: 270, released: '2026-12-05' },
  { id: 'RockingOverturning', layer: 2, declarations: 116, released: '2026-11-28' },
  { id: 'FrictionIsolator', layer: 2, declarations: 135, released: '2026-11-28' },
  { id: 'NoPreviewIsolation', layer: 2, declarations: 79, released: '2026-12-02' },
  { id: 'SpectralLoadCapacity', layer: 2, declarations: 41, released: '2026-12-02' },
  { id: 'SeismicJointSeparation', layer: 2, declarations: 128, released: '2026-12-03' },
  { id: 'BiaxialTorsion', layer: 2, declarations: 49, released: '2026-12-03' },
  { id: 'NonlinearPounding', layer: 2, declarations: 62, released: '2026-12-04' },
  { id: 'BiaxialCollapse', layer: 2, declarations: 8, released: '2026-12-05' },
  { id: 'FirstYieldCollapseClock', layer: 2, declarations: 21, released: '2026-12-05' },
  { id: 'StochasticFragility', layer: 2, declarations: 39, released: '2026-11-28' },
  { id: 'CodeContradictions', layer: 3, declarations: 61, released: '2026-11-29' },
  { id: 'BuildingCodes', layer: 3, declarations: 71, released: '2026-11-30' },
];

export const CERTIFY = { declarations: 184, href: `${REPO_URL}/tree/main/verify/Certify` } as const;
export const MATHLIB_URL = 'https://github.com/leanprover-community/mathlib4/tree/v4.34.1';
export const libraryUrl = (id: LibraryId) => `${LEAN_TREE}/${id}`;

export type FrontierId = 'codes' | 'problems' | 'shells';
export const FRONTIER: readonly { id: FrontierId; href: string }[] = [
  { id: 'codes', href: ADDING_A_CODE },
  { id: 'problems', href: OPEN_PROBLEMS_URL },
  { id: 'shells', href: VERIFY_URL },
];

export const IMPORTS: readonly [LibraryId, LibraryId][] = [['GeomechanicsLimit', 'FrictionalDuality']];

export type ReleaseId = 'v4' | 'codecheck' | 'lineage' | 'v6' | 'v7' | 'v8' | 'v82' | 'structlean';
export const RELEASES: readonly { id: ReleaseId; date: string }[] = [
  { id: 'v4', date: '2026-11-28' },
  { id: 'codecheck', date: '2026-11-29' },
  { id: 'lineage', date: '2026-11-30' },
  { id: 'v6', date: '2026-12-02' },
  { id: 'v7', date: '2026-12-03' },
  { id: 'v8', date: '2026-12-04' },
  { id: 'v82', date: '2026-12-05' },
  { id: 'structlean', date: '2026-12-06' },
];

export type FindingSource = { id: string; date: string; findings: number; repeats?: number; solver?: number };

export const FINDING_SOURCES: readonly FindingSource[] = [
  { id: 'cirsoc301', date: '2026-11-29', findings: 18 },
  { id: 'cirsoc201_aci318', date: '2026-11-29', findings: 2 },
  { id: 'axioms', date: '2026-11-30', findings: 12, repeats: 1 },
  { id: 'cirsoc103_i', date: '2026-12-04', findings: 14 },
  { id: 'aisc360_22', date: '2026-12-04', findings: 4, repeats: 1 },
  { id: 'opensees', date: '2026-12-04', findings: 0, solver: 1 },
  { id: 'aci318_19_shear', date: '2026-12-05', findings: 8 },
  { id: 'eurocode3', date: '2026-12-05', findings: 8 },
  { id: 'eurocode8', date: '2026-12-05', findings: 3 },
];

export type Step = { id: ReleaseId; date: string; declarations: number; libraries: number; added: LibraryId[]; findings: number; solver: number; delta: number; deltaFindings: number };

export function steps(): Step[] {
  let declarations = 0;
  let libraries = 0;
  let findings = 0;
  let solver = 0;
  return RELEASES.map(({ id, date }) => {
    const added = LIBRARIES.filter((l) => l.released === date);
    const delta = added.reduce((n, l) => n + l.declarations, 0);
    const sources = FINDING_SOURCES.filter((s) => s.date === date);
    const deltaFindings = sources.reduce((n, s) => n + s.findings - (s.repeats ?? 0), 0);
    declarations += delta;
    libraries += added.length;
    findings += deltaFindings;
    solver += sources.reduce((n, s) => n + (s.solver ?? 0), 0);
    return { id, date, declarations, libraries, added: added.map((l) => l.id), findings, solver, delta, deltaFindings };
  });
}
