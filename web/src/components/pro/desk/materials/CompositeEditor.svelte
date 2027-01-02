<!-- The steel members made composite: filled or encased columns, beams under a slab. -->
<script lang="ts">
  import { untrack } from 'svelte';
  import InfoTip from '../../../InfoTip.svelte';
  import { t, tp } from '../../../../lib/i18n';
  import { modelStore } from '../../../../lib/store';
  import { caseNameShown } from '../../../../lib/axes/case-names';
  import { patchDesignData } from '../../../../lib/store/design-data';
  import { steelMembers } from '../../../../lib/store/composite-members';
  import { compositeRegulation } from '../../../../lib/store/composite-check';
  import { castingCases } from '../../../../lib/store/composite-stage';
  import type { CompositeSpec } from '../../../../lib/engine/design/materials/composite';

  let { open: startsOpen = false, onsaved }: { open?: boolean; onsaved?: (memberId: number) => void } = $props();
  let shown = $state(untrack(() => startsOpen));
  const members = $derived(steelMembers());
  const num = (s: string) => { const v = Number(String(s).replace(',', '.')); return Number.isFinite(v) && v > 0 ? v : undefined; };
  const nbrComposite = $derived(compositeRegulation().code === 'nbr-8800');
  let member = $state<number | null>(null);
  let ckind = $state<'none' | CompositeSpec['kind']>('none');
  let cf = $state<Record<string, string>>({ fc: '25', b: '0.4', h: '0.4', as: '', fy: '420', bEff: '1.5', tc: '0.12', n: '', d: '19', fu: '450', hs: '', hF: '', tp: '', ribs: 'perpendicular', perRib: '1', asT: '', construction: '' });
  function pick(id: number) {
    member = id;
    const c = (modelStore.elements.get(id) as { composite?: CompositeSpec } | undefined)?.composite;
    ckind = c?.kind ?? 'none';
    if (c) cf = { ...cf, fc: String(c.fc), ...(c.kind === 'encased' ? { b: String(c.b), h: String(c.h), as: c.rebar ? String(c.rebar.as * 1e4) : '', fy: String(c.rebar?.fy ?? 420) } : {}), ...(c.kind === 'beam' ? { bEff: String(c.bEff), tc: String(c.tc), n: c.studs ? String(c.studs.count) : '', d: c.studs ? String(c.studs.d * 1000) : '19', fu: String(c.studs?.fu ?? 450), hs: c.studs?.h ? String(Math.round(c.studs.h * 1e6) / 1e3) : '', hF: c.deck ? String(c.deck.hF) : '', tp: c.precast ? String(c.precast.h) : '', ribs: c.deck?.ribs ?? 'perpendicular', perRib: String(c.deck?.perRib ?? 1), asT: c.asT !== undefined ? String(c.asT * 1e4) : '', construction: c.construction ?? '' } : {}) };
  }
  const casting = $derived(castingCases());
  function setCasting(id: number, on: boolean) {
    const ids = [...casting].filter((x) => x !== id);
    patchDesignData({ composite: { beforeHardening: on ? [...ids, id] : ids } });
  }
  function saveComposite() {
    if (member === null) return;
    const fc = num(cf.fc!) ?? 25;
    const spec: CompositeSpec | undefined = ckind === 'none' ? undefined
      : ckind === 'filled' ? { kind: 'filled', fc }
      : ckind === 'encased' ? { kind: 'encased', fc, b: num(cf.b!) ?? 0.4, h: num(cf.h!) ?? 0.4, ...(num(cf.as!) ? { rebar: { as: num(cf.as!)! / 1e4, fy: num(cf.fy!) ?? 420 } } : {}) }
      : { kind: 'beam', fc, bEff: num(cf.bEff!) ?? 1, tc: num(cf.tc!) ?? 0.1, ...(num(cf.n!) ? { studs: { count: Math.round(num(cf.n!)!), d: (num(cf.d!) ?? 19) / 1000, fu: num(cf.fu!) ?? 450, ...(num(cf.hs!) ? { h: num(cf.hs!)! / 1000 } : {}) } } : {}),
        ...(num(cf.hF!) ? { deck: { hF: num(cf.hF!)!, ribs: cf.ribs === 'parallel' ? 'parallel' as const : 'perpendicular' as const, perRib: Math.max(1, Math.round(num(cf.perRib!) ?? 1)) } } : num(cf.tp!) ? { precast: { h: num(cf.tp!)! } } : {}), ...(num(cf.asT!) ? { asT: num(cf.asT!)! / 1e4 } : {}), ...(cf.construction ? { construction: cf.construction as 'shored' | 'unshored' } : {}) };
    modelStore.setElementDesign(member, { composite: spec });
    onsaved?.(member);
  }
