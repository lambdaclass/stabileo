<script lang="ts">
  import { i18n, t, tp } from '../../../lib/i18n';
  import { modelStore, uiStore } from '../../../lib/store';
  import { saveFile } from '../../../lib/export/save-file';
  import { currentBuilding } from '../../../lib/building/project';
  import { issuedSheets, type SheetIssue } from '../../../lib/building/revisions/issued.svelte';
  import { inForceSheets, stateOfCopy } from '../../../lib/building/revisions/issue';
  import { dateSaid } from '../../../lib/building/works/records';
  import { worksUi, type Panel } from '../../../lib/building/works/ui.svelte';
  import { missingFiles, packFiles, unpackFiles } from '../../../lib/building/walk/files';
  import { isPending, walkData } from '../../../lib/building/walk/marks';
  import { onPlace, planPlace } from '../../../lib/building/walk/places';
  import { filesNamed, latest } from '../../../lib/building/walk/plans';
  import PlaceView from '../walk/PlaceView.svelte';
  import { verdictOf } from '../walk/verdict';

  let { go, begin }: { go: (p: Panel | null) => void; begin: () => void } = $props();
  const d = $derived(walkData()), b = $derived(currentBuilding());
  const issues = $derived(issuedSheets().issues), force = $derived(inForceSheets());
  const numbers = $derived([...new Set(issues.flatMap((i) => i.sheets.map((s) => s.number)))].sort());
  const levels = $derived(b.levels.filter((l) => b.elements.some((e) => e.levelId === l.id && ['wall', 'column', 'room'].includes(e.kind))));
  const copies = (n: string): SheetIssue[] => issues.filter((i) => i.sheets.some((s) => s.number === n));
  let number = $state(''), code = $state('');
  const asked = $derived(number || numbers.find((n) => n !== numbers[0]) || numbers[0] || '');
  const copy = $derived(code.trim() ? stateOfCopy(asked, code) : null);
  const title = (n: string) => { const s = force.get(n)?.sheet ?? copies(n).at(-1)!.sheets.find((x) => x.number === n)!; return s.title; };
  const pending = $derived(d.marks.filter(isPending));
  const marksOn = (p: (typeof d.plans)[number]) => pending.filter((m) => onPlace(m.spot, planPlace(p.id, latest(p)), d.plans)).length;

  const named = $derived(filesNamed(d));
  let missing = $state(0), busy = $state(false);
  $effect(() => { const ids = named; let gone = false; if (!ids.size) { missing = 0; return; } void missingFiles(ids).then((l) => { if (!gone) missing = l.length; }); return () => { gone = true; }; });
  const fileName = () => `${(modelStore.model.name || 'project').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'project'}-${t('works.files.name')}.zip`;
  async function pack() { busy = true; try { const bytes = await packFiles(named); saveFile(fileName(), () => new Blob([bytes as BlobPart], { type: 'application/zip' })); } catch { uiStore.toast(t('works.files.failed'), 'error'); } finally { busy = false; } }
  async function unpack(e: Event & { currentTarget: HTMLInputElement }) {
    const f = e.currentTarget.files?.[0]; e.currentTarget.value = '';
    if (!f) return;
    busy = true;
    try { const n = await unpackFiles(new Uint8Array(await f.arrayBuffer()), named); missing = (await missingFiles(named)).length; uiStore.toast(tp('works.files.in', { n }), n ? 'success' : 'error'); } catch { uiStore.toast(t('works.files.failed'), 'error'); } finally { busy = false; }
  }
</script>

