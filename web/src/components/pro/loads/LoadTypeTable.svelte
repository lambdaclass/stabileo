<script lang="ts">
  import { modelStore, uiStore } from '../../../lib/store';
  import { t, tp } from '../../../lib/i18n';
  import { caseNameShown } from '../../../lib/axes/case-names';
  import { decimalOrKeep } from '../../../lib/utils/numeric-input';
  import { plainNumber, type Quantity } from '../../../lib/utils/units';
  import { fmtQ, unitQ } from '../../../lib/store/display-units.svelte';
  import QuantityInput from './QuantityInput.svelte';
  import LazySelect from '../../tables/LazySelect.svelte';
  import { moveLoadsToCase, removeLoads } from '../../../lib/store/load-ops';
  import { loadedLength } from '../../../lib/model/loads/load-stretch';
  import type { Load, SurfaceLoad3D } from '../../../lib/store/model.svelte';
  import { shellText, surfaceValueText, surfaceHowText } from '../../../lib/model/loads/surface-load-text';
  import { definitionName, type DefinitionModel } from '../../../lib/model/loads/floor-definitions';
  import { userVec } from '../../../lib/axes/display';
  import { userSlot } from '../../../lib/axes/typed-frame';
  import type { LoadListKind } from '../../../lib/model/loads/load-list';

  interface Props {
    kind: LoadListKind;
    loads: readonly Load[];
    showCase: boolean;
    selected: ReadonlySet<number>;
    onpick: (id: number, e: MouseEvent) => void;
  }
  let { kind, loads, showCase, selected, onpick }: Props = $props();

  const cases = $derived(modelStore.model.loadCases);
  const defOf = (l: Load) => (l.data as { fromDef?: number }).fromDef;
  const defName = (def: number) => definitionName(modelStore.model as unknown as DefinitionModel, def);
  const fmt = (n: number | undefined, k = 1) => plainNumber((n ?? 0) * k, 6);
  /** Bumped when the store refuses an edit, so the refused cell reads the stored value again. */
  let redraw = $state(0);

  function refused(id: number) {
    const elementId = (modelStore.loads.find((l) => l.data.id === id)?.data as { elementId?: number } | undefined)?.elementId;
    if (elementId !== undefined) uiStore.toast(tp('loadTables.placeRefused', { L: plainNumber(loadedLength(modelStore.model as never, elementId), 3) }), 'error');
  }
  function setNum(el: HTMLInputElement, id: number, key: string, previous: number | undefined, k = 1) {
    const prev = (previous ?? 0) * k;
    const v = decimalOrKeep(el.value, prev);
    el.value = plainNumber(v, 6);
    if (v !== prev && !modelStore.updateLoad(id, { [key]: v / k })) { el.value = plainNumber(prev, 6); refused(id); }
  }
  function setSI(id: number, key: string, previous: number | undefined, si: number) {
    if (si !== (previous ?? 0) && !modelStore.updateLoad(id, { [key]: si })) { refused(id); redraw++; }
  }
  /** Empty is the member's end; a stretch that would not go forward on the member changes nothing. */
  function setEnd(id: number, key: 'a' | 'b', elementId: number, si: number | null) {
    const v = si ?? (key === 'a' ? 0 : loadedLength(modelStore.model as never, elementId));
    if (!modelStore.updateLoad(id, { [key]: v })) { refused(id); redraw++; }
  }
  function slotKey(keys: readonly string[], i: number, global: boolean, moment = false) {
    if (!global) return { key: keys[i]!, value: (v: number) => v };
    const s = userSlot(i, moment);
    return { key: keys[s.k]!, value: s.value };
  }
  function del(l: Load) {
    removeLoads([l.data.id]);
    uiStore.deleteSelectedLoad(l.data.id);
  }
  const caseOf = (l: Load) => (l.data as { caseId?: number }).caseId ?? 1;
  const caseLabel = (l: Load) => { const c = cases.find((x) => x.id === caseOf(l)); return c ? caseNameShown(c) : '—'; };
  const frameOf = (l: Load) => ((l.data as { frame?: string }).frame ?? 'local');
  const d = (l: Load) => l.data as unknown as Record<string, number | undefined>;
</script>

