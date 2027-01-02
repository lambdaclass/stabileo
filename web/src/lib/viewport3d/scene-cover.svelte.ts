let covered = $state(false);
/** Whether a full screen stands in front of the 3D scene: nothing of it is drawn meanwhile, and it is drawn once when it is seen again. */
export const sceneCover = { get on(): boolean { return covered; }, set on(v: boolean) { covered = v; } };
