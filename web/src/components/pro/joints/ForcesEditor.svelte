<script lang="ts">
  /**
   * The forces the joint is analysed for: one combination at a time, each member's N, Vy, Vz, Mx,
   * My and Mz at the joint in its own axes, as the frame analysis gives them at that end. The ones
   * read from the model are shown as read; a copy of one, or a new one, is typed.
   */
  import { t, tp } from '../../../lib/i18n';
  import { balanced, imbalance } from '../../../lib/joint-study/balance';
  import type { Forces6, JointCase, JointStudy } from '../../../lib/joint-study/study';

  let { study, onchange, onrefresh, onpick, bearing = null }: { study: JointStudy; onchange: (cases: JointCase[]) => void; onrefresh?: () => void; onpick?: (id: string | null) => void; /** The member the joint bears on, which takes what the forces leave out of balance. */ bearing?: number | null } = $props();

  const COLUMNS = ['N', 'Vy', 'Vz', 'Mx', 'My', 'Mz'] as const;
  const UNITS = ['kN', 'kN', 'kN', 'kN·m', 'kN·m', 'kN·m'];
  let picked = $state<string | null>(null);
  const current = $derived(study.cases.find((c) => c.id === picked) ?? study.cases[0] ?? null);
  $effect(() => { onpick?.(current?.id ?? null); });
  const off = $derived(current ? imbalance(study.members, current.forces) : null);
  const offForce = $derived(off ? Math.hypot(...off.force) : 0), offMoment = $derived(off ? Math.hypot(...off.moment) : 0);
  const bearer = $derived(study.members.find((m) => m.id === bearing) ?? null);
  function balance() {
    if (!current || current.fromModel || !bearer) return;
    onchange(study.cases.map((c) => (c.id === current.id ? { ...c, forces: { ...c.forces, [bearer.id]: balanced(study.members, c.forces, bearer.id) } } : c)));
  }
  const name = (c: JointCase) => c.name || t('jointFe.allLoads');
  const fmt = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2));
  const freshId = () => { let k = study.cases.length + 1; while (study.cases.some((c) => c.id === `c${k}`)) k++; return `c${k}`; };

  function add(from: JointCase | null) {
    const id = freshId();
    const forces = from ? JSON.parse(JSON.stringify(from.forces)) as Record<number, Forces6> : {};
    onchange([...study.cases, { id, name: from ? tp('jointStudy.forces.copyOf', { name: name(from) }) : tp('jointStudy.forces.default', { n: study.cases.length + 1 }), forces }]);
    picked = id;
  }
  function edit(member: number, k: number, raw: string) {
    if (!current || current.fromModel) return;
    const v = Number(raw.replace(',', '.'));
    if (!Number.isFinite(v)) return;
    const row = [...(current.forces[member] ?? [0, 0, 0, 0, 0, 0])] as Forces6;
    row[k] = v;
    onchange(study.cases.map((c) => (c.id === current.id ? { ...c, forces: { ...c.forces, [member]: row } } : c)));
  }
  function rename(raw: string) {
    if (!current || current.fromModel || !raw.trim()) return;
    onchange(study.cases.map((c) => (c.id === current.id ? { ...c, name: raw.trim() } : c)));
  }
  function remove() {
    if (!current) return;
    onchange(study.cases.filter((c) => c.id !== current.id));
    picked = null;
  }
</script>

