<script lang="ts">
  import { caseMarked } from '../../../lib/store/case-filter';
  import { caseNameShown } from '../../../lib/axes/case-names';
  /**
   * The loads, as tables: the active case's or every case's, one table per kind, each cell edited in
   * place, the totals each case applies before anything is solved, and the operations on the loads
   * selected (copy or move to a case, scale, delete), each one undo step.
   *
   * Values in the display units (`QuantityInput`, kept in SI in the model); strains in ‰.
   */
  import { tick, untrack } from 'svelte';
  import { modelStore, uiStore } from '../../../lib/store';
  import { t, tp } from '../../../lib/i18n';
  import { decimalOrKeep, parseDecimal } from '../../../lib/utils/numeric-input';
  import { plainNumber, type Quantity } from '../../../lib/utils/units';
  import { fmtQ, unitQ } from '../../../lib/store/display-units.svelte';
  import QuantityInput from './QuantityInput.svelte';
  import LazySelect from '../../tables/LazySelect.svelte';
  import { progressiveLimit } from '../../../lib/utils/progressive-rows.svelte';
  import { appliedResultant } from '../../../lib/engine/statics-check';
  import { InvalidSelfWeightScope } from '../../../lib/engine/self-weight';
  import { withCaseEffects } from '../../../lib/engine/case-effects';
  import { copyLoadsToCase, moveLoadsToCase, scaleLoads, removeLoads } from '../../../lib/store/load-ops';
  import { loadedLength } from '../../../lib/model/loads/load-stretch';
  import type { Load, SurfaceLoad3D } from '../../../lib/store/model.svelte';
  import { GRAVITY_SELF_WEIGHT, editSelfWeightRule, type GlobalAxis, type SelfWeightLoad } from '../../../lib/engine/analysis-settings';
  import { shellText, surfaceValueText, surfaceHowText } from '../../../lib/model/loads/surface-load-text';
  import { definitionName, type DefinitionModel } from '../../../lib/model/loads/floor-definitions';
  import { along, modelAxisOf, userRot, userVec } from '../../../lib/axes/display';
  import { userSlot } from '../../../lib/axes/typed-frame';

  /** 'all' is every case marked in the case list, which is every case until one is unmarked. */
  let scope = $state<'case' | 'all'>('case');
  let wrap = $state<HTMLDivElement | null>(null);
  /*
   * A load selected in the model, of a case the table is not showing: the table moves to that case
   * and brings its row into view. Only when every selected load is of one case, and only on a new
   * selection, so choosing another case afterwards is the reader's.
   */
  $effect(() => {
    const ids = [...uiStore.selectedLoads];
    if (ids.length === 0) return;
    untrack(() => {
      const cs = new Set(ids.map((id) => modelStore.loads.find((l) => l.data.id === id)?.data.caseId ?? 1));
      if (scope === 'case' && cs.size === 1) {
        const c = [...cs][0]!;
        if (c !== uiStore.activeLoadCaseId && modelStore.model.loadCases.some((lc) => lc.id === c)) uiStore.activeLoadCaseId = c;
      }
      reachLoad(ids[0]!);
      void tick().then(() => wrap?.querySelector('tr.selected')?.scrollIntoView({ block: 'nearest' }));
    });
  });
  const cases = $derived(modelStore.model.loadCases);
  const marked = (caseId: number) => caseMarked(uiStore.visibleLoadCases3D, caseId);
  const markedCount = $derived(cases.filter((c) => marked(c.id)).length);
  const inScope = (caseId: number) => (scope === 'all' ? marked(caseId) : caseId === uiStore.activeLoadCaseId);
  const shown = $derived(modelStore.loads.filter((l) => inScope(l.data.caseId ?? 1)));
  const of = <T extends Load['type']>(type: T) => shown.filter((l) => l.type === type) as Array<Extract<Load, { type: T }>>;
  const nodal = $derived(of('nodal3d'));
  const disp = $derived(of('displacement3d'));
  const dist = $derived(of('distributed3d'));
  const point = $derived(of('pointOnElement3d'));
  const thermal = $derived(of('thermal'));
  const tendon = $derived(of('prestress3d'));
  const surface = $derived(of('surface3d'));
  /** The floor-load definition a load comes from, if any. */
  const fromDef = $derived(new Map(modelStore.loads.flatMap((l) => { const d = (l.data as { fromDef?: number }).fromDef; return d === undefined ? [] : [[l.data.id, d] as const]; })));
  const defOf = (id: number) => fromDef.get(id);
  /** A definition by the name the floor-load list shows it with. */
  const defName = (def: number) => definitionName(modelStore.model as unknown as DefinitionModel, def);
  const thermalQuad = $derived(of('thermalQuad3d'));
  /*
   * The tables' rows drawn in batches, one budget taken in the tables' order
   * (`progressive-rows.svelte.ts`): a building's 5,000 loads, every cell an input, held the main
   * thread for most of a second when this tab opened.
   */
  const lists = $derived([nodal, disp, dist, point, thermal, tendon, surface, thermalQuad] as ReadonlyArray<ReadonlyArray<{ data: { id: number } }>>);
  // Thirty a frame: a distributed load's row is ten inputs, and a hundred took 50–80 ms a frame.
  const budget = progressiveLimit(() => lists.reduce((s, l) => s + l.length, 0), 30, 30);
  const before = (k: number) => lists.slice(0, k).reduce((s, l) => s + l.length, 0);
  /** Draw the row of load `id` now, for a load the model asks to bring into view. */
  function reachLoad(id: number) {
    let off = 0;
    for (const l of lists) {
      const i = l.findIndex((x) => x.data.id === id);
      if (i >= 0) { budget.reach(off + i); return; }
      off += l.length;
    }
  }
  const caseName = (id: number | undefined) => cases.find((c) => c.id === (id ?? 1))?.name ?? '—';

  /** The stored value, whole: two decimals showed 0,004 kN as 0,00 in a cell that edits it. */
  const fmt = (n: number | undefined, k = 1) => plainNumber((n ?? 0) * k, 6);
  /** Bumped when the store refuses an edit, so the refused cell reads the stored value again. */
  let redraw = $state(0);
  /** An edit the store refused (a load put off its member, `load-stretch.ts`): said, with the member's length. */
  function refused(id: number) {
    const elementId = (modelStore.loads.find((l) => l.data.id === id)?.data as { elementId?: number } | undefined)?.elementId;
    if (elementId !== undefined) uiStore.toast(tp('loadTables.placeRefused', { L: plainNumber(loadedLength(modelStore.model as never, elementId), 3) }), 'error');
  }
  /**
   * A cell typed: read by the app's one reader; unreadable text keeps the value, `k` the shown scale.
   * An edit the store refuses (a point load's a off its member) keeps the value shown, too.
   */
  function setNum(el: HTMLInputElement, id: number, key: string, previous: number | undefined, k = 1) {
    const prev = (previous ?? 0) * k;
    const v = decimalOrKeep(el.value, prev);
    el.value = plainNumber(v, 6);
    if (v !== prev && !modelStore.updateLoad(id, { [key]: v / k })) { el.value = plainNumber(prev, 6); refused(id); }
  }
  /**
   * A cell left with a value that reads (SI): written when it changed. An edit the store refuses (a
   * point load's a off its member, `load-stretch.ts`) is said, and the cell shows the stored value again.
   */
  function setSI(id: number, key: string, previous: number | undefined, si: number) {
    if (si !== (previous ?? 0) && !modelStore.updateLoad(id, { [key]: si })) { refused(id); redraw++; }
  }
  /**
   * An a or b cell: empty is the member's end. A stretch that would not go forward on the member
   * (0 ≤ a < b ≤ L) changes nothing, is said, and the cell shows the stored value again: blanking
   * it left the old stretch in place behind a cell that said the whole member.
   */
  function setEnd(id: number, key: 'a' | 'b', elementId: number, si: number | null) {
    const v = si ?? (key === 'a' ? 0 : loadedLength(modelStore.model as never, elementId));
    if (!modelStore.updateLoad(id, { [key]: v })) { refused(id); redraw++; }
  }

  function select(id: number, e: MouseEvent) {
    if (!modelStore.loads.some((l) => l.data.id === id)) return;
    uiStore.selectMode = 'loads';
    uiStore.selectLoad(id, e.shiftKey || e.metaKey || e.ctrlKey);
  }
  const isSel = (id: number) => uiStore.selectedLoads.has(id);

  // ── Self-weight: the case's rules (`analysis.selfWeight`), added from the Add load card ──
  const swAll = $derived(modelStore.analysis?.selfWeight ?? []);
  const swShown = $derived(swAll.map((w, i) => ({ w, i })).filter(({ w }) => inScope(w.caseId)));
  // A case or direction that makes a row the same as another merges the two (`editSelfWeightRule`).
  function swChange(i: number, patch: Partial<SelfWeightLoad>) {
    const { rules, merged } = editSelfWeightRule(swAll, i, patch);
    modelStore.setAnalysis({ selfWeight: rules });
    if (merged) uiStore.toast(t('selfWeight.merged'), 'info');
  }
  const swSign = (w: SelfWeightLoad) => along((['X', 'Y', 'Z'] as const).indexOf(w.direction) as 0 | 1 | 2).sign;
  const swShownDir = (w: SelfWeightLoad) => along((['X', 'Y', 'Z'] as const).indexOf(w.direction) as 0 | 1 | 2).name;
  function swDirection(i: number, w: SelfWeightLoad, user: GlobalAxis) {
    const m = modelAxisOf(user);
    swChange(i, { direction: (['X', 'Y', 'Z'] as const)[m.index], factor: m.sign * swSign(w) * w.factor });
  }
  function swFactor(el: HTMLInputElement, i: number, w: SelfWeightLoad) {
    const sg = swSign(w), prev = sg * w.factor;
    const v = decimalOrKeep(el.value, prev);
    el.value = plainNumber(v, 6);
    if (v !== prev && v !== 0) swChange(i, { factor: sg * v });
    else el.value = plainNumber(prev, 6);
  }
  function slotKey(keys: readonly string[], i: number, global: boolean, moment = false) {
    if (!global) return { key: keys[i]!, value: (v: number) => v };
    const s = userSlot(i, moment);
    return { key: keys[s.k]!, value: s.value };
  }
  const swReach = (w: SelfWeightLoad) => (w.groupId !== undefined
    ? tp('loadTables.swGroup', { name: modelStore.model.groups.get(w.groupId)?.name ?? String(w.groupId) })
    : w.elements ? tp('selfWeight.scopeList', { n: w.elements.length }) : t('selfWeight.scopeAll'));

  // ── Totals per case, before solving ──
  const totals = $derived.by(() => {
    const ids = scope === 'all' ? cases.filter((c) => marked(c.id)).map((c) => c.id) : [uiStore.activeLoadCaseId];
    const types = new Map(cases.map((c) => [c.id, c.type]));
    const opts = { includeSelfWeight: uiStore.includeSelfWeight, leftHand: uiStore.axisConvention3D === 'leftHand' };
    const project = (ids: number[]) => withCaseEffects(modelStore.model as never, cases, opts, new Set(ids));
    let shared: ReturnType<typeof project> | undefined;
    if (ids.length > 1) {
      try {
        shared = project(ids);
      } catch (error) {
        if (!(error instanceof InvalidSelfWeightScope)) throw error;
      }
    }
    return ids.map(id => {
      try {
        return { id, total: appliedResultant(shared ?? project([id]), id, { ...opts, caseTypes: types }) };
      } catch (error) {
        if (!(error instanceof InvalidSelfWeightScope)) throw error;
        return { id, error: error.message };
      }
    });
  });
  // In the project's units and the reader's decimals, with the unit said: the cells are typed in SI
  // and their headers say so, and a total in tf with no unit beside them read as kN.
  const F = (v: number) => `${fmtQ(v, 'force')} ${unitQ('force')}`;
  const M = (v: number) => `${fmtQ(v, 'moment')} ${unitQ('moment')}`;

  // ── Operations on the selected loads ──
  const selected = $derived([...uiStore.selectedLoads].filter((id) => modelStore.loads.some((l) => l.data.id === id)));
  let toCase = $state<number | null>(null);
  let factorText = $state('1');
  const factor = $derived(parseDecimal(factorText));
  // A case chosen and then deleted is no destination: back to the default, never loads in no case.
  const destination = $derived((toCase !== null && cases.some((c) => c.id === toCase) ? toCase : null)
    ?? cases.find((c) => c.id !== uiStore.activeLoadCaseId)?.id ?? cases[0]?.id ?? 1);
  function del(ids: number[]) {
    const own = ids.filter((id) => defOf(id) === undefined);
    if (own.length < ids.length) uiStore.toast(t('floorLoad.readOnlyLoad'), 'info');
    removeLoads(own);
    for (const id of own) uiStore.deleteSelectedLoad(id);
  }
