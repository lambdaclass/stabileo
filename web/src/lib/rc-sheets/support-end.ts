/** A member that holds a beam's end: from the node to its face toward the span, and to its far face where the member stands off the node, m. */
export interface HeldEnd { half: number; outer?: number }

export const outerOf = (e: HeldEnd): number => e.outer ?? e.half;

/** The holding member's whole extent along the beam, m. */
export const extentOf = (e: HeldEnd): number => e.half + outerOf(e);

export interface Supports { supportWidths: readonly number[]; supportFaces?: ReadonlyArray<readonly [number, number]> }

/** How far support `j` of a line reaches before and after its axis, m. */
export const facesAt = (line: Supports, j: number): readonly [number, number] => line.supportFaces?.[j] ?? [(line.supportWidths[j] ?? 0) / 2, (line.supportWidths[j] ?? 0) / 2];
