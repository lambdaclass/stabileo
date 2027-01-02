<script lang="ts">
  import { modelStore } from '../../lib/store';
  import { t } from '../../lib/i18n';
  import InfoTip from '../InfoTip.svelte';
  import { nearOffsets, seatMembers } from '../../lib/store/member-seats';
  import { horizontal, placeMembers } from '../../lib/store/member-positions';
  import { levelSlabs, slabOver, at } from '../../lib/store/level-slabs';
  import { sheetPlacement } from '../../lib/store/sheet-placement';
  import { faceShifts } from '../../lib/model/member-seat';
  import { BEAM_LEVELS, type BeamLevel } from '../../lib/model/element-3d-metadata';
  import { fmtQ } from '../../lib/store/display-units.svelte';
  import { userVec } from '../../lib/axes/display';

  let { ids, disabled = false, chosen = $bindable('') }: { ids: number[]; disabled?: boolean; chosen?: string } = $props();

  type Toward = [number, number, number];
  const SIDES: Record<string, Toward> = { over: [0, 0, 1], under: [0, 0, -1], 'x+': [1, 0, 0], 'x-': [-1, 0, 0], 'y+': [0, 1, 0], 'y-': [0, -1, 0] };
  const axisOf = (v: Toward): string => userVec(...v).map((c, k) => (Math.abs(c) > 0.5 ? `${c > 0 ? '+' : '−'}${'XYZ'[k]}` : '')).join('');
  const frames = $derived(ids.flatMap((id) => { const e = modelStore.elements.get(id); return e?.type === 'frame' ? [e] : []; }));
  const project = $derived(sheetPlacement?.placementData() ?? {});
  const slabs = $derived.by(() => { void modelStore.modelVersion; return levelSlabs(); });
  /** Whether a member stands where the project's own placement puts it. */
  function byProject(e: (typeof frames)[number]): boolean {
    if ((!project.reference && !project.edges) || !horizontal(e) || (e.offset && e.offset.frame !== 'global')) return false;
    const stand = sheetPlacement!.projectStand(e, slabs);
    const end = (k: 'i' | 'j') => { const [x, y] = stand?.d?.[k] ?? [0, 0]; return { x, y, z: stand?.z?.[k] ?? 0 }; };
    return !!stand && nearOffsets(e.offset, { frame: 'global', i: end('i'), j: end('j') });
  }
  const sideOf = (e: (typeof frames)[number]): string => {
    if (!e.seat) return (e.place && horizontal(e)) || byProject(e) ? 'placed' : e.offset ? 'values' : 'nodes';
    const size = Math.hypot(...e.seat.toward), at = e.seat.toward;
    return Object.keys(SIDES).find((k) => SIDES[k]!.every((c, n) => Math.abs(c - at[n]! / size) < 1e-6)) ?? 'turned';
  };
  const held = $derived([...new Set(frames.map(sideOf))]);
  let byHand = $state(false);
  $effect(() => { void ids; byHand = false; });
  $effect(() => { chosen = byHand ? 'values' : held.length === 1 ? held[0]! : ''; });

  const one = $derived(frames.length === 1 ? frames[0] : undefined);
  const distance = (v: { x: number; y: number; z: number } | undefined): number => (v ? Math.hypot(v.x, v.y, v.z) : 0);
  const loose = $derived(frames.filter((e) => e.seat && !e.offset).length);

  const level = $derived(frames.filter(horizontal));
  const shared = <T,>(read: (e: (typeof frames)[number]) => T): T | undefined => { const all = [...new Set(level.map(read))]; return all.length === 1 ? all[0] : undefined; };
  const height = $derived(shared((e) => e.place?.level ?? ''));
  const faceOf = (e: (typeof frames)[number]): string => {
    const f = e.place?.face;
    return f ? Object.keys(SIDES).find((k) => SIDES[k]!.every((c, n) => Math.abs(c - f[n]! / Math.hypot(...f)) < 1e-6)) ?? 'turned' : '';
  };
  const plan = $derived(shared(faceOf));
  /** The sides a beam has: the ones its line does not run along. */
  const faces = $derived(['x+', 'x-', 'y+', 'y-'].filter((k) => level.some((e) => {
    const a = at(e.nodeI)!, b = at(e.nodeJ)!, L = Math.hypot(b.x - a.x, b.y - a.y);
    return Math.abs((SIDES[k]![0] * (b.y - a.y) - SIDES[k]![1] * (b.x - a.x)) / L) >= 0.5;
  })));
  const placed = $derived(one?.place && horizontal(one) ? one : undefined);
  const noSlab = $derived(!!placed?.place?.level && !slabOver(slabs, at(placed.nodeI)!, at(placed.nodeJ)!));
  const noColumn = $derived(!!placed?.place?.face && !faceShifts(modelStore.model).get(placed.id));
  const mid = $derived.by(() => { const { i, j } = placed?.offset ?? {}; return { rise: ((i?.z ?? 0) + (j?.z ?? 0)) / 2, across: Math.hypot((i?.x ?? 0) + (j?.x ?? 0), (i?.y ?? 0) + (j?.y ?? 0)) / 2 }; });

  function pick(side: string) {
    byHand = side === 'values';
    if (side === 'placed') placeMembers(ids, { level: 'flush' });
    if (side === 'nodes') seatMembers(ids, null);
    else if (SIDES[side]) seatMembers(ids, SIDES[side]);
  }