{#snippet head(extra: string[])}
  <thead><tr>
    <th class="col-check"></th><th class="col-id">#</th>
    {#if showCase}<th>{t('loadTables.case')}</th>{/if}
    {#each extra as h (h)}<th>{h}</th>{/each}
    <th></th>
  </tr></thead>
{/snippet}

{#snippet lead(l: Load)}
  <td class="col-check"><input type="checkbox" checked={selected.has(l.data.id)} onclick={(e) => { e.stopPropagation(); onpick(l.data.id, e); }} aria-label={`#${l.data.id}`} /></td>
  <td class="col-id">{l.data.id}</td>
  {#if showCase}
    {#if defOf(l) !== undefined}<td class="col-case">{caseLabel(l)}</td>
    {:else}<td><select class="inp-cell inp-case" value={caseOf(l)} onclick={(e) => e.stopPropagation()} onchange={(e) => moveLoadsToCase([l.data.id], Number(e.currentTarget.value))} aria-label={t('loadTables.case')} data-testid="lt-case-cell">
      {#each cases as c (c.id)}<option value={c.id}>{c.type ? `${c.type} · ` : ''}{caseNameShown(c)}</option>{/each}
    </select></td>{/if}
  {/if}
{/snippet}

{#snippet tail(l: Load)}
  {@const def = defOf(l)}
  {#if def !== undefined}<td class="col-def" title={tp('loads.surface.fromDef', { name: defName(def) })}>⟲ {defName(def)}</td>
  {:else}<td><button class="del-btn" onclick={(e) => { e.stopPropagation(); del(l); }} aria-label={t('loadTables.delete')} title={t('loadTables.delete')}>×</button></td>{/if}
{/snippet}

{#snippet cell(l: Load, key: string, q: Quantity | 'permille')}
  {@const v = d(l)[key]}
  {#if q === 'permille'}
    {#if defOf(l) !== undefined}<td class="col-num">{fmt(v, 1000)}</td>
    {:else}<td class="col-num"><input class="inp-cell" value={fmt(v, 1000)} onclick={(e) => e.stopPropagation()} onchange={(e) => setNum(e.currentTarget, l.data.id, key, v, 1000)} /></td>{/if}
  {:else if defOf(l) !== undefined}<td class="col-num">{fmtQ(v ?? 0, q)}</td>
  {:else}{#key redraw}<td class="col-num"><QuantityInput value={v ?? 0} quantity={q} cls="inp-cell" showUnit={false} onchange={(si) => setSI(l.data.id, key, v, si)} /></td>{/key}{/if}
{/snippet}

{#snippet scell(l: Load, s: { key: string; value: (v: number) => number }, q: Quantity)}
  {@const v = d(l)[s.key]}
  {#if defOf(l) !== undefined}<td class="col-num">{fmtQ(s.value(v ?? 0), q)}</td>
  {:else}{#key redraw}<td class="col-num"><QuantityInput value={s.value(v ?? 0)} quantity={q} cls="inp-cell" showUnit={false} onchange={(si) => setSI(l.data.id, s.key, v, s.value(si))} /></td>{/key}{/if}
{/snippet}

{#snippet frameCell(l: Load, options: readonly string[])}
  {#if defOf(l) !== undefined}<td>{t(`loads.frame.${frameOf(l)}`)}</td>
  {:else}<td><LazySelect class="inp-cell" stopClick value={frameOf(l)} label={t(`loads.frame.${frameOf(l)}`)}
    options={() => options.map((v) => ({ value: v, label: t(`loads.frame.${v}`) }))}
    onchange={(v) => modelStore.updateLoad(l.data.id, { frame: v })} /></td>{/if}
{/snippet}

<div class="ltt-wrap">
<table class="ltt" data-testid="lt-table-{kind}">
  {#if kind === 'nodal'}
    {@render head([t('pro.thNode'), `Fx (${unitQ('force')})`, `Fy (${unitQ('force')})`, `Fz (${unitQ('force')})`, `Mx (${unitQ('moment')})`, `My (${unitQ('moment')})`, `Mz (${unitQ('moment')})`])}
    <tbody>{#each loads as l (l.data.id)}
      <tr class:selected={selected.has(l.data.id)} onclick={(e) => onpick(l.data.id, e)} data-testid="lt-nodal-row">
        {@render lead(l)}<td class="col-num">{d(l).nodeId}</td>
        {#each [0, 1, 2] as i (i)}{@render scell(l, slotKey(['fx', 'fy', 'fz'], i, true), 'force')}{/each}
        {#each [0, 1, 2] as i (i)}{@render scell(l, slotKey(['mx', 'my', 'mz'], i, true, true), 'moment')}{/each}
        {@render tail(l)}
      </tr>{/each}</tbody>
  {:else if kind === 'displacement'}
    {@render head([t('pro.thNode'), `dx (${unitQ('displacement')})`, 'dy', 'dz', `drx (${unitQ('rotation')})`, 'dry', 'drz'])}
    <tbody>{#each loads as l (l.data.id)}
      <tr class:selected={selected.has(l.data.id)} onclick={(e) => onpick(l.data.id, e)}>
        {@render lead(l)}<td class="col-num">{d(l).nodeId}</td>
        {#each [0, 1, 2] as i (i)}{@render scell(l, slotKey(['dx', 'dy', 'dz'], i, true), 'displacement')}{/each}
        {#each [0, 1, 2] as i (i)}{@render scell(l, slotKey(['drx', 'dry', 'drz'], i, true, true), 'rotation')}{/each}
        {@render tail(l)}
      </tr>{/each}</tbody>
  {:else if kind === 'distributed'}
    {@render head([t('table.elemLabel'), t('loads.frame'), `qx_i (${unitQ('distributedLoad')})`, 'qx_j', 'qY_i', 'qY_j', 'qZ_i', 'qZ_j', `a (${unitQ('length')})`, `b (${unitQ('length')})`])}
    <tbody>{#each loads as l (l.data.id)}
      {@const elementId = d(l).elementId ?? 0}
      <tr class:selected={selected.has(l.data.id)} onclick={(e) => onpick(l.data.id, e)} data-testid="lt-dist-row">
        {@render lead(l)}<td class="col-num">{elementId}</td>
        {@render frameCell(l, ['local', 'global', 'projected'])}
        {#each [0, 1, 2] as i (i)}{#each ['I', 'J'] as e (e)}{@render scell(l, slotKey([`qX${e}`, `qY${e}`, `qZ${e}`], i, frameOf(l) !== 'local'), 'distributedLoad')}{/each}{/each}
        {#if defOf(l) !== undefined}
          <td class="col-num">{d(l).a !== undefined ? fmtQ(d(l).a!, 'length') : ''}</td>
          <td class="col-num">{d(l).b !== undefined ? fmtQ(d(l).b!, 'length') : ''}</td>
        {:else}{#key redraw}
          <td class="col-num"><QuantityInput value={d(l).a ?? null} nullable quantity="length" cls="inp-cell" showUnit={false} placeholder="0" onchange={(si) => setEnd(l.data.id, 'a', elementId, si)} testid="lt-dist-a" /></td>
          <td class="col-num"><QuantityInput value={d(l).b ?? null} nullable quantity="length" cls="inp-cell" showUnit={false} placeholder="L" onchange={(si) => setEnd(l.data.id, 'b', elementId, si)} testid="lt-dist-b" /></td>
        {/key}{/if}
        {@render tail(l)}
      </tr>{/each}</tbody>
  {:else if kind === 'point'}
    {@render head([t('table.elemLabel'), t('loads.frame'), `a (${unitQ('length')})`, `Px (${unitQ('force')})`, 'Py', 'Pz', `Mx (${unitQ('moment')})`, 'My', 'Mz'])}
    <tbody>{#each loads as l (l.data.id)}
      <tr class:selected={selected.has(l.data.id)} onclick={(e) => onpick(l.data.id, e)} data-testid="lt-point-row">
        {@render lead(l)}<td class="col-num">{d(l).elementId}</td>
        {@render frameCell(l, ['local', 'global'])}
        {@render cell(l, 'a', 'length')}
        {#each [0, 1, 2] as i (i)}{@render scell(l, slotKey(['px', 'py', 'pz'], i, frameOf(l) === 'global'), 'force')}{/each}
        {#each [0, 1, 2] as i (i)}{@render scell(l, slotKey(['mx', 'my', 'mz'], i, frameOf(l) === 'global', true), 'moment')}{/each}
        {@render tail(l)}
      </tr>{/each}</tbody>
  {:else if kind === 'thermal'}
    {@render head([t('table.elemLabel'), `ΔT (${unitQ('temperatureDelta')})`, `ΔTgz (${unitQ('temperatureDelta')})`, `ΔTgy (${unitQ('temperatureDelta')})`, 'ε₀ (‰)'])}
    <tbody>{#each loads as l (l.data.id)}
      <tr class:selected={selected.has(l.data.id)} onclick={(e) => onpick(l.data.id, e)} data-testid="lt-thermal-row">
        {@render lead(l)}<td class="col-num">{d(l).elementId}</td>
        {@render cell(l, 'dtUniform', 'temperatureDelta')}{@render cell(l, 'dtGradient', 'temperatureDelta')}
        {@render cell(l, 'dtGradientY', 'temperatureDelta')}{@render cell(l, 'strain', 'permille')}
        {@render tail(l)}
      </tr>{/each}</tbody>
  {:else if kind === 'prestress'}
    {@render head([t('table.elemLabel'), `P (${unitQ('force')})`, `e I (${unitQ('length')})`, `e ${t('writeLoad.middle')}`, 'e J'])}
    <tbody>{#each loads as l (l.data.id)}
      <tr class:selected={selected.has(l.data.id)} onclick={(e) => onpick(l.data.id, e)}>
        {@render lead(l)}<td class="col-num">{d(l).elementId}</td>
        {@render cell(l, 'force', 'force')}
        {#each ['eI', 'eM', 'eJ'] as k (k)}{@render cell(l, k, 'length')}{/each}
        {@render tail(l)}
      </tr>{/each}</tbody>
  {:else if kind === 'surface'}
    {@render head([t('pro.slab'), `q (${unitQ('areaLoad')})`, t('loads.surface.how')])}
    <tbody>{#each loads as l (l.data.id)}
      {@const s = l.data as SurfaceLoad3D}
      <tr class:selected={selected.has(l.data.id)} onclick={(e) => onpick(l.data.id, e)}>
        {@render lead(l)}<td class="col-num">{shellText(s)}</td>
        {#if s.qNodes || s.vary}<td class="col-num">{surfaceValueText(s)}</td>{:else}{@render cell(l, 'q', 'areaLoad')}{/if}
        <td class="col-how">{surfaceHowText(s, defName, (v) => userVec(v[0], v[1], v[2]))}</td>
        {@render tail(l)}
      </tr>{/each}</tbody>
  {:else if kind === 'thermalQuad'}
    {@render head([t('pro.slab'), `${t('pro.dtUniform')} (${unitQ('temperatureDelta')})`, `${t('pro.dtGradient')} (${unitQ('temperatureDelta')})`])}
    <tbody>{#each loads as l (l.data.id)}
      <tr class:selected={selected.has(l.data.id)} onclick={(e) => onpick(l.data.id, e)}>
        {@render lead(l)}<td class="col-num">{d(l).quadId}</td>
        {@render cell(l, 'dtUniform', 'temperatureDelta')}{@render cell(l, 'dtGradient', 'temperatureDelta')}
        {@render tail(l)}
      </tr>{/each}</tbody>
  {:else}
    {@render head([t('loadList.colTarget')])}
    <tbody>{#each loads as l (l.data.id)}
      <tr class:selected={selected.has(l.data.id)} onclick={(e) => onpick(l.data.id, e)}>{@render lead(l)}<td>{l.type}</td>{@render tail(l)}</tr>
    {/each}</tbody>
  {/if}
</table>
</div>

<style>
  .ltt-wrap { overflow-x: auto; }
  .ltt { width: 100%; border-collapse: collapse; font-size: 0.76rem; }
  .ltt th { padding: 4px 5px; text-align: left; font-size: 0.64rem; font-weight: 600; color: var(--st-text-3); text-transform: uppercase; white-space: nowrap; background: var(--st-surface); border-bottom: 1px solid var(--st-hair); }
  .ltt td { padding: 2px 5px; border-bottom: 1px solid var(--st-surface-2); color: var(--st-text-2); white-space: nowrap; }
  .ltt tbody tr { cursor: pointer; }
  .ltt tbody tr:hover { background: color-mix(in srgb, var(--st-value) 8%, transparent); }
  .ltt tbody tr.selected { background: color-mix(in srgb, var(--st-value) 18%, transparent); box-shadow: inset 3px 0 0 var(--st-value); }
  .col-check { width: 20px; text-align: center; }
  .col-check input { margin: 0; }
  .col-id { width: 32px; color: var(--st-text-3); font-family: var(--st-mono); }
  .col-num { font-family: var(--st-mono); text-align: right; }
  .col-case { font-size: 0.66rem; color: var(--st-text-3); }
  .col-how { font-size: 0.64rem; color: var(--st-text-3); }
  .col-def { font-size: 0.64rem; color: var(--st-text-3); }
  .ltt :global(.inp-cell) { background: transparent; border: 1px solid transparent; border-radius: 3px; color: var(--st-text); font-size: 0.72rem; font-family: var(--st-mono); padding: 2px 4px; width: 60px; text-align: right; }
  .ltt :global(.inp-cell:hover) { border-color: var(--st-hair-strong); }
  .ltt :global(.inp-cell:focus) { background: var(--st-surface-3); border-color: var(--st-accent); outline: none; }
  .ltt :global(select.inp-cell) { width: auto; max-width: 9rem; text-align: left; font-family: var(--st-sans); }
  .del-btn { background: none; border: none; color: var(--st-text-3); font-size: 1rem; cursor: pointer; padding: 0; }
  .del-btn:hover { color: var(--st-danger); }
</style>
