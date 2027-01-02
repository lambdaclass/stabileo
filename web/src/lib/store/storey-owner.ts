let owner: ((levelId: string, height: number) => boolean) | null = null;
/** Hands a storey's height to one owner, whoever changes it: in a building the levels do not move alone (`building/storey-height.ts`). */
export const ownStoreyHeights = (set: (levelId: string, height: number) => boolean): void => { owner = set; };
/** Whether the owner took the change; if not, the levels are the caller's to move. */
export const storeyHeightOwned = (levelId: string, height: number): boolean => owner?.(levelId, height) ?? false;
