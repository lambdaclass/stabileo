<script lang="ts">
  import { onDestroy } from 'svelte';
  import { i18n, t, tp } from '../../../lib/i18n';
  import { uiStore } from '../../../lib/store';
  import { currentBuilding } from '../../../lib/building/project';
  import { dateSaid, today, works } from '../../../lib/building/works/records';
  import { addDays } from '../../../lib/building/works/schedule';
  import { worksUi } from '../../../lib/building/works/ui.svelte';
  import { addPhotos, dropMark, dueOn, editMark, givenTo, lookAgain, noteMark, openWalk, photosOf, stateOf, tieMark, under, walkData, type NoteDraft } from '../../../lib/building/walk/marks';
  import { lookSaid, refusal, TONE, whereOf } from '../../../lib/building/walk/say';
  import { MARK_KINDS, type Photo } from '../../../lib/building/walk/types';
  import { drawingOf } from '../../../lib/building/walk/places';
  import { placeOfMark } from '../../../lib/building/walk/place-of';
  import WhoField from '../works/WhoField.svelte';
  import PhotoStrip from './PhotoStrip.svelte';

  let { id, done }: { id: string; done: () => void } = $props();
  const d = $derived(walkData()), m = $derived(d.marks.find((x) => x.id === id)), b = $derived(currentBuilding());
  const writing = $derived(!!m && openWalk(d)?.id === m.walkId);
  const stands = $derived(m ? stateOf(m) : 'open'), look = $derived(m ? lookAgain(m, d, b) : null);
  const here = $derived(m && writing ? under(drawingOf(m.spot, d.plans), b).elements : []);
  const people = $derived([...new Set([...d.marks.flatMap((x) => [x.to ?? '', ...x.notes.map((n) => n.to ?? '')]), ...works().people.map((p) => p.name)].map((x) => x.trim()).filter(Boolean))]);
  const lately = $derived([...new Set(d.marks.filter((x) => x.id !== id).reverse().map(givenTo).filter(Boolean))].slice(0, 4));

  let text = $state(''), wait: ReturnType<typeof setTimeout> | undefined, loaded = '';
  $effect(() => { if (m && loaded !== m.id) { loaded = m.id; text = m.text; } });
  const keep = () => { clearTimeout(wait); wait = undefined; if (m && writing && text !== m.text) editMark(m.id, { text }); };
  const typed = () => { clearTimeout(wait); wait = setTimeout(keep, 500); };
  onDestroy(() => { if (wait !== undefined) keep(); });
  const edit = (patch: Parameters<typeof editMark>[1]) => { const r = m && editMark(m.id, patch); if (r) uiStore.toast(refusal(r), 'error'); };
  const IN = [1, 3, 7] as const;

  let said = $state(''), to = $state(''), due = $state(''), more = $state(false), photos = $state.raw<Photo[]>([]);
  function note(n: NoteDraft = {}) {
    const r = noteMark(id, { text: said, ...(photos.length ? { photos } : {}), ...(to.trim() ? { to } : {}), ...(due ? { due } : {}), ...n }, worksUi.who);
    if (r) { uiStore.toast(refusal(r), 'error'); return; }
    worksUi.remember(); said = ''; to = ''; due = ''; more = false; photos = [];
  }
  const at = $derived(m ? placeOfMark(m, d) : null);
</script>

