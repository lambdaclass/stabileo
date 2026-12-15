import type { modelStore, Load } from '../model.svelte';
import type { ModelData } from '../../engine/solver-service';
import type { Constraint3D } from '../../engine/types-3d';
import type { batchedList } from '../batched-list.svelte';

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

type ReadonlyKey<T, K extends keyof T> =
  (<U>() => U extends Pick<T, K> ? 1 : 2) extends (<U>() => U extends Readonly<Pick<T, K>> ? 1 : 2) ? true : false;
type Variant<K extends Load['type']> = Extract<Load, { type: K }>;
type Data<K extends Load['type']> = Variant<K>['data'];

export const variantsKeepTheirKind: [
  Assert<ReadonlyKey<Variant<'nodal'>, 'type'>>, Assert<ReadonlyKey<Variant<'nodal'>, 'data'>>,
  Assert<ReadonlyKey<Variant<'distributed'>, 'type'>>, Assert<ReadonlyKey<Variant<'distributed'>, 'data'>>,
  Assert<ReadonlyKey<Variant<'pointOnElement'>, 'type'>>, Assert<ReadonlyKey<Variant<'pointOnElement'>, 'data'>>,
  Assert<ReadonlyKey<Variant<'thermal'>, 'type'>>, Assert<ReadonlyKey<Variant<'thermal'>, 'data'>>,
  Assert<ReadonlyKey<Variant<'nodal3d'>, 'type'>>, Assert<ReadonlyKey<Variant<'nodal3d'>, 'data'>>,
  Assert<ReadonlyKey<Variant<'distributed3d'>, 'type'>>, Assert<ReadonlyKey<Variant<'distributed3d'>, 'data'>>,
  Assert<ReadonlyKey<Variant<'pointOnElement3d'>, 'type'>>, Assert<ReadonlyKey<Variant<'pointOnElement3d'>, 'data'>>,
  Assert<ReadonlyKey<Variant<'surface3d'>, 'type'>>, Assert<ReadonlyKey<Variant<'surface3d'>, 'data'>>,
  Assert<ReadonlyKey<Variant<'thermalQuad3d'>, 'type'>>, Assert<ReadonlyKey<Variant<'thermalQuad3d'>, 'data'>>,
  Assert<ReadonlyKey<Variant<'prestress3d'>, 'type'>>, Assert<ReadonlyKey<Variant<'prestress3d'>, 'data'>>,
  Assert<ReadonlyKey<Variant<'displacement3d'>, 'type'>>, Assert<ReadonlyKey<Variant<'displacement3d'>, 'data'>>,
] = [true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true];

export const variantsKeepTheirTarget: [
  Assert<ReadonlyKey<Data<'nodal'>, 'nodeId'>>,
  Assert<ReadonlyKey<Data<'distributed'>, 'elementId'>>,
  Assert<ReadonlyKey<Data<'pointOnElement'>, 'elementId'>>,
  Assert<ReadonlyKey<Data<'thermal'>, 'elementId'>>,
  Assert<ReadonlyKey<Data<'nodal3d'>, 'nodeId'>>,
  Assert<ReadonlyKey<Data<'distributed3d'>, 'elementId'>>,
  Assert<ReadonlyKey<Data<'pointOnElement3d'>, 'elementId'>>,
  Assert<ReadonlyKey<Data<'surface3d'>, 'quadId'>>,
  Assert<ReadonlyKey<Data<'surface3d'>, 'on'>>,
  Assert<ReadonlyKey<Data<'thermalQuad3d'>, 'quadId'>>,
  Assert<ReadonlyKey<Data<'thermalQuad3d'>, 'on'>>,
  Assert<ReadonlyKey<Data<'prestress3d'>, 'elementId'>>,
  Assert<ReadonlyKey<Data<'displacement3d'>, 'nodeId'>>,
] = [true, true, true, true, true, true, true, true, true, true, true, true, true];

export const liveLoadsAreNotMutable: Assert<Refuses<typeof modelStore.model.loads, Load[]>> = true;
export const liveLinksAreNotMutable: Assert<Refuses<typeof modelStore.model.constraints, Constraint3D[]>> = true;
export const batchedValueIsNotMutable: Assert<Refuses<ReturnType<typeof batchedList<Load>>['value'], Load[]>> = true;

export function editsLiveListsInPlace(store: typeof modelStore, load: Load, link: Constraint3D): void {
  // @ts-expect-error
  store.model.loads.push(load);
  // @ts-expect-error
  store.model.loads[0] = load;
  // @ts-expect-error
  store.model.constraints.splice(0, 1);
  // @ts-expect-error
  store.model.constraints[0] = link;
  // @ts-expect-error
  store.constraints[0] = link;
}
