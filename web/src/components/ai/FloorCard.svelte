<script lang="ts">
  import { t, tp, i18n } from '../../lib/i18n';
  import { te } from '../../lib/i18n/engine-text';
  import { planAxis, planOrder, type PlanDir } from '../../lib/axes/plan-names';
  import { dimText, fmtAt, toQ, toVolume, unitQ, volumeUnit } from '../../lib/store/display-units.svelte';
  import InfoTip from '../InfoTip.svelte';
  import { FLOOR_OBJECTIVES, type FloorBrief, type FloorObjective } from '../../lib/ai/knowledge/floors/brief';
  import { floorOptions, rankFloors, type FloorOption } from '../../lib/ai/knowledge/floors/options';
  import type { KnowledgeCode } from '../../lib/ai/knowledge/rules';
  import type { FloorSystem } from '../../lib/ai/knowledge/floors/catalogue';

  let { brief, code, objective, taken = null, busy = false, onRank, onTake }: {
    brief: FloorBrief;
    code: KnowledgeCode;
    objective: FloorObjective;
    /** The option the draft on the canvas is, while it is pending. */
    taken?: string | null;
    busy?: boolean;
    onRank: (o: FloorObjective) => void;
    onTake: (id: string) => void;
  } = $props();

  const num = (v: number, d: number) => v.toLocaleString(i18n.locale, { maximumFractionDigits: d, minimumFractionDigits: d });
  const list = (v: readonly number[]) => v.map((x) => toQ(x, 'length').toLocaleString(i18n.locale, { maximumFractionDigits: 2 })).join(' + ');
  const dim = (m: number) => Number(dimText(m)).toLocaleString(i18n.locale);
  const load = (v: number, d: number) => { const said = fmtAt(v, 'areaLoad', d); return num(Number(said), said.split('.')[1]?.length ?? 0); };
  const spans = (d: PlanDir) => list(d === 'x' ? brief.spansX : brief.spansY);
  const perArea = (m3: number) => toVolume(m3) / toQ(1, 'planArea');
  const answer = $derived(floorOptions(brief, code));
  const ranked = $derived(rankFloors(answer.options, objective));
  const nameOf = (s: FloorSystem, along?: 'x' | 'y') => (along ? tp('floors.along', { system: t(`floors.name.${s.id}`), axis: planAxis(along) }) : t(`floors.name.${s.id}`));
  const left = (s: FloorSystem) => tp('floors.left', { list: s.needs.map((n) => t(`floors.need.${n}`)).join(', ') });
  const sizes = (o: FloorOption) => {
    const columns = [...new Set(Object.values(o.columnsM).filter((v) => v > 0))].sort((a, b) => a - b).map(dim).join(' / ');
    const beams = o.beams && [...new Set([o.beams.x, o.beams.y].map((b) => `${dim(b.b)} × ${dim(b.h)}`))].join(' / ');
    return beams ? tp('floors.sizes.beams', { slab: dim(o.slabM), beams, columns, u: unitQ('sectionDim') }) : tp('floors.sizes.flat', { slab: dim(o.slabM), columns, u: unitQ('sectionDim') });
  };
</script>

