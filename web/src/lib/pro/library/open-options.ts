export type OpenLoads = 'full' | 'essential' | 'none';

let next: OpenLoads = 'full';

export const openOptions = {
  set(loads: OpenLoads): void { next = loads; },
  take(): OpenLoads { const loads = next; next = 'full'; return loads; },
};
