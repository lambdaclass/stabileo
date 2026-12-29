<!-- Concentrated forces on tubes: the ones stated, and a form for another. -->
<script lang="ts">
  import { t, tp } from '../../../../lib/i18n';
  import { modelStore } from '../../../../lib/store';
  import { removeEntry, saveEntry } from '../../../../lib/store/special-elements';
  import { tubeLoadChecks } from '../../../../lib/store/tube-loads';
  import SteelMemberSheet from '../steel/SteelMemberSheet.svelte';

  const checks = $derived(tubeLoadChecks());
  const tubes = $derived([...modelStore.elements.values()].filter((e) => /^(RHS|CHS)$/i.test(modelStore.sections.get(e.sectionId)?.shape ?? '')).map((e) => e.id).sort((a, b) => a - b));
  let selected = $state<string | null>(null);
  let note = $state('');
  let f = $state<Record<string, string>>({ el: '', kind: 'transverse', x: '0', P: '', b1: '', t1: '', Fy1: '', N: '', walls: '2' });
  let side = $state(false), opposed = $state(false);
  const num = (s: string) => { const v = Number(s.replace(',', '.').replace('−', '-')); return s.trim() !== '' && Number.isFinite(v) ? v : undefined; };
  const stateKey = (s: string) => (s === 'ok' ? 'mat.state.ok' : s === 'nearLimit' ? 'mat.state.near' : s === 'fail' ? 'mat.state.fail' : 'mat.state.none');
  const needs = $derived(f.kind === 'transverse' ? ['b1', 't1', 'Fy1', 'N'] : ['t1', 'N']);
  const lengthOf = (id: number) => { const e = modelStore.elements.get(id)!, a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!; return Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0)); };
  function save() {
    const v = Object.fromEntries(['x', 'P', 'b1', 't1', 'Fy1', 'N'].map((k) => [k, num(f[k]!)])), positive = needs.filter((k) => k !== 'Fy1').every((k) => (v[k] ?? 0) > 0);
    if (!f.el || !v.P || (v.x ?? -1) < 0 || v.x! > lengthOf(Number(f.el)) + 1e-6 || !positive) { note = t('sel.ui.missing'); return; }
    const id = `tl-${Date.now().toString(36)}`;
    saveEntry('tubeLoads', { id, elementId: Number(f.el), kind: f.kind as 'transverse' | 'longitudinal' | 'cap', x: v.x!, P: v.P, t1: v.t1!, N: v.N!, ...(f.kind === 'transverse' ? { b1: v.b1!, ...(v.Fy1 && v.Fy1 > 0 ? { Fy1: v.Fy1 } : {}), ...(opposed ? { opposed } : {}) } : {}), ...(f.kind === 'cap' ? { walls: f.walls === '1' ? 1 as const : 2 as const } : {}), ...(side ? { side } : {}) });
    note = ''; selected = id;
  }
  const current = $derived(checks.find((c) => c.entry.id === selected) ?? null);
</script>

<details class="sf-sec" data-testid="sel-tube-loads">
  <summary>{t('sel.tubeLoads')} <span class="muted">· {tp('sfl.count', { n: checks.length })}</span></summary>
  <table class="sf-t"><tbody>
    {#each checks as c (c.entry.id)}
      <tr class:on={selected === c.entry.id} onclick={() => (selected = selected === c.entry.id ? null : c.entry.id)} data-testid="tube-load-row-{c.entry.id}">
        <td>{t('report.loadMember')} {c.entry.elementId} · x = {c.entry.x.toFixed(2)} m</td><td>{t(`sel.tubeLoads.${c.entry.kind}`)}</td><td>{c.entry.P.toFixed(1)} kN</td><td>{t(stateKey(c.status))}</td>
        <td><button class="link" onclick={(e) => { e.stopPropagation(); removeEntry('tubeLoads', c.entry.id); }}>{t('mat.timber.drop')}</button></td>
      </tr>
    {/each}
  </tbody></table>
  <div class="sf-form" data-testid="tube-load-form">
    <label>{t('sel.dowel.member')} <select bind:value={f.el} data-testid="tube-load-el"><option value="">—</option>{#each tubes as id (id)}<option value={String(id)}>{id}</option>{/each}</select></label>
    <label>{t('sel.hss.joint')} <select bind:value={f.kind} data-testid="tube-load-kind">{#each ['transverse', 'longitudinal', 'cap'] as k (k)}<option value={k}>{t(`sel.tubeLoads.${k}`)}</option>{/each}</select></label>
    <label>x (m) <input inputmode="decimal" bind:value={f.x} /></label>
    <label>{t('sel.tubeLoads.P')} <input inputmode="decimal" bind:value={f.P} data-testid="tube-load-P" /></label>
    {#each needs as k (k)}<label>{t(`sel.tubeLoads.${k}`)} <input inputmode="decimal" bind:value={f[k]} data-testid="tube-load-{k}" /></label>{/each}
    {#if f.kind === 'cap'}<label>{t('sel.tubeLoads.walls')} <select bind:value={f.walls}><option value="1">1</option><option value="2">2</option></select></label>{/if}
    {#if f.kind === 'transverse'}<label>{t('sel.tubeLoads.opposed')} <input type="checkbox" bind:checked={opposed} /></label>{/if}
    <label>{t('sel.tubeLoads.side')} <input type="checkbox" bind:checked={side} /></label>
    <button onclick={save} data-testid="tube-load-save">{t('sfl.add')}</button>
  </div>
  {#if note}<p class="muted">{note}</p>{/if}
  {#if current}<SteelMemberSheet rows={current.rows} note={t('sel.note.tubeLoads')} />{/if}
</details>
