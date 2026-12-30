<script lang="ts">
  import { heldWords } from '../../../lib/store/combination-gaps.svelte';
  import { num } from '../../../lib/steel-sheets/format';
  import { t, tp } from '../../../lib/i18n';
  import { SHEET_COLUMNS, columnRatios } from '../../../lib/steel-sheets/columns';
  import { pieceName } from '../../../lib/steel-sheets/names';
  import type { SheetPiece, SteelSheet } from '../../../lib/steel-sheets/sheet';
  import type { MemberVerdict } from '../../../lib/steel-sheets/checkers';
  import type { Proposal } from '../../../lib/steel-sheets/proposals';
  import { cardTable } from '../../../lib/ui/card-table';
  import SteelPieceDetail from './SteelPieceDetail.svelte';
  import Tip from './Tip.svelte';
  import { noProposalReason } from '../../../lib/steel-sheets/no-proposal';

  /** `selected`: the pieces picked for a change in bulk, by key. */
  let { pieces, sheet, proposals, validated, openKey = $bindable<string | null>(null), selected = $bindable<ReadonlySet<string>>(new Set()), onleave }: {
    pieces: readonly SheetPiece[];
    sheet: SteelSheet;
    proposals: ReadonlyMap<string, Proposal | null>;
    validated: boolean;
    openKey?: string | null;
    selected?: ReadonlySet<string>;
    onleave: () => void;
  } = $props();
  const allOn = $derived(pieces.length > 0 && pieces.every((p) => selected.has(p.key)));
  function toggleAll() { selected = allOn ? new Set([...selected].filter((k) => !pieces.some((p) => p.key === k))) : new Set([...selected, ...pieces.map((p) => p.key)]); }
  function toggle(key: string) { const next = new Set(selected); if (next.has(key)) next.delete(key); else next.add(key); selected = next; }

  const f2 = (x: number) => num(x, 2);
  const tone = (r: number | null) => (r === null ? 'none' : r > 1 ? 'fail' : r > 0.95 ? 'warn' : validated ? 'ok' : 'prov');
  const said = $derived(heldWords(t));
  const verdictKey = (v: MemberVerdict) => (v === 'ok' && !validated ? 'steelSheet.verdict.provisional' : `steelSheet.verdict.${v}`);
  const COLS = 11 + SHEET_COLUMNS.length;
  let wrapW = $state(0);
</script>

