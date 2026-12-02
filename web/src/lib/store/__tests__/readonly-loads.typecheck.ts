import type { modelStore, Load } from '../model.svelte';
import type { ModelData } from '../../engine/solver-service';

type Assert<T extends true> = T;
type Refuses<T, U> = T extends U ? false : true;
type Same<T, U> = [T] extends [U] ? ([U] extends [T] ? true : false) : false;

export const storeHandsOutReadonlyList: Assert<Same<typeof modelStore.loads, readonly Load[]>> = true;
export const storeListIsNotMutable: Assert<Refuses<typeof modelStore.loads, Load[]>> = true;
export const modelDataListIsNotMutable: Assert<Refuses<ModelData['loads'], Load[]>> = true;

export function editsInPlace(store: typeof modelStore, load: Load): void {
  // @ts-expect-error
  store.loads.push(load);
  // @ts-expect-error
  store.loads.splice(0, 1);
  // @ts-expect-error
  store.loads[0] = load;
}

export function retargetsInPlace(load: Load): void {
  const d = load.data;
  if (load.type === 'surface3d' || load.type === 'thermalQuad3d') {
    const s = load.data;
    // @ts-expect-error
    s.quadId = 2;
    // @ts-expect-error
    s.on = 'plate';
  }
  if (load.type === 'nodal3d' || load.type === 'nodal' || load.type === 'displacement3d') {
    const n = load.data;
    // @ts-expect-error
    n.nodeId = 2;
  }
  if (load.type === 'distributed3d' || load.type === 'pointOnElement3d' || load.type === 'prestress3d' ||
    load.type === 'distributed' || load.type === 'pointOnElement' || load.type === 'thermal') {
    const m = load.data;
    // @ts-expect-error
    m.elementId = 2;
  }
  // @ts-expect-error
  load.data = d;
  // @ts-expect-error
  load.type = 'nodal';
}