</script>

<div class="lt-bar">
  <div class="seg" role="radiogroup" aria-label={t('loadTables.scope')}>
    <button type="button" role="radio" aria-checked={scope === 'case'} class:on={scope === 'case'} onclick={() => (scope = 'case')} data-testid="lt-scope-case">{t('loadTables.activeCase')}</button>
    <button type="button" role="radio" aria-checked={scope === 'all'} class:on={scope === 'all'} onclick={() => (scope = 'all')} data-testid="lt-scope-all">{markedCount === cases.length ? t('loadTables.allCases') : tp('loadTables.markedCases', { n: markedCount })}</button>
  </div>
</div>

{#if selected.length > 0}
  <div class="lt-ops" data-testid="lt-ops">
    <span class="lt-ops-n">{tp('loadTables.selected', { n: selected.length })}</span>
    <select value={destination} onchange={(e) => (toCase = Number(e.currentTarget.value))} data-testid="lt-ops-case" aria-label={t('loadTables.toCase')}>
      {#each cases as c (c.id)}<option value={c.id}>{caseNameShown(c)}</option>{/each}
    </select>
    <label>× <input type="text" class="lt-k" bind:value={factorText} data-testid="lt-ops-factor" /></label>
    <button type="button" class="pk-btn" disabled={factor === null} onclick={() => copyLoadsToCase(selected, destination, factor ?? 1)} data-testid="lt-ops-copy">{t('loadTables.copy')}</button>
    <button type="button" class="pk-btn" onclick={() => moveLoadsToCase(selected.filter((id) => defOf(id) === undefined), destination)} data-testid="lt-ops-move">{t('loadTables.move')}</button>
    <button type="button" class="pk-btn" disabled={factor === null} onclick={() => scaleLoads(selected.filter((id) => defOf(id) === undefined), factor ?? 1)} data-testid="lt-ops-scale">{t('loadTables.scale')}</button>
    <button type="button" class="pk-btn lt-danger" onclick={() => del(selected)} data-testid="lt-ops-delete">{t('loadTables.delete')}</button>
  </div>
{/if}

{#snippet caseCell(id: number | undefined)}{#if scope === 'all'}<td class="col-case">{caseName(id)}</td>{/if}{/snippet}
{#snippet caseHead()}{#if scope === 'all'}<th>{t('loadTables.case')}</th>{/if}{/snippet}
<!-- A load written by a floor-load definition is edited through it: it is rewritten from it. -->
{#snippet x(id: number)}
  {@const def = defOf(id)}
  {#if def !== undefined}<td class="col-def" title={tp('loads.surface.fromDef', { name: defName(def) })}>⟲ {defName(def)}</td>
  {:else}<td><button class="pro-delete-btn" onclick={(e) => { e.stopPropagation(); del([id]); }} aria-label={t('loadTables.delete')}>×</button></td>{/if}
{/snippet}
<!-- A cell in the display units of `q` (the column header says them); a strain in ‰. -->
{#snippet cell(id: number, key: string, v: number | undefined, q: Quantity | 'permille')}
  {#if q === 'permille'}
    {#if defOf(id) !== undefined}<td class="col-num">{fmt(v, 1000)}</td>
    {:else}<td class="col-num"><input class="inp-cell" value={fmt(v, 1000)} onclick={(e) => e.stopPropagation()} onchange={(e) => setNum(e.currentTarget, id, key, v, 1000)} /></td>{/if}
  {:else if defOf(id) !== undefined}<td class="col-num">{fmtQ(v ?? 0, q)}</td>
  {:else}{#key redraw}<td class="col-num"><QuantityInput value={v ?? 0} quantity={q} cls="inp-cell" showUnit={false} onchange={(si) => setSI(id, key, v, si)} /></td>{/key}{/if}
{/snippet}

{#snippet scell(id: number, s: { key: string; value: (v: number) => number }, row: object, q: Quantity)}
  {@const v = (row as Record<string, number | undefined>)[s.key]}
  {#if defOf(id) !== undefined}<td class="col-num">{fmtQ(s.value(v ?? 0), q)}</td>
  {:else}{#key redraw}<td class="col-num"><QuantityInput value={s.value(v ?? 0)} quantity={q} cls="inp-cell" showUnit={false} onchange={(si) => setSI(id, s.key, v, s.value(si))} /></td>{/key}{/if}
{/snippet}

<div class="pro-loads-table-wrap" bind:this={wrap} data-testid="load-tables">
  {#if swShown.length || modelStore.analysis?.standaloneSelfWeight === 'gravity'}
    <div class="pro-load-section-title">{t('selfWeight.title')}</div>
    <table class="pro-loads-table" data-testid="lt-sw"><thead><tr><th>{t('loadTables.case')}</th><th>{t('selfWeight.direction')}</th><th>{t('selfWeight.factor')}</th><th>{t('selfWeight.scope')}</th><th></th></tr></thead><tbody>
      {#if modelStore.analysis?.standaloneSelfWeight === 'gravity'}
        {@const gravity = { caseId: 0, ...GRAVITY_SELF_WEIGHT }}
        <tr data-testid="sw-standalone">
          <td>{t('selfWeight.standalone')}</td><td>{swShownDir(gravity)}</td><td class="col-num">{plainNumber(swSign(gravity) * gravity.factor, 6)}</td><td>{t('selfWeight.scopeAll')}</td>
          <td><button class="pro-delete-btn" onclick={() => { modelStore.setAnalysis({ standaloneSelfWeight: undefined }); uiStore.includeSelfWeight = false; }} aria-label={t('selfWeight.remove')} title={t('selfWeight.remove')}>×</button></td>
        </tr>
      {/if}
      {#each swShown as { w, i } (i)}
        <tr data-testid="sw-row">
          <td><select class="inp-cell" value={String(w.caseId)} onchange={(e) => swChange(i, { caseId: Number(e.currentTarget.value) })} data-testid="sw-case">
            {#each cases as c (c.id)}<option value={String(c.id)}>{caseNameShown(c)}</option>{/each}
          </select></td>
          <td><select class="inp-cell" value={swShownDir(w)} onchange={(e) => swDirection(i, w, e.currentTarget.value as GlobalAxis)} data-testid="sw-dir">
            <option value="X">X</option><option value="Y">Y</option><option value="Z">Z</option>
          </select></td>
          <td class="col-num"><input class="inp-cell" value={plainNumber(swSign(w) * w.factor, 6)} onchange={(e) => swFactor(e.currentTarget, i, w)} data-testid="sw-factor" /></td>
          <td>{swReach(w)}</td>
          <td><button class="pro-delete-btn" onclick={() => modelStore.setAnalysis({ selfWeight: swAll.filter((_, k) => k !== i) })} aria-label={t('selfWeight.remove')} title={t('selfWeight.remove')} data-testid="sw-remove">×</button></td>
        </tr>
      {/each}
    </tbody></table>
  {/if}

  {#if nodal.length}
    <div class="pro-load-section-title">{t('pro.nodalLoads')}</div>
    <table class="pro-loads-table"><thead><tr><th>ID</th>{@render caseHead()}<th>{t('pro.thNode')}</th><th>Fx ({unitQ('force')})</th><th>Fy ({unitQ('force')})</th><th>Fz ({unitQ('force')})</th><th>Mx ({unitQ('moment')})</th><th>My ({unitQ('moment')})</th><th>Mz ({unitQ('moment')})</th><th></th></tr></thead><tbody>
      {#each budget.slice(nodal, 0) as l (l.data.id)}
        <tr class:selected={isSel(l.data.id)} onclick={(e) => select(l.data.id, e)}>
          <td class="col-id">{l.data.id}</td>{@render caseCell(l.data.caseId)}<td class="col-num">{l.data.nodeId}</td>
          {#each [0, 1, 2] as i (i)}{@render scell(l.data.id, slotKey(['fx', 'fy', 'fz'], i, true), l.data, 'force')}{/each}
          {#each [0, 1, 2] as i (i)}{@render scell(l.data.id, slotKey(['mx', 'my', 'mz'], i, true, true), l.data, 'moment')}{/each}
          {@render x(l.data.id)}
        </tr>
      {/each}
    </tbody></table>
  {/if}

  {#if disp.length}
    <div class="pro-load-section-title">{t('loadTables.imposed')}</div>
    <table class="pro-loads-table"><thead><tr><th>ID</th>{@render caseHead()}<th>{t('pro.thNode')}</th><th>dx ({unitQ('displacement')})</th><th>dy ({unitQ('displacement')})</th><th>dz ({unitQ('displacement')})</th><th>drx ({unitQ('rotation')})</th><th>dry ({unitQ('rotation')})</th><th>drz ({unitQ('rotation')})</th><th></th></tr></thead><tbody>
      {#each budget.slice(disp, before(1)) as l (l.data.id)}
        <tr class:selected={isSel(l.data.id)} onclick={(e) => select(l.data.id, e)}>
          <td class="col-id">{l.data.id}</td>{@render caseCell(l.data.caseId)}<td class="col-num">{l.data.nodeId}</td>
          {#each [0, 1, 2] as i (i)}{@render scell(l.data.id, slotKey(['dx', 'dy', 'dz'], i, true), l.data, 'displacement')}{/each}
          {#each [0, 1, 2] as i (i)}{@render scell(l.data.id, slotKey(['drx', 'dry', 'drz'], i, true, true), l.data, 'rotation')}{/each}
          {@render x(l.data.id)}
        </tr>
      {/each}
    </tbody></table>
  {/if}

  {#if dist.length}
    <div class="pro-load-section-title">{t('pro.distLoads')}</div>
    <table class="pro-loads-table"><thead><tr><th>ID</th>{@render caseHead()}<th>{t('table.elemLabel')}</th><th>{t('loads.frame')}</th><th>qx_i ({unitQ('distributedLoad')})</th><th>qx_j</th><th>qY_i</th><th>qY_j</th><th>qZ_i</th><th>qZ_j</th><th>a ({unitQ('length')})</th><th>b ({unitQ('length')})</th><th></th></tr></thead><tbody>
      {#each budget.slice(dist, before(2)) as l (l.data.id)}
        <tr class:selected={isSel(l.data.id)} onclick={(e) => select(l.data.id, e)} data-testid="lt-dist-row">
          <td class="col-id">{l.data.id}</td>{@render caseCell(l.data.caseId)}<td class="col-num">{l.data.elementId}</td>
          {#if defOf(l.data.id) !== undefined}
            <!-- Read-only, as its values: a definition's load is changed through the definition. -->
            <td>{t(`loads.frame.${l.data.frame ?? 'local'}`)}</td>
            {#each [0, 1, 2] as i (i)}{#each ['I', 'J'] as e (e)}{@render scell(l.data.id, slotKey([`qX${e}`, `qY${e}`, `qZ${e}`], i, (l.data.frame ?? 'local') !== 'local'), l.data, 'distributedLoad')}{/each}{/each}
            <td class="col-num">{l.data.a !== undefined ? fmtQ(l.data.a, 'length') : ''}</td>
            <td class="col-num">{l.data.b !== undefined ? fmtQ(l.data.b, 'length') : ''}</td>
          {:else}
          <td><LazySelect class="inp-cell" stopClick value={l.data.frame ?? 'local'} label={t(`loads.frame.${l.data.frame ?? 'local'}`)}
            options={() => (['local', 'global', 'projected'] as const).map((v) => ({ value: v, label: t(`loads.frame.${v}`) }))}
            onchange={(v) => modelStore.updateLoad(l.data.id, { frame: v })} /></td>
          {#each [0, 1, 2] as i (i)}{#each ['I', 'J'] as e (e)}{@render scell(l.data.id, slotKey([`qX${e}`, `qY${e}`, `qZ${e}`], i, (l.data.frame ?? 'local') !== 'local'), l.data, 'distributedLoad')}{/each}{/each}
          {#key redraw}<td class="col-num"><QuantityInput value={l.data.a ?? null} nullable quantity="length" cls="inp-cell" showUnit={false} placeholder="0" onchange={(si) => setEnd(l.data.id, 'a', l.data.elementId, si)} testid="lt-dist-a" /></td>
          <td class="col-num"><QuantityInput value={l.data.b ?? null} nullable quantity="length" cls="inp-cell" showUnit={false} placeholder="L" onchange={(si) => setEnd(l.data.id, 'b', l.data.elementId, si)} testid="lt-dist-b" /></td>{/key}
          {/if}
          {@render x(l.data.id)}
        </tr>
      {/each}
    </tbody></table>
  {/if}

  {#if point.length}
    <div class="pro-load-section-title">{t('pro.pointLoads')}</div>
    <table class="pro-loads-table"><thead><tr><th>ID</th>{@render caseHead()}<th>{t('table.elemLabel')}</th><th>{t('loads.frame')}</th><th>a ({unitQ('length')})</th><th>Px ({unitQ('force')})</th><th>Py</th><th>Pz</th><th>Mx ({unitQ('moment')})</th><th>My</th><th>Mz</th><th></th></tr></thead><tbody>
      {#each budget.slice(point, before(3)) as l (l.data.id)}
        <tr class:selected={isSel(l.data.id)} onclick={(e) => select(l.data.id, e)} data-testid="lt-point-row">
          <td class="col-id">{l.data.id}</td>{@render caseCell(l.data.caseId)}<td class="col-num">{l.data.elementId}</td>
          <td><LazySelect class="inp-cell" stopClick value={l.data.frame ?? 'local'} label={t(`loads.frame.${l.data.frame ?? 'local'}`)}
            options={() => (['local', 'global'] as const).map((v) => ({ value: v, label: t(`loads.frame.${v}`) }))}
            onchange={(v) => modelStore.updateLoad(l.data.id, { frame: v })} /></td>
          {@render cell(l.data.id, 'a', l.data.a, 'length')}
          {#each [0, 1, 2] as i (i)}{@render scell(l.data.id, slotKey(['px', 'py', 'pz'], i, l.data.frame === 'global'), l.data, 'force')}{/each}
          {#each [0, 1, 2] as i (i)}{@render scell(l.data.id, slotKey(['mx', 'my', 'mz'], i, l.data.frame === 'global', true), l.data, 'moment')}{/each}
          {@render x(l.data.id)}
        </tr>
      {/each}
    </tbody></table>
  {/if}

  {#if thermal.length}
    <div class="pro-load-section-title">{t('loadTables.thermal')}</div>
    <table class="pro-loads-table"><thead><tr><th>ID</th>{@render caseHead()}<th>{t('table.elemLabel')}</th><th>ΔT ({unitQ('temperatureDelta')})</th><th>ΔTgz ({unitQ('temperatureDelta')})</th><th>ΔTgy ({unitQ('temperatureDelta')})</th><th>ε₀ (‰)</th><th></th></tr></thead><tbody>
      {#each budget.slice(thermal, before(4)) as l (l.data.id)}
        <tr class:selected={isSel(l.data.id)} onclick={(e) => select(l.data.id, e)} data-testid="lt-thermal-row">
          <td class="col-id">{l.data.id}</td>{@render caseCell(l.data.caseId)}<td class="col-num">{l.data.elementId}</td>
          {@render cell(l.data.id, 'dtUniform', l.data.dtUniform, 'temperatureDelta')}{@render cell(l.data.id, 'dtGradient', l.data.dtGradient, 'temperatureDelta')}
          {@render cell(l.data.id, 'dtGradientY', l.data.dtGradientY, 'temperatureDelta')}{@render cell(l.data.id, 'strain', l.data.strain, 'permille')}
          {@render x(l.data.id)}
        </tr>
      {/each}
    </tbody></table>
  {/if}

  {#if tendon.length}
    <div class="pro-load-section-title">{t('loads.prestress')}</div>
    <table class="pro-loads-table"><thead><tr><th>ID</th>{@render caseHead()}<th>{t('table.elemLabel')}</th><th>P ({unitQ('force')})</th><th>e I ({unitQ('length')})</th><th>e {t('writeLoad.middle')}</th><th>e J</th><th></th></tr></thead><tbody>
      {#each budget.slice(tendon, before(5)) as l (l.data.id)}
        <tr class:selected={isSel(l.data.id)} onclick={(e) => select(l.data.id, e)}>
          <td class="col-id">{l.data.id}</td>{@render caseCell(l.data.caseId)}<td class="col-num">{l.data.elementId}</td>
          {@render cell(l.data.id, 'force', l.data.force, 'force')}
          {#each ['eI', 'eM', 'eJ'] as k (k)}{@render cell(l.data.id, k, l.data[k as 'eI'], 'length')}{/each}
          {@render x(l.data.id)}
        </tr>
      {/each}
    </tbody></table>
  {/if}

  {#if surface.length}
    <div class="pro-load-section-title">{t('pro.surfaceLoads')}</div>
    <table class="pro-loads-table"><thead><tr><th>ID</th>{@render caseHead()}<th>{t('pro.slab')}</th><th>q ({unitQ('areaLoad')})</th><th>{t('loads.surface.how')}</th><th></th></tr></thead><tbody>
      {#each budget.slice(surface, before(6)) as l (l.data.id)}
        {@const d = l.data as SurfaceLoad3D}
        <tr class:selected={isSel(l.data.id)} onclick={(e) => select(l.data.id, e)}>
          <td class="col-id">{l.data.id}</td>{@render caseCell(l.data.caseId)}<td class="col-num">{shellText(d)}</td>
          {#if d.qNodes || d.vary}<td class="col-num">{surfaceValueText(d)}</td>{:else}{@render cell(l.data.id, 'q', l.data.q, 'areaLoad')}{/if}
          <td class="col-how">{surfaceHowText(d, defName, (v) => userVec(v[0], v[1], v[2]))}</td>{@render x(l.data.id)}
        </tr>
      {/each}
    </tbody></table>
  {/if}

  {#if thermalQuad.length}
    <div class="pro-load-section-title">{t('pro.thermalQuadLoads')}</div>
    <table class="pro-loads-table"><thead><tr><th>ID</th>{@render caseHead()}<th>{t('pro.slab')}</th><th>{t('pro.dtUniform')} ({unitQ('temperatureDelta')})</th><th>{t('pro.dtGradient')} ({unitQ('temperatureDelta')})</th><th></th></tr></thead><tbody>
      {#each budget.slice(thermalQuad, before(7)) as l (l.data.id)}
        <tr class:selected={isSel(l.data.id)} onclick={(e) => select(l.data.id, e)}>
          <td class="col-id">{l.data.id}</td>{@render caseCell(l.data.caseId)}<td class="col-num">{l.data.quadId}</td>
          {@render cell(l.data.id, 'dtUniform', l.data.dtUniform, 'temperatureDelta')}{@render cell(l.data.id, 'dtGradient', l.data.dtGradient, 'temperatureDelta')}{@render x(l.data.id)}
        </tr>
      {/each}
    </tbody></table>
  {/if}

  {#if shown.length === 0 && swShown.length === 0}<div class="pro-empty">{t('pro.noLoads')}</div>{/if}

  <!-- What each case applies, about the origin, before solving: the statics check's own reading. -->
  <div class="lt-totals" data-testid="lt-totals">
    <div class="pro-load-section-title">{t('loadTables.totals')}</div>
    {#each totals as r (r.id)}
      <div class="lt-total-row" data-testid="lt-total-{r.id}">
        <span class="lt-total-case">{caseName(r.id)}</span>
        {#if r.total}
          {#each userVec(r.total.applied.fx, r.total.applied.fy, r.total.applied.fz) as c, i (i)}<span>ΣF{'xyz'[i]} {F(c)}</span>{/each}
          {#each userRot(r.total.applied.mx, r.total.applied.my, r.total.applied.mz) as c, i (i)}<span>ΣM{'xyz'[i]} {M(c)}</span>{/each}
          {#if r.total.selfWeightIncluded}<span class="lt-note">{t('loadTables.withSelfWeight')}</span>{/if}
          {#if r.total.uncovered.length}<span class="lt-warn">{tp('loadTables.uncovered', { list: r.total.uncovered.join(', ') })}</span>{/if}
        {:else}
          <span class="lt-warn" role="alert">{r.error}</span>
        {/if}
      </div>
    {/each}
  </div>
</div>

<style>
  .lt-bar { display: flex; justify-content: flex-end; padding: 4px 10px 0; }
  .seg { display: inline-flex; border: 1px solid var(--st-hair); border-radius: var(--st-radius); overflow: hidden; }
  .seg button { background: none; border: none; color: var(--st-text-3); font-size: 0.66rem; padding: 2px 8px; cursor: pointer; }
  .seg button.on { background: var(--st-surface-3); color: var(--st-text); }
  .lt-ops { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 6px 10px 0; padding: 5px 8px; border: 1px solid var(--st-interactive); border-radius: var(--st-radius); font-size: 0.68rem; color: var(--st-text-2); }
  .lt-ops select, .lt-k { padding: 2px 4px; background: var(--st-surface-3); border: 1px solid var(--st-surface-3); border-radius: 3px; color: var(--st-text); font-size: 0.7rem; }
  .lt-k { width: 46px; font-family: var(--st-mono); }
  .lt-ops-n { font-weight: 600; }
  .pk-btn { padding: 2px 8px; font-size: 0.66rem; background: var(--st-surface-3); border: 1px solid var(--st-hair); border-radius: 4px; color: var(--st-text-2); cursor: pointer; }
  .pk-btn:disabled { opacity: 0.5; cursor: default; }
  .lt-danger { color: var(--st-danger); }
  .pro-load-section-title { padding: 8px 12px 4px; font-size: 0.68rem; font-weight: 600; color: var(--st-text-2); text-transform: uppercase; letter-spacing: 0.04em; margin-top: 6px; }
  .pro-loads-table { width: 100%; border-collapse: collapse; font-size: 0.78rem; }
  .pro-loads-table thead { position: sticky; top: 0; z-index: 1; }
  .pro-loads-table th { padding: 6px 6px; text-align: left; font-size: 0.66rem; font-weight: 600; color: var(--st-text-3); text-transform: uppercase; background: var(--st-surface); border-bottom: 1px solid var(--st-surface-3); }
  .col-how { font-size: 0.64rem; color: var(--st-text-3); }
  .col-def { font-size: 0.64rem; color: var(--st-text-3); white-space: nowrap; }
  .pro-loads-table td { padding: 4px 6px; border-bottom: 1px solid var(--st-surface-2); color: var(--st-text-2); }
  .pro-loads-table tbody tr { cursor: pointer; transition: background 0.1s; }
  .pro-loads-table tbody tr:hover { background: color-mix(in srgb, var(--st-value) 8%, transparent); }
  .pro-loads-table tbody tr.selected { background: color-mix(in srgb, var(--st-value) 18%, transparent); box-shadow: inset 3px 0 0 var(--st-value); }
  /* Global under the wrap: a cell's input is also drawn by `QuantityInput`. */
  .pro-loads-table-wrap :global(.inp-cell) { background: transparent; border: 1px solid transparent; border-radius: 3px; color: var(--st-text-2); font-size: 0.72rem; font-family: monospace; padding: 2px 4px; width: 60px; text-align: right; }
  .pro-loads-table-wrap :global(.inp-cell:hover) { border-color: var(--st-surface-3); }
  .pro-loads-table-wrap :global(.inp-cell:focus) { background: var(--st-surface-3); border-color: var(--st-surface-3); outline: none; }
  .pro-loads-table-wrap :global(select.inp-cell) { width: auto; text-align: left; font-family: var(--st-sans); }
  .col-id { width: 32px; color: var(--st-text-3); font-family: monospace; text-align: center; }
  .col-case { font-size: 0.66rem; color: var(--st-text-3); white-space: nowrap; }
  .col-num { font-family: monospace; text-align: right; font-size: 0.75rem; }
  .pro-delete-btn { background: none; border: none; color: var(--st-text-3); font-size: 1rem; cursor: pointer; padding: 0; }
  .pro-delete-btn:hover { color: var(--st-danger); }
  .pro-empty { text-align: center; color: var(--st-text-3); font-style: italic; padding: 30px 10px; font-size: 0.78rem; }
  .lt-totals { padding-bottom: 8px; }
  .lt-total-row { display: flex; flex-wrap: wrap; gap: 4px 10px; padding: 2px 12px; font-family: var(--st-mono); font-size: 0.66rem; color: var(--st-text-2); }
  .lt-total-case { font-family: var(--st-sans); font-weight: 600; color: var(--st-text); min-width: 6rem; }
  .lt-note { font-family: var(--st-sans); color: var(--st-text-3); }
  .lt-warn { font-family: var(--st-sans); color: var(--st-warn); }
</style>
