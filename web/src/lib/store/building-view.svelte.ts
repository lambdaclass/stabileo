/**
 * How the building is shown, kept for the next visit: stairs with their steps or as plain ramps.
 * A ramp keeps its landings where they are; only the steps go.
 */
const KEY = 'stabileo-building-view';

function load(): { stairs: 'steps' | 'ramp' } {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { stairs?: string }; return { stairs: v.stairs === 'ramp' ? 'ramp' : 'steps' }; } catch { return { stairs: 'steps' }; }
}

const state = $state(load());

export const buildingView = {
  get stairs() { return state.stairs; },
  set stairs(v: 'steps' | 'ramp') { state.stairs = v; try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* not kept */ } },
};