</script>

  <details class="me-sec" bind:open={shown} data-testid="mat-composite">
    <summary>{t('mat.composite.title')}<InfoTip text={t('mat.composite.hint')} /> <span class="muted">· {tp('mat.composite.count', { n: members.filter((e) => (e as { composite?: unknown }).composite).length })}</span></summary>
    <label class="me-row">{t('mat.member')}
      <select value={member ?? ''} onchange={(e) => pick(Number(e.currentTarget.value))} data-testid="mat-composite-member">
        <option value="" disabled>—</option>
        {#each members as e (e.id)}<option value={e.id}>{e.name || `${e.id}`} · {modelStore.sections.get(e.sectionId)?.name ?? ''}{(e as { composite?: unknown }).composite ? ' ◆' : ''}</option>{/each}
      </select>
    </label>
    {#if member !== null}
      <div class="me-form">
        <label>{t('mat.composite.kind')}
          <select bind:value={ckind} data-testid="mat-composite-kind">
            <option value="none">{t('mat.composite.none')}</option><option value="filled">{t('mat.composite.filled')}</option>
            <option value="encased">{t('mat.composite.encased')}</option><option value="beam">{t('mat.composite.beam')}</option>
          </select>
        </label>
        {#if ckind !== 'none'}<label>{nbrComposite ? 'fck' : "f'c"} (MPa) <input inputmode="decimal" bind:value={cf.fc} data-testid="mat-composite-fc" /></label>{/if}
        {#if ckind === 'encased'}
          <label>b (m) <input inputmode="decimal" bind:value={cf.b} /></label><label>h (m) <input inputmode="decimal" bind:value={cf.h} /></label>
          <label>{t('mat.composite.rebar')} <input inputmode="decimal" bind:value={cf.as} /></label><label>fy (MPa) <input inputmode="decimal" bind:value={cf.fy} /></label>
        {:else if ckind === 'beam'}
          <label>{t('mat.composite.bEff')} <input inputmode="decimal" bind:value={cf.bEff} data-testid="mat-composite-beff" /></label><label>{t('mat.composite.tc')} <input inputmode="decimal" bind:value={cf.tc} /></label>
          <label>{t('mat.composite.studs')} <input inputmode="numeric" bind:value={cf.n} /></label><label>Ø (mm) <input inputmode="decimal" bind:value={cf.d} /></label><label>Fu (MPa) <input inputmode="decimal" bind:value={cf.fu} /></label>
          {#if nbrComposite && num(cf.n!)}<label><span>{t('mat.composite.studHeight')}<InfoTip text={t('mat.composite.studHeightHint')} /></span> <input inputmode="decimal" bind:value={cf.hs} data-testid="mat-composite-stud-height" /></label>{/if}
          {#if !num(cf.tp!)}<label>{t('mat.composite.deck')} <input inputmode="decimal" bind:value={cf.hF} data-testid="mat-composite-deck" /></label>{/if}
          {#if !num(cf.hF!)}<label><span>{t('mat.composite.precast')}<InfoTip text={t('mat.composite.precastHint')} /></span> <input inputmode="decimal" bind:value={cf.tp} data-testid="mat-composite-precast" /></label>{/if}
          {#if num(cf.hF!)}
            <label>{t('mat.composite.ribs')} <select bind:value={cf.ribs} data-testid="mat-composite-ribs"><option value="perpendicular">{t('mat.composite.ribsAcross')}</option><option value="parallel">{t('mat.composite.ribsAlong')}</option></select></label>
            {#if cf.ribs !== 'parallel'}<label>{t('mat.composite.perRib')} <input inputmode="numeric" bind:value={cf.perRib} /></label>{/if}
          {/if}
          {#if nbrComposite}<label>{t('mat.composite.asT')} <input inputmode="decimal" bind:value={cf.asT} data-testid="mat-composite-ast" /></label>
            <label>{t('mat.composite.construction')} <select bind:value={cf.construction} data-testid="mat-composite-construction"><option value="">{t('mat.composite.unstated')}</option><option value="shored">{t('mat.composite.shored')}</option><option value="unshored">{t('mat.composite.unshored')}</option></select></label>
            {#if cf.construction === 'unshored'}
              <fieldset class="me-cases"><legend>{t('mat.composite.casting')}</legend>
                {#each modelStore.loadCases as c (c.id)}
                  <label><input type="checkbox" checked={casting.has(c.id)} onchange={(e) => setCasting(c.id, e.currentTarget.checked)} data-testid="mat-composite-casting-{c.id}" /> {caseNameShown(c)}</label>
                {/each}
              </fieldset>
            {/if}
          {/if}
        {/if}
        <button onclick={saveComposite} data-testid="mat-composite-save">{t('mat.save')}</button>
      </div>
    {/if}
  </details>

<style>
    .muted { margin: 0; color: var(--st-text-2); font-size: 0.74rem; line-height: 1.35; }
  .muted { display: inline; }
  .me-sec { font-size: 0.72rem; border: 1px solid var(--st-hair); border-radius: 4px; padding: 0.4rem 0.5rem; display: flex; flex-direction: column; gap: 0.35rem; }
  .me-sec summary { cursor: pointer; font-weight: 600; }
  .me-row { display: flex; align-items: center; gap: 0.4rem; }
  .me-form { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: end; }
  .me-form label { display: flex; flex-direction: column; gap: 0.1rem; color: var(--st-text-2); font-size: 0.66rem; }
  input, select { font-size: 0.72rem; background: var(--st-surface); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 3px; padding: 0.1rem 0.3rem; }
  .me-form input { width: 5.5rem; }
  .me-form .me-cases { display: flex; flex-wrap: wrap; gap: 0.2rem 0.8rem; flex-basis: 100%; min-width: 0; margin: 0; border: 1px solid var(--st-hair); font-size: 0.66rem; color: var(--st-text-2); }
  .me-form .me-cases label { flex-direction: row; align-items: center; }
  .me-form .me-cases input { width: auto; }
  button { font-size: 0.7rem; padding: 0.15rem 0.45rem; background: var(--st-surface-3); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 4px; cursor: pointer; }
  button:disabled { opacity: 0.55; cursor: not-allowed; }
</style>
