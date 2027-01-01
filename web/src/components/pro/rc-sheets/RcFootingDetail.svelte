<script lang="ts">
  import { planAxis, heightName, heightValue } from '../../../lib/axes/plan-names';
  import { t, tp } from '../../../lib/i18n';
  import { modelStore, uiStore } from '../../../lib/store';
  import { rcSheetsData, setAdopted } from '../../../lib/store/rc-sheets.svelte';
  import { FOOTING_DIAMETERS, setFootingSetup, writableFooting, writeFootingToModel } from '../../../lib/store/rc-sheets-footings';
  import { groupsLabel, stirrupsLabel } from '../../../lib/rc-sheets/bars';
  import { lineRowStatus } from '../../../lib/rc-sheets/beam-line';
  import RcLineSvg from './RcLineSvg.svelte';
  import { isBanded, meshText } from '../../../lib/rc-sheets/footing-mesh';
  import { FOOTING_BALANCES, FOOTING_POSITIONS, FOOTING_SOLUTIONS, type FootingAdopted, type FootingBalance, type FootingMesh, type FootingPosition, type FootingRow, type FootingSolution } from '../../../lib/rc-sheets/footing-types';
  import type { SheetCode } from '../../../lib/rc-sheets/types';
  import { commitNumber } from './number-edit';
  import RcFootingSvg from './RcFootingSvg.svelte';
  import RcFootingGroupSvg from './RcFootingGroupSvg.svelte';

  let { row, code }: { row: FootingRow; code: SheetCode } = $props();
  const DOWELS = [12, 16, 20, 25, 32];

  // A number box cleared or typed past its limits takes the nearest limit: a size or spacing of 0 would stall the drawings.
  const num = (e: Event) => Number((e.currentTarget as HTMLSelectElement).value);
  const copy = (): FootingAdopted => JSON.parse(JSON.stringify(row.adopted));
  const lifts = (dir: 'x' | 'y') => row.verifications.some((v) => v.label === `rcSheets.v.footLifted${dir.toUpperCase()}`);
  const patch = (p: Partial<FootingAdopted>) => setAdopted(row.key, { ...copy(), ...p });
  const mesh = (dir: 'x' | 'y', p: Partial<FootingMesh>) => {
    const m = { ...row.adopted[dir], ...p };
    if (!(m.spacing > 0)) m.spacing = 0.2;
    patch({ [dir]: m });
  };
  const cmOf = (m: number) => Math.round(m * 1000) / 10;
  const setup = $derived.by(() => { void modelStore.designData; return rcSheetsData().footingSetup?.[row.key] ?? {}; });
  const position = $derived<FootingPosition>(row.edge?.position ?? 'centred');
  const setPosition = (v: string) => setFootingSetup(row.key, { ...setup, position: v === 'auto' ? undefined : (v as FootingPosition) });
  const setBalance = (v: string) => setFootingSetup(row.key, { ...setup, balance: v as FootingBalance });
  const memberKeys = $derived(row.demand.group?.members.map((m) => m.key) ?? (row.demand.carried ? [row.key, row.demand.carried.key] : [row.key]));
  const solution = $derived.by(() => { void modelStore.designData; const all = rcSheetsData().footingSetup ?? {}; return memberKeys.map((k) => all[k]?.solution).find(Boolean) ?? 'auto'; });
  function setSolution(v: string) {
    const all = rcSheetsData().footingSetup ?? {};
    for (const k of memberKeys) setFootingSetup(k, { ...(all[k] ?? {}), solution: v === 'auto' ? undefined : (v as FootingSolution) });
    setAdopted(row.key, null);
  }
  const strapSize = (axis: 'x' | 'y', p: { b?: number; h?: number }) => {
    const s = row.edge?.straps.find((x) => x.axis === axis);
    if (!s) return;
    patch({ straps: { ...(row.adopted.straps ?? {}), [axis]: { b: p.b ?? s.b, h: p.h ?? s.h } } });
  };
  function toModel() {
    writeFootingToModel(row);
    uiStore.toast(tp('rcSheets.foot.written', { name: row.name }), 'success');
  }
</script>

