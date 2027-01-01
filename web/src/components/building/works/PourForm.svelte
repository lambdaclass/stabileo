<script lang="ts">
  import { untrack } from 'svelte';
  import { t, tp } from '../../../lib/i18n';
  import { modelStore, uiStore } from '../../../lib/store';
  import { toVolume, volumeUnit } from '../../../lib/store/display-units.svelte';
  import { sayVolume } from '../../../lib/building/format';
  import { currentBuilding } from '../../../lib/building/project';
  import { recordPour, today, works } from '../../../lib/building/works/records';
  import { isPour, statusOf } from '../../../lib/building/works/state';
  import { SAMPLES_PER_LOT } from '../../../lib/building/works/strength';
  import { concreteStrength } from '../../../lib/building/works/recalculate';
  import { volumeWatch } from '../../../lib/building/works/watch';
  import { worksUi } from '../../../lib/building/works/ui.svelte';
  import type { Pour } from '../../../lib/building/works/types';
  import UnitInput from '../../UnitInput.svelte';
  import ElementChips from './ElementChips.svelte';
  import WhoField from './WhoField.svelte';

  let { replaces, onsaved }: { replaces?: string; onsaved: (id: string) => void } = $props();
  const b = $derived(currentBuilding()), d = $derived(works());
  const was = untrack(() => works().records.find((r): r is Pour => r.id === replaces && isPour(r)));
  const chosen = $derived([...worksUi.selected].map((u) => b.byUid.get(u)).filter((e): e is NonNullable<typeof e> => !!e));
  const modelVolume = $derived(chosen.reduce((s, e) => s + e.volume, 0));
  const specified = untrack(() => { const id = chosen[0]?.piece?.materialId, m = id === undefined ? undefined : modelStore.materials.get(id); return concreteStrength(m) ?? 30; });

  let date = $state(was?.date ?? today()), fc = $state(was?.fc ?? specified), age = $state(was?.age ?? 28);
  let sector = $state(was?.sector ?? ''), supplier = $state(was?.supplier ?? untrack(() => [...works().records].reverse().find((r): r is Pour => isPour(r) && !!r.supplier)?.supplier ?? '')), weather = $state(was?.weather ?? ''), note = $state(was?.note ?? '');
  interface Row { id?: string; ticket: string; /** In the unit shown. */ shown: number | null; time: string; slump: number; temperature: string; water: string }
  interface Take { id?: string; mark: string; delivery: number; elements: string[] }
  let factor = untrack(() => toVolume(1));
  const volumeOf = (x: Row) => (x.shown ?? 0) / factor;
  const blank = (): Row => ({ ticket: '', shown: null, time: '', slump: NaN, temperature: '', water: '' });
  let deliveries = $state<Row[]>(was?.deliveries.map((x) => ({ id: x.id, ticket: x.ticket, shown: untrack(() => toVolume(x.volume)), time: x.time ?? '', slump: x.slump ?? NaN, temperature: x.temperature?.toString() ?? '', water: x.waterAdded?.toString() ?? '' })) ?? [blank()]);
  $effect(() => { const now = toVolume(1); untrack(() => { if (now !== factor) { for (const x of deliveries) if (x.shown !== null) x.shown *= now / factor; factor = now; } }); });
  let samples = $state<Take[]>(was?.samples.map((s) => ({ id: s.id, mark: s.mark, delivery: was.deliveries.findIndex((x) => x.id === s.deliveryId), elements: s.elements ?? [] })) ?? []);
  const takes = $derived(d.records.filter(isPour).reduce((n, p) => n + p.samples.length, 0));
  const unreleased = $derived(chosen.filter((e) => e.source === 'structure' && !['released', 'poured', 'accepted', 'low'].includes(statusOf(e.uid, d, b, today()).state)));
  const delivered = $derived(deliveries.reduce((s, x) => s + Math.max(0, volumeOf(x)), 0));
  const odd = $derived(volumeWatch(delivered, modelVolume));
  const num = (s: string) => { const v = Number(s.replace(',', '.')); return s.trim() !== '' && Number.isFinite(v) ? v : undefined; };

  function addSample() { samples.push({ mark: `M${takes + samples.filter((s) => !s.id).length + 1}`, delivery: Math.max(0, deliveries.length - 1), elements: [] }); }
  function save(e: SubmitEvent) {
    e.preventDefault();
    const used = deliveries.filter((x) => x.ticket.trim() || volumeOf(x) > 0);
    const r = recordPour({
      elements: [...worksUi.selected], date, fc, age, sector, supplier, weather, note,
      deliveries: used.map((x) => ({ ...(x.id ? { id: x.id } : {}), ticket: x.ticket, volume: volumeOf(x), time: x.time, ...(Number.isFinite(x.slump) ? { slump: x.slump } : {}), ...(num(x.temperature) !== undefined ? { temperature: num(x.temperature)! } : {}), ...(num(x.water) ? { waterAdded: num(x.water)! } : {}) })),
      samples: samples.map((s) => ({ ...(s.id ? { id: s.id } : {}), mark: s.mark, ...(used.includes(deliveries[s.delivery]!) ? { delivery: used.indexOf(deliveries[s.delivery]!) } : {}), elements: s.elements })),
    }, worksUi.who, replaces);
    if ('problem' in r) { uiStore.toast(t(`works.refused.${r.problem}`), 'error'); return; }
    worksUi.remember(); onsaved(r.id);
  }
