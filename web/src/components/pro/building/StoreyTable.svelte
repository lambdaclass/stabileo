<script lang="ts">
  /**
   * The storeys, top to bottom, as a table: the building in section down its first column, a band
   * per storey on its own row (the active one in the accent, the groups of equal storeys bracketed,
   * the ground under the lowest), then name, height to the next level, elevation, equal to the one
   * below, template and rigid diaphragm. A click on a band works on that storey. A storey's height
   * moves every level above it; its elevation moves only its own. Each change is one undo step. The
   * floor loads are given in «Review and loads».
   */
  import { modelStore, uiStore } from '../../../lib/store';
  import { t, tp } from '../../../lib/i18n';
  import { fmt, newLevelId, type Level } from '../../../lib/model/grid';
  import { masterOf } from '../../../lib/model/similar-storeys';
  import { storeyHeightOwned } from '../../../lib/store/storey-owner';
  import { withElevation } from '../../../lib/model/storeys';
  import { toDisplay, fromDisplay, unitLabel } from '../../../lib/utils/units';
  import { along } from '../../../lib/axes/display';
  import { underlayLevelFor } from '../../../lib/model/osnap';
  import { hasDiaphragm, setDiaphragm } from '../../../lib/model/building/storey-loads';

  let { levels, activeZ, ontemplate }: { levels: Level[]; activeZ: number | null; ontemplate: (level: Level) => void } = $props();

  const rows = $derived([...levels].reverse());
  /** The storeys of each group of equal ones, and its first and last, for the bracket down the section. */
  const groupRuns = $derived.by(() => {
    const runs: string[][] = [];
    for (let i = 0; i + 1 < levels.length; i++) {
      const l = levels[i]!, m = masterOf(levels, l.id);
      const inGroup = !!l.similarTo || levels.some((x) => x.similarTo === l.id);
      const last = runs[runs.length - 1];
      if (inGroup && last && masterOf(levels, last[0]!) === m) last.push(l.id);
      else if (inGroup) runs.push([l.id]);
    }
    return runs.filter((r) => r.length > 1);
  });
  const grouped = $derived(new Set(groupRuns.flat()));
  const groupTop = $derived(new Set(groupRuns.map((r) => r[r.length - 1]!)));
  const groupBottom = $derived(new Set(groupRuns.map((r) => r[0]!)));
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
    if (__PUBLIC_FEATURES__.buildingModes && storeyHeightOwned(l.id, h)) return;
    const d = h - old;
    setLevels(grid().levels.map((x) => (x.z > l.z + 1e-9 ? { ...x, z: x.z + d } : x)));
  }
  /** Elevations as the reader's vertical axis reads them, which may point down. */
  const sz = $derived(along(2).sign);
  function setElevation(l: Level, s: string) {
    const z = read(s);
    if (z === null) return;
    setLevels(withElevation(grid().levels, l.id, sz * z));
  }
  /** A storey over `l` as high as the one it splits off, every level above moved up by it. */
  function insertAbove(l: Level) {
    const h = heightOf(l) ?? 3;
    const name = `${l.name}+`;
    setLevels([...grid().levels.map((x) => (x.z > l.z + 1e-9 ? { ...x, z: x.z + h } : x)), { id: newLevelId(), name, z: l.z + h }]);
  }
  function remove(l: Level) { setLevels(grid().levels.filter((x) => x.id !== l.id)); }
  /** The foundation level: the one marked so, else none. Its depth is given below the lowest storey's level. */
  const foundation = $derived(levels.find((l) => l.foundation));
  const ground = $derived(levels.filter((l) => !l.foundation)[0]);
  function setFoundation(text: string) {
    const d = read(text);
    if (text.trim() === '') { if (foundation) remove(foundation); return; }
    if (d === null || d <= 0) return;
    if (!ground) return;
    const z = ground.z - d;
    if (foundation) edit(foundation, { z });
    else setLevels([...grid().levels, { id: newLevelId(), name: t('building.storeys.foundationName'), z, foundation: true }]);
  }
  function setEqual(l: Level, on: boolean) {
    const below = [...levels].reverse().find((x) => x.z < l.z - 1e-9);
    if (!below) return;
    edit(l, { similarTo: on ? masterOf(levels, below.id) : undefined });
  }

  const own = (l: Level) => modelStore.underlays.find((u) => u.levelId === l.id || (!u.levelId && Math.abs(u.z - l.z) < 1e-6));
  const borrowed = (l: Level) => { const z = underlayLevelFor(modelStore.underlays, l.z); return z !== null && Math.abs(z - l.z) > 1e-6 ? levels.find((x) => Math.abs(x.z - z) < 1e-6) : undefined; };
  const diaphragm = (l: Level) => { void modelStore.constraints; return hasDiaphragm(l); };
</script>

