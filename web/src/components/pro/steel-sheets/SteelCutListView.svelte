<script lang="ts">
  /**
   * The cut list: identical pieces under one mark, in the view chosen at the top (by mark, grouped
   * by profile or by level), every piece a link to its sheet; then the sums by profile with the
   * waste, the bars each profile is bought in, and the sums by family.
   */
  import { num } from '../../../lib/steel-sheets/format';
  import { t, tp } from '../../../lib/i18n';
  import { modelStore } from '../../../lib/store';
  import { cutSettings, setCutSettings } from '../../../lib/store/steel-sheets.svelte';
  import { cutList, STOCK_LENGTHS, type CutMark, type CutPiece } from '../../../lib/steel-sheets/cut-list';
  import { cutListCsv, cutPiecesOf } from '../../../lib/steel-sheets/export';
  import { markName } from '../../../lib/steel-sheets/names';
  import { downloadText } from '../../../lib/store/file';
  import type { SheetPiece } from '../../../lib/steel-sheets/sheet';

  let { pieces, onopen, stale = false, validated = false }: { pieces: readonly SheetPiece[]; onopen: (p: SheetPiece) => void; stale?: boolean; validated?: boolean } = $props();

  const VIEWS = ['mark', 'profile', 'level'] as const;
  let view = $state<(typeof VIEWS)[number]>('mark');
  let folded = $state<Set<string>>(new Set());
  const settings = $derived.by(() => { void modelStore.designData; return cutSettings(); });
  const byKey = $derived(new Map(pieces.map((p) => [p.key, p])));
  const cut = $derived(cutPiecesOf(pieces, t));
  const list = $derived(cutList(cut, settings));
  const unverified = $derived(cut.filter((p) => p.verdict === 'fail' || p.verdict === 'incomplete').length);
  const stateKey = (v: CutMark['verdict']) => (v === 'ok' && !validated ? 'steelSheet.verdict.provisional' : `steelSheet.verdict.${v}`);
  const groups = $derived.by((): Array<{ id: string; title: string; marks: CutMark[] }> => {
    if (view === 'mark') return [{ id: 'all', title: '', marks: list.marks }];
    const key = (m: CutMark) => (view === 'profile' ? `${m.profile} · ${m.grade}` : m.pieces[0]?.level ?? '—');
    const out = new Map<string, CutMark[]>();
    for (const m of list.marks) {
      if (view === 'level') {
        const byLevel = new Map<string, CutPiece[]>();
        for (const p of m.pieces) { const l = p.level ?? '—'; byLevel.set(l, [...(byLevel.get(l) ?? []), p]); }
        for (const [l, ps] of byLevel) out.set(l, [...(out.get(l) ?? []), { ...m, count: ps.length, pieces: ps, kg: m.unitKg * ps.length, paint: m.paint === null ? null : (m.paint / m.count) * ps.length }]);
      } else out.set(key(m), [...(out.get(key(m)) ?? []), m]);
    }
    return [...out].map(([id, marks]) => ({ id, title: id, marks }));
  });
  const f2 = (x: number) => num(x, 2);
  const f3 = (x: number) => num(x, 3);
  const f0 = (x: number) => num(x, 0);
  function toggle(id: string) { const n = new Set(folded); if (n.has(id)) n.delete(id); else n.add(id); folded = n; }
  function onWaste(e: Event) { const x = Number((e.currentTarget as HTMLInputElement).value); if (Number.isFinite(x) && x >= 0 && x <= 50) setCutSettings({ waste: x / 100 }); }
</script>

