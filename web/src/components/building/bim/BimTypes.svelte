<script lang="ts">
  import { t, tp } from '../../../lib/i18n';
  import { uiStore } from '../../../lib/store';
  import { architecture } from '../../../lib/store/architecture';
  import { constructionProps, type Construction, type Layer, type OpeningType } from '../../../lib/engine/architecture/architecture';
  import { unitQ } from '../../../lib/store/display-units.svelte';
  import { figure, saySize } from '../../../lib/building/format';
  import { newId } from '../../../lib/building/project';
  import { constructionInUse, openingTypeInUse, removeConstruction, removeOpeningType, saveConstruction, saveOpeningType } from '../../../lib/building/edit-architecture';
  import UnitInput from '../../UnitInput.svelte';

  const a = $derived(architecture());
  const KINDS = ['wall', 'floor', 'roof'] as const;
  let open = $state('');
  const put = (c: Construction, layers: Layer[]) => saveConstruction({ ...c, layers });
  const edit = (c: Construction, i: number, p: Partial<Layer>) => put(c, c.layers.map((l, k) => (k === i ? { ...l, ...p } : l)));
  const num = (e: Event) => { const v = Number((e.currentTarget as HTMLInputElement).value.replace(',', '.')); return Number.isFinite(v) && v >= 0 ? v : 0; };
  const unstated = (c: Construction) => c.layers.some((l) => !(l.density > 0));

  function copy(c: Construction) { const id = newId('t'); saveConstruction({ ...$state.snapshot(c), id, name: tp('bim.copyOf', { n: c.name }) }); open = id; }
  function drop(c: Construction) { if (!removeConstruction(c.id)) uiStore.toast(tp('bim.inUse', { n: constructionInUse(c.id) }), 'error'); }
  function saveType(x: OpeningType, p: Partial<OpeningType>) { const r = saveOpeningType({ ...x, ...p }); if (r) uiStore.toast(`${r.wall}: ${t(`bim.refused.${r.problem}`)}`, 'error'); }
  function copyType(x: OpeningType) { saveOpeningType({ ...$state.snapshot(x), id: newId('t'), name: tp('bim.copyOf', { n: x.name }) }); }
  function dropType(x: OpeningType) { if (!removeOpeningType(x.id)) uiStore.toast(tp('bim.inUse', { n: openingTypeInUse(x.id) }), 'error'); }
</script>

