/** A member that holds a beam's end: from the node to its face toward the span, and to its far face where the member stands off the node, m. */
export interface HeldEnd { half: number; outer?: number }

export const outerOf = (e: HeldEnd): number => e.outer ?? e.half;

/** The holding member's whole extent along the beam, m. */
export const extentOf = (e: HeldEnd): number => e.half + outerOf(e);

/** Whether something with a size of its own holds the end: its near face may stand on the node, with `half` at 0. */
export const holds = (e: HeldEnd): boolean => extentOf(e) > 0;

/** Whether a member `half` either side of its axis, standing `shift` m into the span from the beam's axis end, is there to receive the beam: past the node by more than its own half, it leaves a gap no bar anchors across. */
export const meets = (half: number, shift: number): boolean => half + shift > -1e-5;

export interface Supports { supportWidths: readonly number[]; supportFaces?: ReadonlyArray<readonly [number, number]> }

/** How far support `j` of a line reaches before and after its axis, m. */
export const facesAt = (line: Supports, j: number): readonly [number, number] => line.supportFaces?.[j] ?? [(line.supportWidths[j] ?? 0) / 2, (line.supportWidths[j] ?? 0) / 2];
