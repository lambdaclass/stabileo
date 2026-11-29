<script lang="ts">
  /**
   * The storeys, top to bottom, as a table: name, height to the next level, elevation, equal to the
   * one below, floor loads, template and rigid diaphragm. A storey's height moves every level above
   * it; its elevation moves only its own. Each change is one undo step.
   */
  import { modelStore, uiStore } from '../../../lib/store';
  import { t, tp } from '../../../lib/i18n';
  import { fmt, newLevelId, type Level } from '../../../lib/model/grid';
  import { masterOf } from '../../../lib/model/similar-storeys';
  import { toDisplay, fromDisplay, unitLabel } from '../../../lib/utils/units';
  import { along } from '../../../lib/axes/display';
  import { underlayLevelFor } from '../../../lib/model/osnap';
  import { hasDiaphragm, setDiaphragm, setStoreyLoad, storeyLoad, type StoreyLoad } from '../../../lib/model/building/storey-loads';

  let { levels, activeZ, ontemplate }: { levels: Level[]; activeZ: number | null; ontemplate: (level: Level) => void } = $props();

  const rows = $derived([...levels].reverse());
  const lenUnit = $derived(unitLabel('length', uiStore.unitSystem));
  const show = (m: number) => fmt(toDisplay(m, 'length', uiStore.unitSystem));
  const read = (s: string) => { const v = Number(s.trim().replace(',', '.')); return Number.isFinite(v) ? fromDisplay(v, 'length', uiStore.unitSystem) : null; };
  const grid = () => modelStore.grid ?? { axes: [], levels: [] };
  const setLevels = (next: Level[]) => modelStore.setGrid({ ...grid(), levels: next });
  const above = (l: Level) => levels.find((x) => x.z > l.z + 1e-9);
  const heightOf = (l: Level) => { const a = above(l); return a ? a.z - l.z : null; };
  const edit = (l: Level, patch: Partial<Level>) => setLevels(grid().levels.map((x) => (x.id === l.id ? { ...x, ...patch } : x)));

  function setHeight(l: Level, s: string) {
    const h = read(s), old = heightOf(l);
    if (h === null || old === null || h <= 0.01) return;
    const d = h - old;
    setLevels(grid().levels.map((x) => (x.z > l.z + 1e-9 ? { ...x, z: x.z + d } : x)));
  }
  /** Elevations as the reader's vertical axis reads them, which may point down. */
  const sz = $derived(along(2).sign);
  function setElevation(l: Level, s: string) {
    const z = read(s);
    if (z !== null) edit(l, { z: sz * z });
  }
  /** A storey over `l` as high as the one it splits off, every level above moved up by it. */
  function insertAbove(l: Level) {
    const h = heightOf(l) ?? 3;
    const name = `${l.name}+`;
    setLevels([...grid().levels.map((x) => (x.z > l.z + 1e-9 ? { ...x, z: x.z + h } : x)), { id: newLevelId(), name, z: l.z + h }]);
  }
  function remove(l: Level) { setLevels(grid().levels.filter((x) => x.id !== l.id)); }
  function setEqual(l: Level, on: boolean) {
    const below = [...levels].reverse().find((x) => x.z < l.z - 1e-9);
    if (!below) return;
    edit(l, { similarTo: on ? masterOf(levels, below.id) : undefined });
  }

  const own = (l: Level) => modelStore.underlays.find((u) => u.levelId === l.id || (!u.levelId && Math.abs(u.z - l.z) < 1e-6));
  const borrowed = (l: Level) => { const z = underlayLevelFor(modelStore.underlays, l.z); return z !== null && Math.abs(z - l.z) > 1e-6 ? levels.find((x) => Math.abs(x.z - z) < 1e-6) : undefined; };
  const loadOf = (l: Level, k: StoreyLoad) => { void modelStore.model.groups; return storeyLoad(l, k); };
  let refused = $state<string | null>(null);
  function setLoad(l: Level, k: StoreyLoad, s: string) {
    const v = s.trim() === '' ? null : Number(s.trim().replace(',', '.'));
    if (v !== null && !Number.isFinite(v)) return;
    refused = setStoreyLoad(l, k, v) ? null : t(`building.storeys.noCase.${k}`);
  }
  const diaphragm = (l: Level) => { void modelStore.constraints; return hasDiaphragm(l); };
</script>