</script>

<form onsubmit={save} data-testid="pour-form">
  <p class="lb">{t('works.elements')}</p>
  <ElementChips />
  {#if chosen.length}<p class="sub">{tp('works.modelVolume', { v: sayVolume(modelVolume) })}</p>{/if}
  {#if unreleased.length && !replaces}<p class="warn" role="status">{tp('works.notReleased', { list: unreleased.map((e) => e.mark).join(', ') })}</p>{/if}
  <div class="two">
    <label>{t('works.date')}<input type="date" bind:value={date} max={today()} required data-testid="pour-date" /></label>
    <label>{t('works.sector')}<input bind:value={sector} placeholder={t('works.sectorHint')} /></label>
    <label>{t('works.strength')}<span><UnitInput value={fc} qty="stress" onchange={(v) => (fc = v)} testid="pour-fc" /></span></label>
    <label>{t('works.ageDays')}<input type="number" min="1" max="365" bind:value={age} /></label>
    <label>{t('works.supplier')}<input bind:value={supplier} /></label>
    <label>{t('works.weather')}<input bind:value={weather} placeholder={t('works.weatherHint')} /></label>
  </div>

  <p class="lb">{t('works.deliveries')}</p>
  {#each deliveries as x, i (i)}
    <div class="card">
      <div class="head"><strong>{tp('works.truckN', { n: i + 1 })}</strong>{#if deliveries.length > 1}<button type="button" class="link" onclick={() => { deliveries.splice(i, 1); for (const s of samples) if (s.delivery >= i && s.delivery > 0) s.delivery--; }}>{t('bim.delete')}</button>{/if}</div>
      <div class="three">
        <label>{t('works.ticket')}<input bind:value={x.ticket} inputmode="text" data-testid="pour-ticket-{i}" /></label>
        <label>{t('works.volume')} ({volumeUnit()})<input type="number" step="any" min="0" bind:value={x.shown} data-testid="pour-volume-{i}" /></label>
        <label>{t('works.time')}<input type="time" bind:value={x.time} /></label>
        <label>{t('works.slump')}<span><UnitInput value={x.slump} qty="sectionDim" onchange={(v) => (x.slump = v)} onempty={() => (x.slump = NaN)} /></span></label>
        <label>{t('works.temperature')} (°C)<input inputmode="decimal" bind:value={x.temperature} /></label>
        <label>{t('works.water')} (l)<input inputmode="decimal" bind:value={x.water} /></label>
      </div>
    </div>
  {/each}
  <div class="row"><button type="button" onclick={() => deliveries.push(blank())}>{t('works.addTruck')}</button>{#if delivered > 0}<span class="sub">{tp('works.delivered', { v: sayVolume(delivered), p: modelVolume > 0 ? Math.round((delivered / modelVolume) * 100) : 0 })}</span>{/if}</div>
  {#if odd}<p class="warn" role="status" data-testid="pour-odd">{tp(`works.watch.${odd.sense}`, { p: Math.round(odd.ratio * 100), a: sayVolume(delivered), b: sayVolume(modelVolume) })}</p>{/if}

  <p class="lb">{t('works.samples')}</p>
  {#each samples as s, i (i)}
    <div class="card">
      <div class="head"><strong>{t('works.sample')} {s.mark}</strong><button type="button" class="link" onclick={() => samples.splice(i, 1)}>{t('bim.delete')}</button></div>
      <div class="two">
        <label>{t('bim.mark')}<input bind:value={s.mark} data-testid="pour-sample-{i}" /></label>
        <label>{t('works.fromTruck')}<select bind:value={s.delivery}>{#each deliveries as x, k (k)}<option value={k}>{x.ticket || tp('works.truckN', { n: k + 1 })}</option>{/each}</select></label>
      </div>
      {#if chosen.length > 1}<p class="sub">{t('works.whichElements')}</p><div class="pick">{#each chosen as e (e.uid)}<label class="ck"><input type="checkbox" checked={s.elements.length === 0 || s.elements.includes(e.uid)} onchange={(x) => { const all = s.elements.length ? s.elements : chosen.map((q) => q.uid); const next = x.currentTarget.checked ? [...new Set([...all, e.uid])] : all.filter((u) => u !== e.uid); s.elements = next.length === chosen.length ? [] : next; if (!next.length) { s.elements = []; x.currentTarget.checked = true; } }} />{e.mark}</label>{/each}</div>{/if}
    </div>
  {/each}
  <div class="row"><button type="button" onclick={addSample} data-testid="pour-add-sample">{t('works.addSample')}</button>{#if samples.length + takes < SAMPLES_PER_LOT}<span class="sub">{tp('works.fewSamples', { n: SAMPLES_PER_LOT })}</span>{/if}</div>

  <label>{t('works.note')}<textarea rows="2" bind:value={note}></textarea></label>
  <WhoField />
  <button class="go" disabled={!chosen.length} data-testid="pour-save">{t(replaces ? 'works.saveFix' : 'works.savePour')}</button>
</form>