{#if worksUi.place}{#key `${worksUi.place.kind}-${worksUi.place.kind === 'sheet' ? worksUi.place.n : worksUi.place.id}`}<PlaceView at={worksUi.place} {go} {begin} />{/key}
{:else}
  <div class="wrap" data-testid="works-sheets">
    <div class="head"><p class="lb">{t('works.plans.brought')}</p><button class="go" onclick={() => go({ kind: 'plans' })} data-testid="plans-add">{t('works.plans.add')}</button></div>
    {#if !d.plans.length}<p class="sub">{t('works.plans.none')}</p>{/if}
    {#each d.plans as p (p.id)}{@const n = marksOn(p)}<button class="line" onclick={() => (worksUi.place = { kind: 'plan', id: p.id })} data-testid="plan-row"><span><b>{[p.number, p.title].filter(Boolean).join(' · ')}</b><small>{dateSaid(latest(p).date, i18n.locale)}{n ? ` · ${tp('works.plans.marks', { n })}` : ''}</small></span><em class="ok">{latest(p).label}</em></button>{/each}
    {#if named.size}
      {#if missing}<p class="warn" role="status" data-testid="files-missing">{tp('works.files.missing', { n: missing })}</p>{/if}
      <div class="row files"><button onclick={pack} disabled={busy}>{t('works.files.out')}</button><label class="as"><input type="file" accept=".zip,application/zip" onchange={unpack} disabled={busy} data-testid="files-in" />{t('works.files.bring')}</label></div>
    {/if}

    {#if numbers.length}
      <p class="lb gap">{t('works.plans.issued')}</p>
      <section class="ask"><p class="lb">{t('works.sheets.check')}</p><p class="sub">{t('works.sheets.checkTip')}</p>
        <div class="two"><select value={asked} onchange={(e) => (number = e.currentTarget.value)} aria-label={t('works.sheets.number')} data-testid="copy-number">{#each numbers as n (n)}<option>{n}</option>{/each}</select><input bind:value={code} placeholder={t('bim.rev.code')} aria-label={t('bim.rev.code')} maxlength="6" autocapitalize="characters" data-testid="copy-code" /></div>
        {#if copy}<p class="verdict {copy.state}" role="status" data-testid="copy-state">{verdictOf(copy, asked, code)}</p>{/if}
      </section>
      {#each numbers as n (n)}
        {@const now = force.get(n)}{@const last = now?.issue ?? copies(n).at(-1)!}
        <button class="line" onclick={() => (worksUi.place = { kind: 'sheet', n, id: last.id })} data-testid="works-sheet"><span><b>{n} · {title(n)}</b><small>{now ? `${dateSaid(last.date, i18n.locale)} · ${last.reason}` : t('works.sheets.gone')}</small></span><em class={now ? 'ok' : 'void'}>{now ? last.code : '–'}</em></button>
      {/each}
    {/if}

    {#if levels.length}
      <p class="lb gap">{t('works.plans.today')}</p><p class="sub">{t('works.plans.todayTip')}</p>
      {#each levels as l (l.id)}<button class="line" onclick={() => (worksUi.place = { kind: 'level', id: l.id })} data-testid="level-row"><span><b>{l.name}</b></span></button>{/each}
    {/if}
  </div>
{/if}

<style>
  .wrap { flex: 1; min-width: 0; overflow: auto; padding: 14px; display: flex; flex-direction: column; gap: 8px; } .wrap > * { max-width: 860px; flex: none; } .head { display: flex; align-items: center; justify-content: space-between; gap: 10px; } .head p { margin: 0; font-size: 0.9rem; } .gap { margin-top: 16px !important; font-size: 0.9rem !important; }
  .ask { display: grid; gap: 8px; padding: 12px; margin-bottom: 6px; border: 1px solid var(--st-hair); border-radius: var(--st-radius-lg); background: var(--st-surface); } .ask p { margin: 0; }
  .verdict { margin: 0; padding: 10px 12px; font-size: 0.84rem; line-height: 1.45; border-radius: var(--st-radius); background: var(--st-danger-bg); color: var(--st-danger); } .inForce { background: color-mix(in srgb, var(--st-ok) 14%, transparent); color: var(--st-ok); } .unknown { background: var(--st-warn-bg); color: var(--st-warn); }
  .line em { font-weight: 700; font-size: 0.95rem !important; } .files { margin-bottom: 4px; } .as { position: relative; display: inline-flex !important; align-items: center; min-height: 34px; padding: 0 12px; font-size: 0.8rem !important; color: var(--st-text) !important; background: var(--st-surface-3); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); cursor: pointer; } .as input { position: absolute; inset: 0; width: 100%; opacity: 0; cursor: pointer; } .as:focus-within { outline: 2px solid var(--st-interactive); }
</style>