<section class="scl" data-testid="steel-cut-list" data-view={view}>
  <div class="bar">
    <div class="views" role="tablist" aria-label={t('steelSheet.cut.view')}>
      {#each VIEWS as v (v)}<button type="button" role="tab" aria-selected={view === v} class:on={view === v} onclick={() => { view = v; folded = new Set(); }} data-testid="steel-cut-view-{v}">{t(`steelSheet.cut.view.${v}`)}</button>{/each}
    </div>
    <label>{t('steelSheet.cut.waste')} <input type="number" min="0" max="50" step="1" value={Math.round(settings.waste * 1000) / 10} onchange={onWaste} data-testid="steel-cut-waste" /></label>
    <label>{t('steelSheet.cut.stock')}
      <select value={settings.stock} onchange={(e) => setCutSettings({ stock: Number(e.currentTarget.value) })} data-testid="steel-cut-stock">
        {#each STOCK_LENGTHS as s (s)}<option value={s}>{s} m</option>{/each}
      </select>
    </label>
    <button type="button" class="btn" onclick={() => downloadText(cutListCsv(list, t, (v) => t(stateKey(v))), `${t('steelSheet.tab.cut')}.csv`, 'text/csv')} disabled={!list.marks.length || stale} title={stale ? t('steelSheet.exportStale') : undefined} data-testid="steel-cut-csv">{t('steelSheet.exportCsv')}</button>
  </div>
  <p class="note">{t('steelSheet.cut.note')}</p>
  {#if unverified}<p class="warn" role="alert" data-testid="steel-cut-unverified">{tp('steelSheet.cut.unverified', { n: unverified })}</p>{/if}

  {#if !list.marks.length}
    <p class="note" data-testid="steel-cut-empty">{t('steelSheet.cut.empty')}</p>
  {:else}
    <table class="tbl" data-testid="steel-cut-table">
      <thead><tr>
        <th>{t('steelSheet.cut.mark')}</th><th>{t('steelSheet.col.profile')}</th><th>{t('steelSheet.col.grade')}</th><th class="n">{t('steelSheet.cut.count')}</th>
        <th class="n">{t('steelSheet.cut.cutLength')}</th><th class="n">{t('steelSheet.cut.totalLength')}</th><th class="n">kg/m</th><th class="n">kg</th><th class="n">{t('steelSheet.cut.paint')}</th><th>{t('steelSheet.cut.pieces')}</th><th>{t('steelSheet.cut.state')}</th>
      </tr></thead>
      {#each groups as g (g.id)}
        {@const open = !folded.has(g.id)}
        <tbody data-testid="steel-cut-group">
          {#if g.title}
            <tr class="gh"><td colspan="11"><button type="button" class="fold" aria-expanded={open} onclick={() => toggle(g.id)}>{open ? '▾' : '▸'} {g.title}</button>
              <span class="dim">{tp('steelSheet.cut.groupSum', { n: g.marks.reduce((s, m) => s + m.count, 0), kg: f0(g.marks.reduce((s, m) => s + m.kg, 0)) })}</span></td></tr>
          {/if}
          {#if open}
            {#each g.marks as m (`${m.role}${m.index}${m.pieces[0]?.key}`)}
              <tr data-testid="steel-cut-mark">
                <td class="mk">{markName(m, t)}</td><td>{m.profile}</td><td>{m.grade}</td><td class="n">{m.count}</td>
                <td class="n">{f3(m.cutLength)}</td><td class="n">{f2(m.cutLength * m.count)}</td><td class="n">{f2(m.kgPerM)}</td><td class="n">{f0(m.kg)}</td><td class="n">{m.paint === null ? '—' : f2(m.paint)}</td>
                <td class="pcs">{#each m.pieces as p (p.key)}{@const sp = byKey.get(p.key)}{#if sp}<button type="button" class="link" onclick={() => onopen(sp)} title={tp('steelSheet.cut.openPiece', { name: p.name })} data-testid="steel-cut-piece">{p.name}</button>{/if}{/each}</td>
                <td class="st {m.verdict}" data-testid="steel-cut-state">{t(stateKey(m.verdict))}</td>
              </tr>
            {/each}
          {/if}
        </tbody>
      {/each}
      <tfoot><tr class="sum"><td colspan="3">{t('steelSheet.cut.total')}</td><td class="n">{list.total.count}</td><td></td><td></td><td></td><td class="n" data-testid="steel-cut-total-kg">{f0(list.total.kg)}</td><td class="n">{list.total.paint === null ? '—' : f2(list.total.paint)}</td><td></td><td></td></tr></tfoot>
    </table>

    <h4>{t('steelSheet.cut.purchase')}</h4>
    <table class="tbl" data-testid="steel-cut-purchase">
      <thead><tr><th>{t('steelSheet.col.profile')}</th><th>{t('steelSheet.col.grade')}</th><th class="n">{t('steelSheet.cut.count')}</th><th class="n">{t('steelSheet.cut.totalLength')}</th>
        <th class="n">kg</th><th class="n">{tp('steelSheet.cut.withWaste', { pct: f0(settings.waste * 100) })}</th><th class="n">{tp('steelSheet.cut.bars', { L: settings.stock })}</th><th class="n">{t('steelSheet.cut.offcut')}</th></tr></thead>
      <tbody>
        {#each list.profiles as p (`${p.profile}|${p.grade}`)}
          <tr data-testid="steel-cut-profile">
            <td>{p.profile}</td><td>{p.grade}</td><td class="n">{p.count}</td><td class="n">{f2(p.length)}</td><td class="n">{f0(p.kg)}</td><td class="n">{f0(p.kgWithWaste)}</td>
            <td class="n" data-testid="steel-cut-bars">{p.bars.length}{#if p.tooLong.length}<span class="bad"> +{p.tooLong.length}</span>{/if}</td>
            <td class="n">{f2(p.bars.reduce((s, b) => s + b.offcut, 0))}</td>
          </tr>
          {#if p.tooLong.length}<tr><td colspan="8" class="bad">{tp('steelSheet.cut.tooLong', { n: p.tooLong.length, names: p.tooLong.map((x) => x.name).join(', ') })}</td></tr>{/if}
        {/each}
      </tbody>
      <tfoot><tr class="sum"><td colspan="4">{t('steelSheet.cut.total')}</td><td class="n">{f0(list.total.kg)}</td><td class="n">{f0(list.total.kgWithWaste)}</td><td class="n">{list.total.bars}</td><td></td></tr></tfoot>
    </table>

    <h4>{t('steelSheet.cut.byRole')}</h4>
    <table class="tbl small">
      <tbody>
        {#each list.roles as r (r.role)}<tr><td>{t(`steelSheet.role.${r.role}`)}</td><td class="n">{r.count}</td><td class="n">{f0(r.kg)} kg</td></tr>{/each}
      </tbody>
    </table>
  {/if}
</section>

<style>
  .warn { margin: 0; padding: 5px 8px; border-radius: 4px; background: color-mix(in srgb, var(--st-warn) 12%, transparent); color: var(--st-text); }
  .st.fail { color: var(--st-danger); }
  .st.incomplete { color: var(--st-warn); }
  .scl { display: flex; flex-direction: column; gap: 8px; font-size: 0.74rem; }
  .bar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
  .views { display: flex; gap: 2px; }
  .views button { font: inherit; font-size: 0.74rem; padding: 4px 10px; border: 1px solid var(--st-hair-strong); background: var(--st-surface); color: var(--st-text-2); cursor: pointer; }
  .views button:first-child { border-radius: 4px 0 0 4px; }
  .views button:last-child { border-radius: 0 4px 4px 0; }
  .views button.on { background: var(--st-selected-bg); color: var(--st-text); border-color: var(--st-interactive); }
  label { display: inline-flex; align-items: center; gap: 4px; color: var(--st-text-2); }
  input, select { font: inherit; font-size: 0.74rem; height: 26px; width: 64px; background: var(--st-bg); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 4px; }
  select { width: auto; }
  .btn { font: inherit; font-size: 0.74rem; border: 1px solid var(--st-hair-strong); background: var(--st-surface-2); color: var(--st-text); border-radius: 4px; padding: 4px 10px; cursor: pointer; }
  .btn:disabled { opacity: 0.5; }
  .views button:focus-visible, .btn:focus-visible, input:focus-visible, select:focus-visible, .link:focus-visible, .fold:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
  .note { margin: 0; color: var(--st-text-3); font-size: 0.7rem; }
  h4 { margin: 8px 0 0; font-size: 0.7rem; letter-spacing: 0.05em; text-transform: uppercase; color: var(--st-text-3); font-weight: 600; }
  .tbl { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  .tbl.small { width: auto; min-width: 280px; }
  .tbl th { text-align: left; font-weight: 500; font-size: 0.64rem; letter-spacing: 0.04em; text-transform: uppercase; color: var(--st-text-3); padding: 5px 6px; border-bottom: 1px solid var(--st-hair-strong); white-space: nowrap; }
  .tbl td { padding: 4px 6px; border-bottom: 1px solid var(--st-hair); }
  .n { text-align: right; white-space: nowrap; }
  .mk { font-weight: 600; white-space: nowrap; }
  .gh td { background: var(--st-surface-2); }
  .fold { background: none; border: 0; font: inherit; font-weight: 600; color: var(--st-text); cursor: pointer; padding: 0; margin-right: 8px; }
  .dim { color: var(--st-text-3); }
  .pcs { display: flex; flex-wrap: wrap; gap: 4px; }
  .link { background: none; border: 0; padding: 0 2px; font: inherit; color: var(--st-interactive); cursor: pointer; text-decoration: underline; }
  .sum td { font-weight: 600; border-top: 1px solid var(--st-hair-strong); }
  .bad { color: var(--st-red-text); }
</style>
