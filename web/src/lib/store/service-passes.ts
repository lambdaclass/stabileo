import type { OpeningEntry } from '../model/special-elements';

type P2 = { x: number; y: number };
/** The openings that what runs through the building asks of its structure, as its checks read them. */
export interface ServicePasses { beams: () => readonly OpeningEntry[]; /** Outlines in plan through the slabs whose nodes are at `z`. */ slabs: (z: number) => readonly P2[][] }

let owned: ServicePasses | null = null;
export const ownPasses = (p: ServicePasses): void => { owned = p; };
export const beamPasses = (): readonly OpeningEntry[] => owned?.beams() ?? [];
export const slabPasses = (z: number): readonly P2[][] => owned?.slabs(z) ?? [];
