/** Whether the 3D view draws every storey's template, or only the active storey's (the default). */
let all = $state(false);
export const underlayView = {
  get all() { return all; },
  set all(v: boolean) { all = v; },
};