<div class="rfd">
  {#if row.B > 0 && !row.uncovered}
    <div class="rce" data-testid="rc-footing-solution">
      <fieldset>
        <legend>{t('rcSheets.foot.solution')}</legend>
        <label><span>{t(row.group ? `rcSheets.footKind.${row.group.kind}` : row.combined ? 'rcSheets.footKind.combined' : 'rcSheets.footKind.isolated')}</span>
          <select value={solution} onchange={(e) => setSolution(e.currentTarget.value)} data-testid="rc-footing-solution-select">
            <option value="auto">{t('rcSheets.foot.solutionAuto')}</option>
            {#each FOOTING_SOLUTIONS as s (s)}<option value={s}>{t(`rcSheets.footSol.${s}`)}</option>{/each}
          </select>
        </label>
        {#if row.group}<span class="hint" data-testid="rc-footing-group-why">{t(`rcSheets.footWhy.${row.group.reason}`)}</span>{/if}
        <span class="hint">{t('rcSheets.foot.founding')} {heightName()} = {(Math.round(heightValue(row.founding) * 100) / 100).toString()} m{#if row.pedestal > 1e-3} · {t('rcSheets.foot.pedestal')} {cmOf(row.pedestal)} cm{/if}</span>
      </fieldset>
    </div>
  {/if}
  {#if row.B > 0 && !row.combined && !row.group}
    <div class="rce" data-testid="rc-footing-setup">
      <fieldset>
        <legend>{t('rcSheets.foot.kind')}</legend>
        <label><span>{t('rcSheets.foot.position')}</span>
          <select value={setup.position ?? 'auto'} onchange={(e) => setPosition(e.currentTarget.value)} data-testid="rc-footing-position">
            <option value="auto">{t('rcSheets.foot.auto')}</option>
            {#each FOOTING_POSITIONS as p (p)}<option value={p}>{t(`rcSheets.footPos.${p}`)}</option>{/each}
          </select>
        </label>
        {#if position !== 'centred'}
          <label><span>{t('rcSheets.foot.balance')}</span>
            <select value={row.edge?.balance ?? 'strap'} onchange={(e) => setBalance(e.currentTarget.value)} data-testid="rc-footing-balance">
              {#each FOOTING_BALANCES as b (b)}<option value={b}>{t(`rcSheets.footBal.${b}`)}</option>{/each}
            </select>
          </label>
        {/if}
      </fieldset>
      {#each row.edge?.ties ?? [] as ti (ti.axis)}
        <fieldset data-testid="rc-footing-tie">
          <legend>{t('rcSheets.footFig.tie')} {planAxis(ti.axis)}{ti.partner ? ` → ${ti.partner.name}` : ''}</legend>
          <span class="hint">{tp('rcSheets.foot.tieSummary', { b: cmOf(ti.b), h: cmOf(ti.h), n: ti.count, dia: ti.dia, tu: Math.round(ti.Tu), H: (Math.round(ti.H * 100) / 100).toString() })}</span>
        </fieldset>
      {/each}
      {#each row.edge?.straps ?? [] as st (st.axis)}
        <fieldset data-testid="rc-footing-strap-editor">
          <legend>{t('rcSheets.footFig.strap')} {planAxis(st.axis)} → {st.partner}</legend>
          {#if st.group === undefined}
            <label><span>b · h</span>
              <input type="number" min="15" max="100" step="5" value={cmOf(st.b)} onchange={(e) => commitNumber(e.currentTarget, cmOf(st.b), value => strapSize(st.axis, { b: value / 100 }))} />
              <input type="number" min="25" max="250" step="5" value={cmOf(st.h)} onchange={(e) => commitNumber(e.currentTarget, cmOf(st.h), value => strapSize(st.axis, { h: value / 100 }))} /><span>cm</span>
            </label>
          {:else}
            <span class="hint">{tp('rcSheets.foot.strapInModel', { name: st.line?.name ?? '' })}</span>
          {/if}
          {#if st.line}
            {@const sa = st.line.adopted}
            <span class="hint" data-testid="rc-footing-strap-bars">{groupsLabel([sa.top])} · {groupsLabel([sa.bottom])} · {[...new Set((sa.stirrups ?? []).map((x) => stirrupsLabel(x)))].join(' · ')} · {t(`rcSheets.status.${lineRowStatus(st.line, st.beam ? [st.beam] : [])}`)}</span>
          {/if}
        </fieldset>
      {/each}
    </div>
  {/if}
  {#if !row.uncovered && row.B > 0}
    <div class="rce" data-testid="rc-footing-editor">
      <fieldset>
        <legend>{t('rcSheets.foot.size')}</legend>
        {#each [['B', 'B'], ['L', 'L'], ['h', 'h']] as const as [k, lab] (k)}
          <label><span>{lab}</span><input type="number" min={k === 'h' ? 20 : 40} max={k === 'h' ? 250 : 1500} step="5" value={cmOf(row.adopted[k])} data-testid="rc-footing-{k}" onchange={(e) => commitNumber(e.currentTarget, cmOf(row.adopted[k]), value => patch({ [k]: value / 100 }))} /><span>cm</span></label>
        {/each}
        <label><span>eB · eL</span>
          <input type="number" min="-500" max="500" step="5" value={cmOf(row.adopted.ex)} onchange={(e) => commitNumber(e.currentTarget, cmOf(row.adopted.ex), value => patch({ ex: value / 100 }))} />
          <input type="number" min="-500" max="500" step="5" value={cmOf(row.adopted.ey)} onchange={(e) => commitNumber(e.currentTarget, cmOf(row.adopted.ey), value => patch({ ey: value / 100 }))} /><span>cm</span>
        </label>
      </fieldset>
      {#each ['x', 'y'] as const as dir (dir)}
        {@const m = row.adopted[dir]}
        <fieldset>
          <legend>{t(`rcSheets.foot.mesh.${dir}`)}</legend>
          <label>
            <select value={m.dia} aria-label={t('rcSheets.ed.dia')} data-testid="rc-footing-dia-{dir}" onchange={(e) => mesh(dir, { dia: num(e) })}>
              {#each FOOTING_DIAMETERS as d (d)}<option value={d}>Ø{d}</option>{/each}
            </select>
            <span>c/</span>
            <input type="number" min="5" max="40" step="2.5" value={cmOf(m.spacing)} aria-label={t('rcSheets.ed.spacing')} data-testid="rc-footing-s-{dir}" onchange={(e) => commitNumber(e.currentTarget, cmOf(m.spacing), value => mesh(dir, { spacing: value / 100 }))} />
            <span>cm</span>
          </label>
          {#if isBanded(dir, row.adopted.B, row.adopted.L) && !row.group}
            <label><span>{t('rcSheets.foot.outer')}</span>
              <input type="number" min="5" max="40" step="2.5" value={cmOf(m.outer ?? m.spacing)} onchange={(e) => commitNumber(e.currentTarget, cmOf(m.outer ?? m.spacing), value => mesh(dir, { outer: value / 100 }))} /><span>cm</span>
            </label>
          {/if}
        </fieldset>
      {/each}
      {#if row.adopted.top && row.combined}
        {@const tm = row.adopted.top}
        <fieldset>
          <legend>{t('rcSheets.foot.top')}</legend>
          <label>
            <select value={tm.dia} aria-label={t('rcSheets.ed.dia')} onchange={(e) => patch({ top: { ...tm, dia: num(e) } })}>
              {#each FOOTING_DIAMETERS as d (d)}<option value={d}>Ø{d}</option>{/each}
            </select>
            <span>c/</span>
            <input type="number" min="5" max="40" step="2.5" value={cmOf(tm.spacing)} aria-label={t('rcSheets.ed.spacing')} onchange={(e) => commitNumber(e.currentTarget, cmOf(tm.spacing), value => patch({ top: { ...tm, spacing: value / 100 } }))} />
            <span>cm</span>
          </label>
        </fieldset>
      {/if}
      {#if !row.cap}
        {#each ['x', 'y'] as const as dir (dir)}
          {@const tm = row.adopted.tops?.[dir] ?? (lifts(dir) ? { dia: 0, spacing: 0.2 } : null)}
          {#if tm}
            <fieldset>
              <legend>{t('rcSheets.foot.top')} {planAxis(dir)}</legend>
              <label>
                <select value={tm.dia} aria-label={t('rcSheets.ed.dia')} data-testid="rc-footing-top-{dir}" onchange={(e) => patch({ tops: { ...(row.adopted.tops ?? {}), [dir]: { ...tm, dia: num(e) } } })}>
                  {#if !(tm.dia > 0)}<option value={0}>—</option>{/if}
                  {#each FOOTING_DIAMETERS as d (d)}<option value={d}>Ø{d}</option>{/each}
                </select>
                <span>c/</span>
                <input type="number" min="5" max="40" step="2.5" value={cmOf(tm.spacing)} aria-label={t('rcSheets.ed.spacing')} onchange={(e) => commitNumber(e.currentTarget, cmOf(tm.spacing), value => patch({ tops: { ...(row.adopted.tops ?? {}), [dir]: { ...tm, spacing: value / 100 } } }))} />
                <span>cm</span>
              </label>
            </fieldset>
          {/if}
        {/each}
      {/if}
      {#if row.group}
        {#if row.adopted.extra?.length}
          <fieldset data-testid="rc-footing-extra">
            <legend>{t('rcSheets.foot.extra')}</legend>
            {#each row.adopted.extra as e, i (i)}<span class="hint">{planAxis(e.dir)} {t(`rcSheets.foot.face.${e.face}`)} · {meshText(e.mesh)} · {cmOf(e.hi - e.lo)} cm</span>{/each}
          </fieldset>
        {/if}
      {/if}
      {#if row.adopted.dowels && !row.group}
        {@const dw = row.adopted.dowels}
        <fieldset>
          <legend>{t('rcSheets.foot.dowels')}</legend>
          <label>
            <input type="number" min="4" max="40" step="1" value={dw.count} aria-label={t('rcSheets.ed.count')} onchange={(e) => commitNumber(e.currentTarget, dw.count, value => patch({ dowels: { ...dw, count: value } }), true)} />
            <select value={dw.dia} aria-label={t('rcSheets.ed.dia')} onchange={(e) => patch({ dowels: { ...dw, dia: num(e) } })}>
              {#each DOWELS as d (d)}<option value={d}>Ø{d}</option>{/each}
            </select>
          </label>
        </fieldset>
      {/if}
      <div class="rce-actions">
        {#if row.isAdopted}
          <button type="button" class="rcs-btn" onclick={() => setAdopted(row.key, null)}>{t('rcSheets.useProposal')}</button>
        {:else}
          <span class="hint">{t('rcSheets.showingProposal')}</span>
          <button type="button" class="rcs-btn" onclick={() => setAdopted(row.key, row.proposed, false)} data-testid="rc-footing-adopt">{t('rcSheets.adoptProposal')}</button>
        {/if}
        {#if writableFooting(row)}
          <button type="button" class="rcs-btn" onclick={toModel} title={t('rcSheets.foot.toModelHint')} data-testid="rc-footing-to-model">{t(row.demand.footing ? 'rcSheets.foot.toModel' : 'rcSheets.foot.newInModel')}</button>
        {/if}
      </div>
    </div>
  {/if}
  {#if row.B > 0}<div class="rcw-secs">{#if row.group}<RcFootingGroupSvg {row} {code} />{:else}<RcFootingSvg {row} {code} />{/if}</div>{/if}
  {#each (row.edge?.straps ?? []).filter((st) => st.line) as st (st.axis)}
    <div class="rcw-secs" data-testid="rc-footing-strap-line"><RcLineSvg line={st.line!} foundation /></div>
  {/each}
</div>

<style>
  .rce { display: flex; flex-wrap: wrap; gap: 8px; align-items: flex-start; margin-bottom: 8px; }
  fieldset { border: 1px solid var(--st-hair); border-radius: 6px; padding: 4px 8px 6px; margin: 0; display: flex; flex-direction: column; gap: 4px; }
  legend { font-size: 0.66rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: var(--st-text-2); padding: 0 4px; }
  label { display: flex; align-items: center; gap: 4px; font-size: 0.72rem; color: var(--st-text); }
  label span { color: var(--st-text-2); }
  input[type='number'] { width: 4.6em; }
  input, select { font-size: 0.72rem; background: var(--st-surface); color: var(--st-text); border: 1px solid var(--st-hair); border-radius: 4px; padding: 1px 3px; }
  .rce-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; align-self: center; }
  .hint { font-size: 0.7rem; color: var(--st-text-3); }
  .rcs-btn { font-size: 0.72rem; border: 1px solid var(--st-hair); background: var(--st-surface-2); color: var(--st-text); border-radius: 4px; padding: 3px 8px; cursor: pointer; }
  .rcw-secs { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 8px; margin: 6px 0 8px; }
</style>