<div class="floors" data-testid="ai-floors">
  <p class="line" data-testid="ai-floors-brief">{tp('floors.brief', { x: spans(planOrder()[0]), y: spans(planOrder()[1]), n: brief.storeys, h: num(toQ(brief.storeyM, 'length'), 2), d: load(brief.deadKnM2, 2), l: load(brief.liveKnM2, 2), u: unitQ('length'), q: unitQ('areaLoad') })}</p>
  {#if brief.assumed.length}<p class="line warn" data-testid="ai-floors-assumed">{tp('floors.assumed', { list: brief.assumed.map((a) => t(`floors.assumed.${a}`)).join(', ') })}</p>{/if}
  {#if ranked.length}
    <label class="rank">{t('compare.rankBy')}
      <select value={objective} disabled={busy} onchange={(e) => onRank(e.currentTarget.value as FloorObjective)} data-testid="ai-floors-rank">
        {#each FLOOR_OBJECTIVES as o (o)}<option value={o}>{t(`floors.objective.${o}`)}</option>{/each}
      </select>
      <InfoTip text={t('floors.hint')} />
    </label>
    <table>
      <thead><tr><th>{t('compare.option')}</th><th class="n">{t('floors.col.depth')}</th><th class="n">{volumeUnit()}/{unitQ('planArea')}</th><th class="n">{unitQ('areaLoad')}</th><th></th></tr></thead>
      <tbody>
        {#each ranked as o, k (o.id)}
          <tr class:first={k === 0} data-testid="ai-floors-row-{k}">
            <td>
              <span class="label">{nameOf(o.system, o.along)}</span>
              {#if k === 0}<span class="badge">{tp('floors.first', { objective: t(`floors.objective.${objective}`) })}</span>{/if}
              <span class="note">{sizes(o)}</span>
              {#if o.punching !== undefined}<span class="note">{tp('floors.punching', { r: num(100 * o.punching, 0) })}</span>{/if}
              <span class="note warn">{left(o.system)}</span>
            </td>
            <td class="n">{dim(o.floorM)} {unitQ('sectionDim')}</td>
            <td class="n">{num(perArea(o.concreteM), 3)}</td>
            <td class="n">{load(o.ownKnM2, 1)}</td>
            <td class="act">
              {#if taken === o.id}<span class="taken">{t('compare.taken')}</span>
              {:else}<button type="button" class="take" disabled={busy} onclick={() => onTake(o.id)} aria-label="{t('compare.take')}: {nameOf(o.system, o.along)}" data-testid="ai-floors-take-{k}">{t('compare.take')}</button>{/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  {:else}
    <p class="line warn" data-testid="ai-floors-none">{t('floors.none')}</p>
  {/if}
  {#if answer.conceptual.length}
    <details data-testid="ai-floors-conceptual">
      <summary>{t('floors.conceptual')}</summary>
      {#each answer.conceptual as c (c.system.id)}
        <p class="line"><b>{nameOf(c.system)}</b>{c.depthM ? ` · ${tp('floors.conceptual.depth', { a: dim(c.depthM[0]), b: dim(c.depthM[1]), u: unitQ('sectionDim') })}` : ''}. {left(c.system)}</p>
      {/each}
    </details>
  {/if}
  {#if answer.refused.length}
    <details data-testid="ai-floors-refused" open={!ranked.length}>
      <summary>{t('floors.refused')}</summary>
      {#each answer.refused as r (`${r.system.id}.${r.along ?? ''}`)}<p class="line">{nameOf(r.system, r.along)}: {te(r.reason)}</p>{/each}
    </details>
  {/if}
</div>

<style>
  .floors { align-self: stretch; display: flex; flex-direction: column; gap: 0.45rem; margin-top: 0.35rem; padding: 0.55rem 0.65rem; border: 1px solid var(--st-hair-strong); border-radius: 6px; background: var(--st-surface-2); font-size: 0.7rem; color: var(--st-text); overflow-x: auto; }
  .line { margin: 0; line-height: 1.4; }
  .warn { color: var(--st-warn); }
  .rank { display: flex; align-items: center; gap: 0.4rem; color: var(--st-text-2); }
  .rank select { font: inherit; color: var(--st-text); background: var(--st-surface); border: 1px solid var(--st-hair-strong); border-radius: 5px; padding: 0.15rem 0.3rem; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-weight: 500; font-size: 0.6rem; color: var(--st-text-3); padding: 0.2rem 0.3rem; border-bottom: 1px solid var(--st-hair); }
  td { padding: 0.35rem 0.3rem; border-bottom: 1px solid var(--st-hair); vertical-align: top; }
  .n { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .label { display: block; }
  .badge { display: inline-block; margin-top: 0.15rem; font-size: 0.58rem; color: var(--st-text-2); }
  .note { display: block; margin-top: 0.15rem; font-size: 0.58rem; color: var(--st-text-3); }
  .note.warn { color: var(--st-warn); }
  .act { text-align: right; white-space: nowrap; }
  .take { padding: 0.2rem 0.5rem; font: inherit; border-radius: 5px; border: 1px solid var(--st-hair-strong); background: none; color: var(--st-text); cursor: pointer; }
  .take:hover:not(:disabled) { border-color: var(--st-text-3); }
  .take:disabled { opacity: 0.55; cursor: default; }
  .taken { font-size: 0.6rem; color: var(--st-ok); }
  summary { cursor: pointer; color: var(--st-text-2); }
  details .line { margin-top: 0.3rem; }
  @media (pointer: coarse) { .take, .rank select, summary { min-height: 44px; } }
</style>