</script>

{#if frames.length}
  <label class="pk-row" data-testid="member-seat">{t('seat.position')}<InfoTip text={t('seat.hint')} />
    <select value={chosen} {disabled} onchange={(e) => pick(e.currentTarget.value)} data-testid="member-seat-side">
      {#if chosen === '' || chosen === 'turned'}<option value={chosen}>{chosen ? t('seat.turned') : t('behaviour.mixed')}</option>{/if}
      <option value="nodes">{t('seat.nodes')}</option>
      {#if level.length}<option value="placed">{t('seat.placed')}</option>{/if}
      <option value="over">{t('seat.over')}</option>
      <option value="under">{t('seat.under')}</option>
      {#each ['x+', 'x-', 'y+', 'y-'] as side}<option value={side}>{t('seat.side').replace('{axis}', axisOf(SIDES[side]!))}</option>{/each}
      <option value="values">{t('seat.values')}</option>
    </select>
  </label>
  {#if chosen === 'placed'}
    <label class="pk-row">{t('place.level')}<InfoTip text={t('place.levelHint')} />
      <select value={height ?? 'mixed'} {disabled} onchange={(e) => placeMembers(ids, { level: (e.currentTarget.value || null) as BeamLevel | null })} data-testid="member-place-level">
        {#if height === undefined}<option value="mixed" disabled>{t('behaviour.mixed')}</option>{/if}
        <option value="">{project.reference ? t('place.project') : t('seat.nodes')}</option>
        {#each BEAM_LEVELS as k}<option value={k}>{t(`place.${k}`)}</option>{/each}
      </select>
    </label>
    <label class="pk-row">{t('place.plan')}<InfoTip text={t('place.planHint')} />
      <select value={plan ?? 'mixed'} {disabled} onchange={(e) => placeMembers(ids, { face: SIDES[e.currentTarget.value] ?? null })} data-testid="member-place-face">
        {#if plan === undefined}<option value="mixed" disabled>{t('behaviour.mixed')}</option>{/if}
        {#if plan === 'turned'}<option value="turned">{t('seat.turned')}</option>{/if}
        <option value="">{project.edges ? t('place.project') : t('place.axis')}</option>
        {#each faces as side}<option value={side}>{t('place.face').replace('{axis}', axisOf(SIDES[side]!))}</option>{/each}
      </select>
    </label>
    {#if placed}<p class="ms-note" data-testid="member-place-at">{t('place.at').replace('{z}', fmtQ(mid.rise, 'length')).replace('{p}', fmtQ(mid.across, 'length'))}</p>{/if}
    {#if noSlab}<p class="ms-note warn" data-testid="member-place-no-slab">{t('place.noSlab')}</p>{/if}
    {#if noColumn}<p class="ms-note warn" data-testid="member-place-no-column">{t('place.noColumn')}</p>{/if}
  {/if}
  {#if one?.seat && one.offset}
    <p class="ms-note" data-testid="member-seat-distance">{t('seat.distance').replace('{i}', fmtQ(distance(one.offset.i), 'length')).replace('{j}', fmtQ(distance(one.offset.j), 'length'))}</p>
  {:else if loose}
    <p class="ms-note warn" data-testid="member-seat-loose">{t('seat.loose').replace('{n}', String(loose))}</p>
  {/if}
{/if}

<style>
  .ms-note { margin: 0; font-size: 0.66rem; color: var(--st-text-3); }
  .ms-note.warn { color: var(--st-warn); }
</style>
