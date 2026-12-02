import type { Workspace } from './workspace-switch';

let locked = $state(false);
let asking = $state<Workspace | null>(null);

/** A tab held in its mode: switching asks first, and answering yes unlocks it. */
export const modeLock = {
  get locked(): boolean { return locked; },
  set locked(v: boolean) { locked = v; if (!v) asking = null; },
  get asking(): Workspace | null { return asking; },
  ask(target: Workspace): void { asking = target; },
  cancel(): void { asking = null; },
};
