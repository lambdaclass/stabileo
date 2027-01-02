<script lang="ts">
  import { modelStore } from '../../lib/store';
  import { t } from '../../lib/i18n';
  import InfoTip from '../InfoTip.svelte';
  import { seatMembers } from '../../lib/store/member-seats';
  import { fmtQ } from '../../lib/store/display-units.svelte';
  import { userVec } from '../../lib/axes/display';

  let { ids, disabled = false, chosen = $bindable('') }: { ids: number[]; disabled?: boolean; chosen?: string } = $props();

  type Toward = [number, number, number];
  const SIDES: Record<string, Toward> = { over: [0, 0, 1], under: [0, 0, -1], 'x+': [1, 0, 0], 'x-': [-1, 0, 0], 'y+': [0, 1, 0], 'y-': [0, -1, 0] };
  const axisOf = (v: Toward): string => userVec(...v).map((c, k) => (Math.abs(c) > 0.5 ? `${c > 0 ? '+' : '−'}${'XYZ'[k]}` : '')).join('');
  const frames = $derived(ids.flatMap((id) => { const e = modelStore.elements.get(id); return e?.type === 'frame' ? [e] : []; }));
  const sideOf = (e: (typeof frames)[number]): string => {
    if (!e.seat) return e.offset ? 'values' : 'nodes';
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

  function pick(side: string) {
    byHand = side === 'values';
    if (side === 'nodes') seatMembers(ids, null);
    else if (SIDES[side]) seatMembers(ids, SIDES[side]);
  }
</script>

{#if frames.length}
  <label class="pk-row" data-testid="member-seat">{t('seat.position')}<InfoTip text={t('seat.hint')} />
    <select value={chosen} {disabled} onchange={(e) => pick(e.currentTarget.value)} data-testid="member-seat-side">
      {#if chosen === '' || chosen === 'turned'}<option value={chosen}>{chosen ? t('seat.turned') : t('behaviour.mixed')}</option>{/if}
      <option value="nodes">{t('seat.nodes')}</option>
      <option value="over">{t('seat.over')}</option>
      <option value="under">{t('seat.under')}</option>
      {#each ['x+', 'x-', 'y+', 'y-'] as side}<option value={side}>{t('seat.side').replace('{axis}', axisOf(SIDES[side]!))}</option>{/each}
      <option value="values">{t('seat.values')}</option>
    </select>
  </label>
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
