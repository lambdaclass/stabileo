<script lang="ts">
  import InfoTip from '../../InfoTip.svelte';
  /**
   * Prestressed girders: any line of members made a pretensioned girder composite with its slab,
   * its section, slab, concretes, strands and design data, what each load case is to it, and its
   * checks from the model's solve. A girder bridge mode wrote is listed here too; its geometry
   * comes from the bridge, its strands can be changed on it alone.
   */
  import { t, tp } from '../../../lib/i18n';
  import { modelStore, uiStore } from '../../../lib/store';
  import { caseNameShown } from '../../../lib/axes/case-names';
  import BridgeNum from '../bridge/BridgeNum.svelte';
  import StrandsEditor from '../bridge/StrandsEditor.svelte';
  import { bridgeUi } from '../../../lib/store/bridge.svelte';
  import { bridgeData } from '../../../lib/bridge/apply';
  import { governing, ratioStatus } from '../../../lib/bridge/checks';
  import { GIRDER_CATALOG } from '../../../lib/bridge/girders';
  import { CASE_ROLES, beamDims, roleOf, type CaseRole, type PrestressedBeam } from '../../../lib/prestressed/beam';
  import { editPrestressed, prestressedChecks, prestressedFromSelection } from '../../../lib/store/prestressed.svelte';

  const all = $derived(prestressedChecks());
  let focus = $state<number | null>(null);
  const open = $derived(all.find((b) => b.groupId === focus) ?? all[0] ?? null);
  const b = $derived(open?.beam ?? null);
  const fromBridge = $derived(!!b?.bridge);
  const length = $derived(open?.stations.at(-1)?.s ?? 30);
  const selfWeightCase = $derived(modelStore.analysis?.selfWeight?.[0]?.caseId);
  let refused = $state(false);

  function create() {
    const n = all.length + 1;
    const id = prestressedFromSelection(`${t('prestressed.name')} ${n}`);
    refused = id === null;
    if (id !== null) focus = id;
  }
  const edit = (fn: (x: PrestressedBeam) => void) => { if (open) editPrestressed(open.groupId, fn); };
  function show(id: number) {
    focus = id;
    const g = modelStore.model.groups.get(id);
    if (g?.members.elements) uiStore.selectElements([...g.members.elements]);
  }
  function workbench(id: number) { show(id); bridgeUi.beam = id; bridgeUi.dock = true; }
  function remove(id: number) { modelStore.removeGroup(id); if (focus === id) focus = null; }
  function bridgeStrands() {
    const spec = bridgeData()?.spec;
    if (spec) edit((x) => { x.prestress = structuredClone(spec.prestress); x.bridge = { ...x.bridge!, ownStrands: false }; });
  }
</script>