<div class="st-wrap">
  <label class="st-fdn" title={t('building.storeys.foundationHint')}>{t('building.storeys.foundation')}
    <input class="st-num" value={foundation && ground ? show(ground.z - foundation.z) : ''} placeholder="—" onchange={(e) => setFoundation(e.currentTarget.value)} data-testid="storey-foundation" /> {lenUnit} {t('building.storeys.foundationBelow')}
  </label>
  <table class="st" data-testid="storey-table">
    <thead>
      <tr>
        <th class="st-sec-h" title={t('building.storeys.sectionHint')}>{t('building.storeys.sectionShort')}</th>
        <th>{t('building.storeys.name')}</th>
        <th title={t('building.storeys.heightHint')}>{t('building.storeys.height')} <span class="st-u">{lenUnit}</span></th>
        <th>{t('building.storeys.elevation')}</th>
        <th title={t('building.storeys.equalHint')}>{t('building.storeys.equal')}</th>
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
          <td class="st-sec">
            <label class="st-band" class:on={active} class:roof={h === null} class:ground={lowest} class:grp={grouped.has(l.id)} class:grp-top={groupTop.has(l.id)} class:grp-bot={groupBottom.has(l.id)} class:fdn={!!l.foundation}
                   title={h === null ? `${t('building.storeys.roof')} · ${tp('grid.workOn', { name: l.name })}` : tp('grid.workOn', { name: l.name })}>
              <input class="st-vh" type="radio" name="st-active" checked={active} onchange={() => uiStore.setActiveLevel(l.z)} aria-label={tp('grid.workOn', { name: l.name })} data-testid="storey-activate-{l.name}" />
            </label>
          </td>
          <td><input class="st-name" value={l.name} onchange={(e) => edit(l, { name: e.currentTarget.value.trim() || l.name })} aria-label={t('building.storeys.name')} data-testid="storey-name-{l.name}" /></td>
          <td>{#if h !== null}<input class="st-num" value={show(h)} onchange={(e) => setHeight(l, e.currentTarget.value)} aria-label={tp('building.storeys.heightOf', { name: l.name })} data-testid="storey-height-{l.name}" />{:else}<span class="st-dim">—</span>{/if}</td>
          <td><input class="st-num" value={show(sz * l.z)} onchange={(e) => setElevation(l, e.currentTarget.value)} aria-label={tp('building.storeys.elevationOf', { name: l.name })} data-testid="storey-z-{l.name}" /></td>
          <td>{#if !lowest}<input type="checkbox" checked={!!l.similarTo} onchange={(e) => setEqual(l, e.currentTarget.checked)} aria-label={tp('building.storeys.equalOf', { name: l.name })} data-testid="storey-equal-{l.name}" />{/if}</td>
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
  .st-fdn { display: flex; align-items: center; gap: 4px; font-size: 0.66rem; color: var(--st-text-2); margin: 0 0 4px; }
  .st-sec { padding: 0 4px 0 0; width: 34px; }
  .st-band.fdn { background: repeating-linear-gradient(135deg, var(--st-surface-2) 0 3px, var(--st-hair-strong) 3px 4px); }
  .st-sec-h { font-size: 0.62rem; }
  .st-band { position: relative; display: block; width: 30px; height: 24px; cursor: pointer; border-bottom: 1.5px solid var(--st-hair-strong);
    background: var(--st-surface-2); }
  .st-band:hover { background: var(--st-surface-3); }
  .st-band.on { background: color-mix(in srgb, var(--st-accent) 35%, transparent); }
  .st-band.roof { background: none; border-bottom-color: var(--st-text-3); }
  .st-band.roof.on { background: color-mix(in srgb, var(--st-accent) 20%, transparent); }
  .st-band.ground { border-bottom: 1.5px dashed var(--st-text-3); }
  .st-band.grp::after { content: ''; position: absolute; right: -4px; top: 0; bottom: 0; border-right: 1px solid var(--st-text-3); }
  .st-band.grp-top::after { top: 3px; border-top: 1px solid var(--st-text-3); width: 3px; }
  .st-band.grp-bot::after { bottom: 3px; border-bottom: 1px solid var(--st-text-3); width: 3px; }
  .st-vh { position: absolute; opacity: 0; width: 100%; height: 100%; inset: 0; margin: 0; cursor: inherit; }
  .st td { vertical-align: middle; }
  .st-u { font-weight: 400; color: var(--st-text-3); }
  .st-dim { color: var(--st-text-3); }
  .st-tpl { max-width: 6.5rem; overflow: hidden; text-overflow: ellipsis; }
  .st-link { border: none; background: none; color: var(--st-interactive, var(--st-accent)); padding: 0; font: inherit; cursor: pointer; max-width: 6.5rem; overflow: hidden; text-overflow: ellipsis; }
  .st-link.st-dim { color: var(--st-text-3); }
  .st-act { text-align: right; }
  .st-x { border: none; background: none; color: var(--st-text-3); cursor: pointer; padding: 0 3px; font-size: 0.85rem; }
  .st-x:hover { color: var(--st-text); }
</style>