<div class="spt-wrap" bind:clientWidth={wrapW}>
  <table class="spt st-cards" use:cardTable data-testid="steel-piece-table">
    <thead>
      <tr>
        <th class="ck"><input type="checkbox" checked={allOn} onchange={toggleAll} aria-label={t('steelSheet.bulk.selectAll')} data-testid="steel-select-all" /></th>
        <th>{t('steelSheet.col.piece')}</th><th>{t('steelSheet.col.fn')}</th><th>{t('steelSheet.col.level')}</th><th>{t('steelSheet.col.profile')}</th><th>{t('steelSheet.col.grade')}</th>
        <th class="n">L</th><th class="n"><span class="th-tip">Lb ↑ / ↓ <Tip text={t('steelSheet.bracing.colHint')} /></span></th>
        {#each SHEET_COLUMNS as c (c)}<th class="n">{t(`steelSheet.col.${c}`)}</th>{/each}
        <th class="n">{t('steelSheet.col.ratio')}</th><th>{t('steelSheet.col.governs')}</th><th>{t('steelSheet.col.proposal')}</th>
      </tr>
    </thead>
    <tbody>
      {#each pieces as p (p.key)}
        {@const cols = columnRatios(p)}
        {@const prop = proposals.get(p.groupKey)}
        {@const g = p.governing?.governing}
        <tr class="row {p.verdict}" class:open={openKey === p.key} onclick={() => (openKey = openKey === p.key ? null : p.key)} data-testid="steel-piece-row" data-key={p.key} data-verdict={p.verdict}>
          <td class="ck"><input type="checkbox" checked={selected.has(p.key)} onclick={(e) => e.stopPropagation()} onchange={() => toggle(p.key)} aria-label={pieceName(p, t)} data-testid="steel-select-{p.key}" /></td>
          <td class="nm"><button type="button" aria-expanded={openKey === p.key}>{pieceName(p, t)}</button></td>
          <td class="dim" data-testid="steel-piece-fn">{t(`steelSheet.fn.${p.fn}`)}</td>
          <td>{p.level ?? '—'}</td>
          <td class="pf">{p.sectionName}</td>
          <td>{p.gradeName}</td>
          <td class="n">{f2(p.length)}</td>
          <td class="n" data-testid="steel-piece-lb-{p.key}">{f2(p.flanges.top.Lb)} / {f2(p.flanges.bottom.Lb)}</td>
          {#each SHEET_COLUMNS as c (c)}<td class="n r {tone(cols[c])}" data-testid="steel-piece-{p.key}-{c}">{cols[c] === null ? '—' : f2(cols[c]!)}</td>{/each}
          <td class="n r {tone(p.ratio)} big" data-testid="steel-piece-ratio">{p.ratio === null ? '—' : f2(p.ratio)}</td>
          <td class="gv">{#if g}{g.clause}{#if g.combination}<span class="dim"> · {g.combination}</span>{/if}{:else}<span class="dim">{said(verdictKey(p.verdict))}</span>{/if}</td>
          <td class="pr" data-testid="steel-piece-proposal" data-ratio={prop?.kind === 'change' ? prop.ratio : undefined} data-depth={prop?.kind === 'change' ? prop.profile.h : undefined}>
            {#if prop?.kind === 'change'}
              {@const dKg = (prop.profile.weight - p.kgPerM) * p.cutLength}
              <span class="tag">P</span> {prop.profile.name} <span class="dim">{prop.ratio === null ? '' : f2(prop.ratio)} · {dKg >= 0 ? '+' : ''}{num(dKg, 1)} kg</span>
            {:else if prop?.kind === 'keep'}<span class="dim">{t('steelSheet.proposal.keep')}</span>
            {:else if prop?.kind === 'none'}<span class="none-why"><span class="bad">{t('steelSheet.proposal.none')}</span><Tip warn text={noProposalReason(sheet.groups.find((x) => x.key === p.groupKey), tp)} testid="steel-piece-none-why" /></span>
            {:else if p.profile}<span class="dim">…</span>
            {:else}<span class="dim">—</span>{/if}
          </td>
        </tr>
        {#if openKey === p.key}
          <tr class="detail"><td colspan={COLS}><div class="detail-in" style:width={wrapW ? `${wrapW}px` : null}><SteelPieceDetail piece={p} {sheet} proposal={prop ?? null} {validated} {onleave} /></div></td></tr>
        {/if}
      {/each}
    </tbody>
  </table>
</div>
<p class="spt-note">{tp('steelSheet.tableNote', { n: pieces.length })}</p>

<style>
  .spt-wrap { overflow-x: auto; }
  .spt { width: 100%; border-collapse: collapse; font-size: 0.74rem; font-variant-numeric: tabular-nums; }
  .spt th { text-align: left; font-weight: 500; font-size: 0.64rem; letter-spacing: 0.04em; text-transform: uppercase; color: var(--st-text-3); padding: 6px 6px; border-bottom: 1px solid var(--st-hair-strong); white-space: nowrap; position: sticky; top: 0; background: var(--st-surface); }
  .spt td { padding: 5px 6px; border-bottom: 1px solid var(--st-hair); white-space: nowrap; }
  .spt .n { text-align: right; }
  .ck { width: 22px; }
  .th-tip, .none-why { display: inline-flex; align-items: center; gap: 4px; }
  .row { cursor: pointer; }
  .row:hover { background: var(--st-surface-2); }
  .row.fail { background: var(--st-danger-bg); }
  .row.incomplete, .row.skipped { background: var(--st-warn-bg); }
  .row.open { background: var(--st-selected-bg); }
  .nm button { background: none; border: 0; padding: 0; font: inherit; font-weight: 600; color: var(--st-text); cursor: pointer; }
  .nm button:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 2px; }
  .pf { font-weight: 500; }
  .r.fail { color: var(--st-red-text); font-weight: 600; }
  .r.warn { color: var(--st-amber-text); }
  .r.prov { color: var(--st-provisional-text); }
  .r.ok { color: var(--st-ok); }
  .r.none { color: var(--st-text-3); }
  .big { font-weight: 600; }
  .dim { color: var(--st-text-3); }
  .bad { color: var(--st-red-text); }
  .tag { display: inline-block; font-size: 0.62rem; font-weight: 700; padding: 0 4px; border-radius: 3px; background: var(--st-accent-fill); color: var(--st-text-on-accent); }
  .detail > td { padding: 0; background: var(--st-surface-2); white-space: normal; }
  .detail-in { position: sticky; left: 0; box-sizing: border-box; }
  .spt-note { margin: 6px 0 0; font-size: 0.68rem; color: var(--st-text-3); }
</style>