<div class="pk" data-testid="spec-prestressed">
  <section class="pk-card">
    <h5 class="pk-heading">{t('prestressed.title')}<InfoTip text={t('prestressed.hint')} /></h5>
    <div class="pk-row">
      <button class="pk-btn pk-btn-primary" onclick={create} disabled={uiStore.selectedElements.size === 0} data-testid="prestressed-new">{t('prestressed.fromSelection')}</button>
    </div>
    {#if refused}<p class="pk-warn" data-testid="prestressed-refused">{t('prestressed.chain')}</p>{/if}
    {#if all.length}
      <table class="sp-t" data-testid="prestressed-list">
        <thead><tr><th>{t('prestressed.name')}</th><th>{t('prestressed.source')}</th><th>L (m)</th><th>η</th><th></th></tr></thead>
        <tbody>
          {#each all as x (x.groupId)}
            {@const gov = x.check ? governing(x.check.rows) : null}
            <tr class:on={open?.groupId === x.groupId}>
              <td><button class="sp-link" onclick={() => show(x.groupId)} data-testid="prestressed-row-{x.groupId}">{x.name}</button></td>
              <td>{x.beam.bridge ? tp('prestressed.fromBridge', { g: x.beam.bridge.line + 1, s: x.beam.bridge.span + 1 }) : t('prestressed.byHand')}</td>
              <td>{(x.stations.at(-1)?.s ?? 0).toFixed(2)}</td>
              <td>{#if gov}<span class="sp-r {ratioStatus(gov.ratio, gov.key)}" title={t(`bridge.check.${gov.key}`)} data-testid="prestressed-ratio-{x.groupId}">{gov.ratio.toFixed(2)}</span>{:else}—{/if}</td>
              <td class="sp-act">
                <button class="pk-btn" onclick={() => workbench(x.groupId)} disabled={!x.check} data-testid="prestressed-open-{x.groupId}">{t('prestressed.workbench')}</button>
                {#if !x.beam.bridge}<button class="pk-btn pk-btn-icon" onclick={() => remove(x.groupId)} aria-label={t('bridge.remove')} data-testid="prestressed-remove-{x.groupId}">×</button>{/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </section>

  {#if open && b}
    <section class="pk-card" data-testid="prestressed-editor">
      <h5 class="pk-heading">{open.name}</h5>
      {#if open.problem === 'chain'}<p class="pk-warn">{t('prestressed.chain')}</p>
      {:else if open.problem === 'bridge'}<p class="pk-warn" data-testid="prestressed-bridge-stale">{t('prestressed.bridgeStale')}</p>
      {:else if open.problem === 'unsolved'}<p class="pk-hint">{t('prestressed.unsolved')}</p>
      {:else}<p class="pk-hint">{t(open.source === 'bridge' ? 'prestressed.sourceBridge' : 'prestressed.sourceModel')}</p>{/if}
      {#if fromBridge}<p class="pk-hint">{t('prestressed.bridgeOwned')}</p>{/if}
      <fieldset class="sp-grid" disabled={fromBridge}>
        <label class="sp-l">{t('bridge.loads.code')}
          <select value={b.code} onchange={(e) => edit((x) => (x.code = e.currentTarget.value as PrestressedBeam['code']))} data-testid="prestressed-code">
            <option value="cirsoc801">{t('bridge.code.cirsoc801')}</option><option value="aashto">{t('bridge.code.aashto')}</option>
          </select>
        </label>
        <label class="sp-l">{t('bridge.deck.girderType')}
          <select value={b.girderType} onchange={(e) => edit((x) => (x.girderType = e.currentTarget.value))} data-testid="prestressed-girder">
            {#each Object.keys(GIRDER_CATALOG) as k (k)}<option value={k}>{k}</option>{/each}
            <option value="custom">{t('bridge.deck.custom')}</option>
          </select>
        </label>
        {#if b.girderType === 'custom'}
          {#each ['h', 'bt', 'tt', 'bw', 'bb', 'tb'] as const as k (k)}
            <BridgeNum label={t(`bridge.deck.dim.${k}`)} unit="mm" scale={1000} digits={0} value={b.custom[k]} onchange={(v) => edit((x) => (x.custom[k] = v))} />
          {/each}
        {/if}
        <BridgeNum label={t('bridge.deck.fcGirder')} unit="MPa" value={b.fc} onchange={(v) => edit((x) => (x.fc = v))} testid="prestressed-fc" />
        <BridgeNum label={t('bridge.deck.fciGirder')} unit="MPa" value={b.fci} onchange={(v) => edit((x) => (x.fci = v))} />
        <BridgeNum label={t('bridge.deck.fcDeck')} unit="MPa" value={b.fcDeck} onchange={(v) => edit((x) => (x.fcDeck = v))} />
        <BridgeNum label={t('prestressed.slabWidth')} unit="m" value={b.slabWidth} onchange={(v) => edit((x) => (x.slabWidth = v))} testid="prestressed-slab-width" />
        <BridgeNum label={t('bridge.deck.slab')} unit="m" value={b.slab} onchange={(v) => edit((x) => (x.slab = v))} />
        <BridgeNum label={t('bridge.deck.haunch')} unit="m" value={b.haunch} onchange={(v) => edit((x) => (x.haunch = v))} />
        <label class="pk-check sp-l"><input type="checkbox" checked={b.simpleStart} onchange={(e) => edit((x) => (x.simpleStart = e.currentTarget.checked))} /> {t('prestressed.simpleStart')}</label>
        <label class="pk-check sp-l"><input type="checkbox" checked={b.simpleEnd} onchange={(e) => edit((x) => (x.simpleEnd = e.currentTarget.checked))} /> {t('prestressed.simpleEnd')}</label>
      </fieldset>
      <h6 class="sp-sub">{t('bridge.loads.design')}</h6>
      <fieldset class="sp-grid" disabled={fromBridge}>
        <BridgeNum label={t('bridge.loads.stirrupLegs')} value={b.design.stirrupLegs} step="1" onchange={(v) => edit((x) => (x.design.stirrupLegs = Math.max(0, Math.round(v))))} />
        <BridgeNum label={t('bridge.loads.stirrupBar')} unit="mm" value={b.design.stirrupBar} onchange={(v) => edit((x) => (x.design.stirrupBar = v))} />
        <BridgeNum label={t('bridge.loads.stirrupSpacing')} unit="m" value={b.design.stirrupSpacing} onchange={(v) => edit((x) => (x.design.stirrupSpacing = v))} testid="prestressed-stirrup-spacing" />
        <BridgeNum label="fy" unit="MPa" value={b.design.fy} onchange={(v) => edit((x) => (x.design.fy = v))} />
        <BridgeNum label={t('bridge.loads.deckSteelNeg')} unit="cm²/m" value={b.design.deckSteelNeg} onchange={(v) => edit((x) => (x.design.deckSteelNeg = v))} />
        <BridgeNum label={t('bridge.loads.endOverhang')} unit="m" value={b.design.endOverhang ?? 0.25} onchange={(v) => edit((x) => (x.design.endOverhang = v))} />
        <BridgeNum label={t('bridge.loads.bearingLength')} unit="m" value={b.design.bearingLength ?? 0.3} onchange={(v) => edit((x) => (x.design.bearingLength = v))} />
        <BridgeNum label={t('bridge.loads.endSteel')} unit="cm²" value={b.design.endSteel ?? 8} onchange={(v) => edit((x) => (x.design.endSteel = v))} />
      </fieldset>
      {#if !fromBridge}
        <h6 class="sp-sub">{t('prestressed.roles')}<InfoTip text={t('prestressed.rolesHint')} /></h6>
        <table class="sp-t" data-testid="prestressed-roles">
          <tbody>
            {#each modelStore.model.loadCases as c (c.id)}
              <tr>
                <td>{caseNameShown(c)}</td>
                <td>
                  <select value={roleOf(b, c, selfWeightCase)} onchange={(e) => edit((x) => (x.roles = { ...x.roles, [String(c.id)]: e.currentTarget.value as CaseRole }))} data-testid="prestressed-role-{c.id}">
                    {#each CASE_ROLES as r (r)}<option value={r}>{t(`prestressed.role.${r}`)}</option>{/each}
                  </select>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
    </section>
    {#if fromBridge && b.bridge?.ownStrands}
      <div class="pk-row"><span class="pk-hint">{t('prestressed.ownStrands')}</span><button class="pk-btn" onclick={bridgeStrands} data-testid="prestressed-bridge-strands">{t('prestressed.useBridgeStrands')}</button></div>
    {/if}
    <StrandsEditor dims={beamDims(b)} prestress={b.prestress} span={length} edit={(fn) => edit((x) => fn(x.prestress))} />
  {/if}
</div>

<style>
  .sp-t { width: 100%; border-collapse: collapse; font-size: 0.68rem; margin-top: 4px; }
  .sp-t th { text-align: left; font-weight: 500; color: var(--st-text-3); padding: 2px; }
  .sp-t td { padding: 2px; border-top: 1px solid var(--st-hair); }
  .sp-t tr.on td { background: var(--st-surface-3); }
  .sp-t select { font-size: 0.7rem; }
  .sp-act { display: flex; gap: 4px; justify-content: flex-end; }
  .sp-link { background: none; border: none; padding: 0; color: var(--st-interactive); cursor: pointer; font-size: inherit; text-align: left; }
  .sp-r { font-family: var(--st-mono); }
  .sp-r.ok { color: var(--st-ok); }
  .sp-r.near { color: var(--st-warn); }
  .sp-r.fail { color: var(--st-danger); font-weight: 600; }
  .sp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr)); gap: 6px; align-items: end; border: none; padding: 0; margin: 4px 0; }
  .sp-l { display: flex; flex-direction: column; gap: 2px; font-size: 0.68rem; color: var(--st-text-2); }
  .sp-l select { font-size: 0.72rem; }
  .sp-sub { margin: 8px 0 2px; font-size: 0.66rem; font-weight: 500; color: var(--st-text-3); text-transform: uppercase; letter-spacing: 0.04em; }
</style>