<div class="types" data-testid="bim-types">
  {#each KINDS as k (k)}
    <section>
      <h3>{t(`bim.types.${k}`)}</h3>
      {#each a.constructions.filter((c) => c.kind === k) as c (c.id)}
        {@const p = constructionProps(c)}
        <details open={open === c.id} ontoggle={(e) => { if (e.currentTarget.open) open = c.id; else if (open === c.id) open = ''; }} data-testid="type-{c.id}">
          <summary><span class="nm">{c.name}</span><span class="n">{saySize(p.thickness)}</span><span class="n">{unstated(c) ? '—' : `${figure(p.weight, 'areaLoad', 2)} ${unitQ('areaLoad')}`}</span><span class="stripe" aria-hidden="true">{#each c.layers as l, i (i)}<i style:flex-grow={Math.max(l.thickness, 0.004) * 1000} style:opacity={0.25 + 0.15 * (i % 4)}></i>{/each}</span></summary>
          <label class="name">{t('bim.name')}<input value={c.name} onchange={(e) => saveConstruction({ ...c, name: e.currentTarget.value.trim() || c.name })} /></label>
          <div class="wrap"><table>
            <thead><tr><th>{t('bim.layerLabel')}</th><th>{t('bim.thickness')}</th><th>{t('bim.density')}</th><th>λ</th><th></th></tr></thead>
            <tbody>{#each c.layers as l, i (i)}<tr>
              <td><input value={l.name} onchange={(e) => edit(c, i, { name: e.currentTarget.value })} aria-label={t('bim.layerLabel')} /></td>
              <td class="u"><UnitInput value={l.thickness} qty="sectionDim" onchange={(v) => { if (v > 0) edit(c, i, { thickness: v }); }} /></td>
              <td><input inputmode="decimal" value={l.density} onchange={(e) => edit(c, i, { density: num(e) })} aria-label={t('bim.density')} /></td>
              <td><input inputmode="decimal" value={l.lambda} onchange={(e) => edit(c, i, { lambda: num(e) })} aria-label="λ" /></td>
              <td><button class="mini" onclick={() => put(c, c.layers.filter((_, j) => j !== i))} disabled={c.layers.length < 2} aria-label={t('bim.delete')}>×</button></td>
            </tr>{/each}</tbody>
          </table></div>
          <div class="btns"><button onclick={() => put(c, [...c.layers, { name: t('bim.newLayer'), thickness: 0.02, lambda: 0, density: 0 }])}>{t('bim.addLayer')}</button><button onclick={() => copy(c)}>{t('bim.duplicate')}</button><button class="del" onclick={() => drop(c)}>{t('bim.delete')}</button></div>
        </details>
      {/each}
    </section>
  {/each}
  <section>
    <h3>{t('bim.types.openings')}</h3>
    <div class="wrap"><table class="op">
      <thead><tr><th>{t('bim.kindLabel')}</th><th>{t('bim.name')}</th><th>{t('bim.width')}</th><th>{t('bim.height')}</th><th>{t('bim.sill')}</th><th>{t('bim.leaves')}</th><th>{t('bim.operation')}</th><th></th></tr></thead>
      <tbody>{#each a.openingTypes ?? [] as x (x.id)}<tr>
        <td>{t(`bim.kind.${x.kind}`)}</td>
        <td><input value={x.name} onchange={(e) => saveType(x, { name: e.currentTarget.value.trim() || x.name })} aria-label={t('bim.name')} /></td>
        {#each ['width', 'height', 'sill'] as const as f (f)}<td class="u"><UnitInput value={x[f]} qty="length" onchange={(v) => { if (v > 0 || f === 'sill') saveType(x, { [f]: v }); }} /></td>{/each}
        <td><select value={String(x.leaves)} onchange={(e) => saveType(x, { leaves: e.currentTarget.value === '2' ? 2 : 1 })} aria-label={t('bim.leaves')}><option>1</option><option>2</option></select></td>
        <td><select value={x.operation} onchange={(e) => saveType(x, { operation: e.currentTarget.value as OpeningType['operation'] })} aria-label={t('bim.operation')}>{#each ['swing', 'sliding', 'fixed'] as o (o)}<option value={o}>{t(`bim.op.${o}`)}</option>{/each}</select></td>
        <td class="acts"><button class="mini" onclick={() => copyType(x)} aria-label={t('bim.duplicate')} title={t('bim.duplicate')}>⧉</button><button class="mini" onclick={() => dropType(x)} aria-label={t('bim.delete')} title={t('bim.delete')}>×</button></td>
      </tr>{/each}</tbody>
    </table></div>
  </section>
</div>

<style>
  .types { flex: 1; overflow: auto; padding: 14px 18px 30px; display: grid; gap: 18px; align-content: start; max-width: 940px; }
  section { min-width: 0; }
  h3 { margin: 0 0 8px; font-family: var(--st-display); font-size: 0.95rem; font-weight: 600; }
  details { border: 1px solid var(--st-hair); border-radius: var(--st-radius-lg); background: var(--st-surface); margin-bottom: 6px; }
  details[open] { padding-bottom: 12px; }
  summary { display: grid; grid-template-columns: 1fr 80px 110px 90px; align-items: center; gap: 10px; padding: 9px 12px; font-size: 0.8rem; cursor: pointer; list-style: none; }
  summary::-webkit-details-marker { display: none; }
  .nm { font-weight: 600; } .n { color: var(--st-text-2); text-align: right; font-variant-numeric: tabular-nums; }
  .stripe { display: flex; height: 14px; border: 1px solid var(--st-hair-strong); } .stripe i { background: var(--st-text); }
  .name { display: flex; align-items: center; gap: 10px; margin: 4px 12px 10px; font-size: 0.78rem; color: var(--st-text-2); } .name input { max-width: 320px; }
  .wrap { overflow-x: auto; margin: 0 12px; } section > .wrap { margin: 0; }
  table { border-collapse: collapse; font-size: 0.78rem; min-width: 100%; } th { text-align: left; color: var(--st-text-2); font-weight: 500; padding: 4px 6px; white-space: nowrap; } td { padding: 3px 6px; }
  input, select, .types :global(td input) { height: 28px; padding: 0 7px; font: inherit; color: var(--st-text); background: var(--st-surface-3); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); width: 100%; min-width: 64px; box-sizing: border-box; }
  td:first-child input { min-width: 150px; } .op td:nth-child(2) input { min-width: 100px; } .op td:nth-child(7) select { min-width: 124px; }
  .u { white-space: nowrap; } .types .u :global(input) { width: 78px; min-width: 0; } .u :global(.unit-label) { color: var(--st-text-2); }
  .btns { display: flex; flex-wrap: wrap; gap: 6px; margin: 10px 12px 0; }
  button { min-height: 28px; padding: 3px 11px; font: inherit; font-size: 0.77rem; color: var(--st-text); background: var(--st-surface-3); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); cursor: pointer; }
  button:hover:not(:disabled) { border-color: var(--st-interactive); } button:disabled { opacity: 0.4; cursor: default; }
  .mini { width: 28px; padding: 0; } .acts { white-space: nowrap; } .del { color: var(--st-danger); margin-left: auto; }
  @media (max-width: 767px) { .types { padding: 10px 10px 20px; } summary { grid-template-columns: 1fr 70px; } summary .n:nth-child(3), .stripe { display: none; } input, select, .types :global(td input) { height: 38px; font-size: 16px; } button { min-height: 40px; } .mini { width: 38px; } }
</style>