{#if m}
  <p class="sub" data-testid="mark-where">{whereOf(m, d, b)}</p>
  {#if look}<p class="warn" role="status" data-testid="mark-look">{lookSaid(look)}</p>{/if}
  {#if worksUi.view !== 'sheets' && at}<button class="link" onclick={() => { worksUi.place = at; worksUi.view = 'sheets'; }} data-testid="mark-show">{t('works.mark.show')}</button>{/if}
  {#if writing}
    {#if here.length > 1}<div class="chips" role="group" aria-label={t('works.elements')}>{#each here as e (e.uid)}{@const on = m.elements.some((x) => x.uid === e.uid)}<button class:on aria-pressed={on} onclick={() => { const r = tieMark(id, e); if (r) uiStore.toast(refusal(r), 'error'); }} data-testid="mark-tie">{e.mark}</button>{/each}</div>{/if}
    <PhotoStrip photos={m.photos} onadd={(p) => { const r = addPhotos(id, p); if (r) uiStore.toast(refusal(r), 'error'); }} onremove={(x) => edit({ photos: m.photos.filter((p) => p.id !== x) })} />
    <div class="kinds" role="radiogroup" aria-label={t('works.kind')}>{#each MARK_KINDS as k (k)}<button role="radio" aria-checked={m.kind === k} class:on={m.kind === k} onclick={() => edit({ kind: k })} data-testid="mark-kind-{k}">{t(`works.markKind.${k}`)}</button>{/each}</div>
    <label>{t('works.detail')}<textarea rows="2" bind:value={text} oninput={typed} onblur={keep} placeholder={t('works.mark.textHint')} data-testid="mark-text"></textarea></label>
    {#if m.kind !== 'progress'}
      <label>{t('works.mark.to')}<input value={m.to ?? ''} onchange={(e) => edit({ to: e.currentTarget.value.trim() })} list="mark-people" data-testid="mark-to" /></label>
      {#if lately.length}<div class="chips">{#each lately as p (p)}<button class:on={m.to === p} onclick={() => edit({ to: m.to === p ? '' : p })}>{p}</button>{/each}</div>{/if}
      <label>{t('works.due')}<input type="date" value={m.due ?? ''} onchange={(e) => edit({ due: e.currentTarget.value })} data-testid="mark-due" /></label>
      <div class="chips">{#each IN as n (n)}{@const day = addDays(today(), n)}<button class:on={m.due === day} onclick={() => edit({ due: m.due === day ? '' : day })} data-testid="mark-in-{n}">{n === 1 ? t('works.mark.tomorrow') : tp('works.mark.inDays', { n })}</button>{/each}</div>
      <label class="ck"><input type="checkbox" checked={!!m.blocks} onchange={(e) => edit({ blocks: e.currentTarget.checked })} />{t('works.blocks')}</label>
    {/if}
    <datalist id="mark-people">{#each people as p (p)}<option value={p}></option>{/each}</datalist>
    <div class="end"><button class="no" onclick={() => { clearTimeout(wait); wait = undefined; dropMark(id); done(); }} data-testid="mark-drop">{t('bim.delete')}</button><button class="go" onclick={() => { keep(); done(); }} data-testid="mark-done">{t('works.mark.done')}</button></div>
  {:else}
    <p class="st"><i style:background={TONE[m.kind === 'progress' ? 'progress' : stands]}></i><b data-testid="mark-state">{m.kind === 'progress' ? t('works.markKind.progress') : t(`works.markState.${stands}`)}</b><span>{t(`works.markKind.${m.kind}`)}</span></p>
    {#if m.text}<p class="text">{m.text}</p>{/if}
    {#if m.photos.length}<PhotoStrip photos={m.photos} />{/if}
    <dl>{#if givenTo(m)}<dt>{t('works.mark.to')}</dt><dd>{givenTo(m)}</dd>{/if}{#if dueOn(m)}<dt>{t('works.due')}</dt><dd>{dateSaid(dueOn(m), i18n.locale)}</dd>{/if}<dt>{t('works.signedBy')}</dt><dd>{m.by}{m.role ? `, ${m.role}` : ''} · {dateSaid(m.at, i18n.locale)}</dd></dl>
    {#each m.notes as n (n.id)}
      <div class="card" data-testid="mark-note"><p class="sub">{n.by}{n.role ? `, ${n.role}` : ''} · {dateSaid(n.at, i18n.locale)}{n.state ? ` · ${t(`works.markState.${n.state}`)}` : ''}</p>{#if n.text}<p class="text">{n.text}</p>{/if}{#if n.to}<p class="sub">{t('works.mark.to')}: {n.to}</p>{/if}{#if n.due}<p class="sub">{t('works.due')}: {dateSaid(n.due, i18n.locale)}</p>{/if}{#if n.photos?.length}<PhotoStrip photos={n.photos} />{/if}</div>
    {/each}
    <div class="card">
      <label>{t('works.reply')}<textarea rows="2" bind:value={said} data-testid="note-text"></textarea></label>
      <PhotoStrip {photos} onadd={(p) => (photos = [...photos, ...p])} onremove={(x) => (photos = photos.filter((p) => p.id !== x))} />
      {#if more}<div class="two"><label>{t('works.mark.to')}<input bind:value={to} list="mark-people-2" /></label><label>{t('works.due')}<input type="date" bind:value={due} /></label></div><datalist id="mark-people-2">{#each people as p (p)}<option value={p}></option>{/each}</datalist>{:else}<button class="link" onclick={() => (more = true)}>{t('works.mark.regive')}</button>{/if}
      <WhoField />
      <div class="row">
        {#if m.kind !== 'progress' && stands === 'open'}<button class="go" onclick={() => note({ state: 'fixed' })} data-testid="note-fixed">{t('works.mark.fixed')}</button>{/if}
        {#if m.kind !== 'progress' && (stands === 'open' || stands === 'fixed')}<button class:go={stands === 'fixed'} onclick={() => note({ state: 'closed' })} data-testid="note-closed">{t('works.mark.close')}</button>{/if}
        {#if m.kind !== 'progress' && stands !== 'open'}<button onclick={() => note({ state: 'open' })} data-testid="note-open">{t('works.mark.reopen')}</button>{/if}
        <button onclick={() => note()} data-testid="note-add">{t('works.send')}</button>
        {#if stands !== 'void'}<button class="no" onclick={() => note({ state: 'void' })} data-testid="note-void">{t('works.mark.void')}</button>{/if}
      </div>
    </div>
    {#if photosOf(m).length === 0 && !m.text}<p class="sub">{t('works.mark.empty')}</p>{/if}
  {/if}
{/if}

<style>
  .kinds, .chips { display: flex; flex-wrap: wrap; gap: 6px; } .kinds button { flex: 1 1 28%; } .on { background: var(--st-selected-bg) !important; color: var(--st-accent) !important; border-color: var(--st-accent) !important; font-weight: 600; } .chips button { border-radius: 99px !important; }
  .end { display: flex; gap: 8px; position: sticky; bottom: calc(-30px - env(safe-area-inset-bottom, 0px)); margin-bottom: calc(-30px - env(safe-area-inset-bottom, 0px)); padding: 8px 0 calc(18px + env(safe-area-inset-bottom, 0px)); background: var(--st-surface); } .end .go { flex: 1; } .text { margin: 0; font-size: 0.88rem; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; }
  .st { margin: 0; display: flex; align-items: center; gap: 8px; font-size: 0.88rem; } .st i { width: 13px; height: 13px; border-radius: 50%; } .st span { color: var(--st-text-2); font-size: 0.78rem; margin-left: auto; }
</style>