<section class="fe" data-testid="joint-forces">
  <div class="fe-bar">
    <select value={current?.id ?? ''} onchange={(e) => (picked = e.currentTarget.value)} aria-label={t('jointFe.combination')} data-testid="joint-forces-case">
      {#each study.cases as c (c.id)}<option value={c.id}>{name(c)}{c.fromModel ? ` · ${t('jointStudy.forces.model')}` : ''}</option>{/each}
    </select>
    <button type="button" class="fe-btn" onclick={() => add(null)} data-testid="joint-forces-add">+ {t('jointStudy.forces.add')}</button>
    {#if current}<button type="button" class="fe-btn" onclick={() => add(current)} data-testid="joint-forces-copy">{t('jointStudy.forces.copy')}</button>{/if}
    {#if current}<button type="button" class="fe-btn" onclick={remove} data-testid="joint-forces-remove">{t('jointStudy.forces.remove')}</button>{/if}
    {#if onrefresh}<button type="button" class="fe-btn" onclick={onrefresh} title={t('jointStudy.forces.refresh.hint')} data-testid="joint-forces-refresh">{t('jointStudy.forces.refresh')}</button>{/if}
  </div>
  {#if current}
    {#if !current.fromModel}
      <label class="fe-name">{t('jointStudy.forces.name')} <input value={current.name} onchange={(e) => rename(e.currentTarget.value)} data-testid="joint-forces-name" /></label>
    {:else}
      <p class="fe-note">{t('jointStudy.forces.fromModel')}</p>
    {/if}
    <div class="fe-scroll">
      <table>
        <thead><tr><th></th>{#each COLUMNS as col, k (col)}<th>{col}<small>{UNITS[k]}</small></th>{/each}</tr></thead>
        <tbody>
          {#each study.members as m (m.id)}
            {@const row = current.forces[m.id] ?? [0, 0, 0, 0, 0, 0]}
            <tr data-testid="joint-forces-row" data-member={m.id}>
              <th scope="row">{m.name}</th>
              {#each COLUMNS as col, k (col)}
                <td>
                  {#if current.fromModel}<span>{fmt(row[k]!)}</span>
                  {:else}<input type="text" inputmode="decimal" value={row[k]} onchange={(e) => edit(m.id, k, e.currentTarget.value)} aria-label={`${m.name} ${col}`} data-testid="joint-force-{col}" />{/if}
                </td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    {#if offForce > 0.5 || offMoment > 0.05}
      <div class="fe-off" data-testid="joint-forces-imbalance">
        <p>{tp(bearer ? 'jointStudy.forces.imbalance' : 'jointStudy.forces.imbalanceFree', { force: offForce.toFixed(1), moment: offMoment.toFixed(2), name: bearer?.name ?? '' })}</p>
        {#if bearer && !current.fromModel}<button type="button" class="fe-btn" onclick={balance} data-testid="joint-forces-balance">{tp('jointStudy.forces.balance', { name: bearer.name })}</button>{/if}
      </div>
    {/if}
    <p class="fe-note">{t('jointStudy.forces.convention')}</p>
  {:else}
    <p class="fe-note">{t('jointStudy.forces.none')}</p>
  {/if}
</section>

<style>
  .fe-off { display: flex; flex-direction: column; gap: 6px; padding: 8px; border: 1px solid var(--st-warn); border-radius: 6px; font-size: 0.78rem; color: var(--st-warn); }
  .fe-off p { margin: 0; line-height: 1.35; }
  .fe-off .fe-btn { align-self: flex-start; }
  .fe { display: flex; flex-direction: column; gap: 8px; }
  .fe-bar { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .fe-bar select { flex: 1; min-width: 8rem; }
  .fe-btn { font: inherit; font-size: 0.72rem; padding: 2px 8px; border: 1px solid var(--st-hair-strong); border-radius: 4px; background: var(--st-surface-2); color: var(--st-text); cursor: pointer; }
  .fe-btn:hover { border-color: var(--st-accent); }
  .fe-name { display: flex; align-items: center; gap: 6px; color: var(--st-text-2); font-size: 0.72rem; }
  .fe-name input { flex: 1; }
  .fe-note { margin: 0; color: var(--st-text-3); font-size: 0.68rem; line-height: 1.45; }
  .fe-scroll { overflow-x: auto; }
  table { border-collapse: collapse; width: 100%; font-size: 0.74rem; font-variant-numeric: tabular-nums; }
  th, td { padding: 3px 4px; border-bottom: 1px solid var(--st-hair); text-align: right; white-space: nowrap; }
  thead th { color: var(--st-text-2); font-weight: 600; }
  thead small { display: block; font-weight: 400; color: var(--st-text-3); font-size: 0.62rem; }
  tbody th { text-align: left; font-weight: 600; color: var(--st-text); }
  td input { width: 4.6rem; text-align: right; }
  input, select { font: inherit; font-size: 0.74rem; padding: 2px 4px; border: 1px solid var(--st-hair-strong); border-radius: 3px; background: var(--st-surface); color: var(--st-text); }
  input:focus-visible, select:focus-visible, button:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
</style>