<div class="st-wrap">
  <table class="st" data-testid="storey-table">
    <thead>
      <tr>
        <th></th>
        <th>{t('building.storeys.name')}</th>
        <th title={t('building.storeys.heightHint')}>{t('building.storeys.height')} <span class="st-u">{lenUnit}</span></th>
        <th>{t('building.storeys.elevation')}</th>
        <th title={t('building.storeys.equalHint')}>{t('building.storeys.equal')}</th>
        <th title={t('building.storeys.loadsHint')}>CM · Q <span class="st-u">kN/m²</span></th>
        <th>{t('building.storeys.template')}</th>
        <th title={t('building.storeys.diaphragmHint')}>{t('building.storeys.diaphragm')}</th>
        <th></th>
      </tr>
    </thead>
    <tbody>
      {#each rows as l, i (l.id)}
        {@const h = heightOf(l)}
        {@const lowest = i === rows.length - 1}
        {@const tpl = own(l)}
        {@const from = tpl ? undefined : borrowed(l)}
        {@const active = activeZ !== null && Math.abs(activeZ - l.z) < 1e-6}
        <tr class:on={active} data-testid="storey-row-{l.name}">
          <td><input type="radio" name="st-active" checked={active} onchange={() => uiStore.setActiveLevel(l.z)} aria-label={tp('grid.workOn', { name: l.name })} data-testid="storey-activate-{l.name}" /></td>
          <td><input class="st-name" value={l.name} onchange={(e) => edit(l, { name: e.currentTarget.value.trim() || l.name })} aria-label={t('building.storeys.name')} data-testid="storey-name-{l.name}" /></td>
          <td>{#if h !== null}<input class="st-num" value={show(h)} onchange={(e) => setHeight(l, e.currentTarget.value)} aria-label={tp('building.storeys.heightOf', { name: l.name })} data-testid="storey-height-{l.name}" />{:else}<span class="st-dim">—</span>{/if}</td>
          <td><input class="st-num" value={show(sz * l.z)} onchange={(e) => setElevation(l, e.currentTarget.value)} aria-label={tp('building.storeys.elevationOf', { name: l.name })} data-testid="storey-z-{l.name}" /></td>
          <td>{#if !lowest}<input type="checkbox" checked={!!l.similarTo} onchange={(e) => setEqual(l, e.currentTarget.checked)} aria-label={tp('building.storeys.equalOf', { name: l.name })} data-testid="storey-equal-{l.name}" />{/if}</td>
          <td class="st-loads">
            <input class="st-num" value={loadOf(l, 'dead') ?? ''} placeholder="0" onchange={(e) => setLoad(l, 'dead', e.currentTarget.value)} aria-label={tp('building.storeys.deadOf', { name: l.name })} data-testid="storey-dead-{l.name}" />
            <input class="st-num" value={loadOf(l, 'live') ?? ''} placeholder="0" onchange={(e) => setLoad(l, 'live', e.currentTarget.value)} aria-label={tp('building.storeys.liveOf', { name: l.name })} data-testid="storey-live-{l.name}" />
          </td>
          <td class="st-tpl">
            {#if tpl}<button class="st-link" onclick={() => ontemplate(l)} title={tpl.name} data-testid="storey-template-{l.name}">{tpl.name}</button>
            {:else if from}<button class="st-link st-dim" onclick={() => ontemplate(l)} title={tp('building.storeys.borrowedHint', { name: from.name })} data-testid="storey-template-{l.name}">{tp('building.storeys.borrowed', { name: from.name })}</button>
            {:else}<button class="st-link" onclick={() => ontemplate(l)} data-testid="storey-template-{l.name}">+ {t('building.storeys.load')}</button>{/if}
          </td>
          <td>{#if !lowest}<input type="checkbox" checked={diaphragm(l)} onchange={(e) => setDiaphragm(l, e.currentTarget.checked)} aria-label={tp('building.storeys.diaphragmOf', { name: l.name })} data-testid="storey-diaphragm-{l.name}" />{/if}</td>
          <td class="st-act">
            <button class="st-x" onclick={() => insertAbove(l)} title={t('building.storeys.insert')} aria-label={t('building.storeys.insert')} data-testid="storey-insert-{l.name}">+</button>
            <button class="st-x" onclick={() => remove(l)} title={t('grid.remove')} aria-label={t('grid.remove')} data-testid="storey-remove-{l.name}">×</button>
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
  {#if refused}<p class="pk-warn" role="status">{refused}</p>{/if}
</div>

<style>
  .st-wrap { flex: 1; min-width: 0; overflow-x: auto; }
  .st { width: 100%; border-collapse: collapse; font-size: 0.68rem; }
  .st th { text-align: left; font-weight: 500; color: var(--st-text-3); padding: 1px 3px; white-space: nowrap; }
  .st td { padding: 1px 3px; white-space: nowrap; }
  .st tr.on td { background: color-mix(in srgb, var(--st-accent) 10%, transparent); }
  .st input { font: inherit; color: var(--st-text); background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: 3px; padding: 1px 3px; }
  .st input[type='checkbox'], .st input[type='radio'] { padding: 0; }
  .st-name { width: 4.2em; }
  .st-num { width: 3.4em; text-align: right; }
  .st-loads { display: flex; gap: 2px; }
  .st-u { font-weight: 400; color: var(--st-text-3); }
  .st-dim { color: var(--st-text-3); }
  .st-tpl { max-width: 6.5rem; overflow: hidden; text-overflow: ellipsis; }
  .st-link { border: none; background: none; color: var(--st-interactive, var(--st-accent)); padding: 0; font: inherit; cursor: pointer; max-width: 6.5rem; overflow: hidden; text-overflow: ellipsis; }
  .st-link.st-dim { color: var(--st-text-3); }
  .st-act { text-align: right; }
  .st-x { border: none; background: none; color: var(--st-text-3); cursor: pointer; padding: 0 3px; font-size: 0.85rem; }
  .st-x:hover { color: var(--st-text); }
</style>
