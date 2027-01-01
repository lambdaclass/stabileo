<script lang="ts">
  import { i18n, t, tp } from '../../../lib/i18n';
  import { modelStore } from '../../../lib/store';
  import { issuedSheets, type SheetIssue } from '../../../lib/building/revisions/issued.svelte';
  import { inForceSheets, issuedSheet, stateOfCopy } from '../../../lib/building/revisions/issue';
  import { dateSaid } from '../../../lib/building/works/records';
  import { saveSheets, sheetPicture } from '../../../lib/building/sheets';

  const issues = $derived(issuedSheets().issues);
  const force = $derived(inForceSheets());
  const numbers = $derived([...new Set(issues.flatMap((i) => i.sheets.map((s) => s.number)))].sort());
  const copies = (n: string): SheetIssue[] => issues.filter((i) => i.sheets.some((s) => s.number === n));
  let number = $state(''), code = $state(''), open = $state<{ n: string; id: string } | null>(null);
  const asked = $derived(number || numbers.find((n) => n !== numbers[0]) || numbers[0] || '');
  const copy = $derived(code.trim() ? stateOfCopy(asked, code) : null);
  const issue = $derived(open && issues.find((i) => i.id === open!.id));
  const sheet = $derived(issue && open ? issuedSheet(issue, issue.sheets.find((s) => s.number === open!.n)!, tp) : null);
  const held = $derived(issue && open ? stateOfCopy(open.n, issue.code) : null);
  const title = (n: string) => { const s = force.get(n)?.sheet ?? copies(n).at(-1)!.sheets.find((x) => x.number === n)!; return s.title; };
  const verdict = (c: NonNullable<typeof copy>, n: string, k: string): string => {
    if (c.state === 'inForce') return t('works.sheets.yes');
    if (c.state === 'replaced') return tp('works.sheets.no', { c: c.by.code, d: dateSaid(c.by.date, i18n.locale), r: c.by.reason });
    if (c.state === 'retired') return tp('works.sheets.retired', { c: c.by.code });
    if (c.state === 'withdrawn') return `${tp('works.sheets.void', { c: c.issue.code, r: c.issue.withdrawn!.reason })}${c.now ? ` ${tp('works.sheets.now', { c: c.now.issue.code })}` : ''}`;
    return tp('works.sheets.unknown', { n, c: k.trim() });
  };
  const save = () => { if (sheet && issue) saveSheets(`${(modelStore.model.name || 'project').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'project'}-${sheet.number}-${issue.code}`, [sheet], 'pdf'); };
</script>

<div class="wrap" data-testid="works-sheets">
  {#if !numbers.length}<p class="sub">{t('works.sheets.none')}</p>
  {:else if sheet && issue && open && held}
    <div class="bar"><button onclick={() => (open = null)} data-testid="works-sheet-back">‹ {t('works.view.sheets')}</button><strong>{open.n} · {issue.code}</strong><select value={open.id} onchange={(e) => (open = { n: open!.n, id: e.currentTarget.value })} aria-label={t('bim.rev.title')} data-testid="works-sheet-copy">{#each copies(open.n) as i (i.id)}<option value={i.id}>{i.code} · {dateSaid(i.date, i18n.locale)}</option>{/each}</select><button onclick={save}>PDF</button></div>
    <p class="verdict {held.state}" role="status" data-testid="works-sheet-state">{verdict(held, open.n, issue.code)}</p>
    <div class="far"><div class="paper" style:aspect-ratio="{sheet.width} / {sheet.height}">{@html sheetPicture(sheet)}</div></div>
  {:else}
    <section class="ask"><p class="lb">{t('works.sheets.check')}</p><p class="sub">{t('works.sheets.checkTip')}</p>
      <div class="two"><select value={asked} onchange={(e) => (number = e.currentTarget.value)} aria-label={t('works.sheets.number')} data-testid="copy-number">{#each numbers as n (n)}<option>{n}</option>{/each}</select><input bind:value={code} placeholder={t('bim.rev.code')} aria-label={t('bim.rev.code')} maxlength="6" autocapitalize="characters" data-testid="copy-code" /></div>
      {#if copy}<p class="verdict {copy.state}" role="status" data-testid="copy-state">{verdict(copy, asked, code)}</p>{/if}
    </section>
    {#each numbers as n (n)}
      {@const now = force.get(n)}{@const last = now?.issue ?? copies(n).at(-1)!}
      <button class="line" onclick={() => (open = { n, id: last.id })} data-testid="works-sheet"><span><b>{n} · {title(n)}</b><small>{now ? `${dateSaid(last.date, i18n.locale)} · ${last.reason}` : t('works.sheets.gone')}</small></span><em class={now ? 'ok' : 'void'}>{now ? last.code : '–'}</em></button>
    {/each}
  {/if}
</div>

<style>
  .wrap { flex: 1; min-width: 0; overflow: auto; padding: 14px; display: flex; flex-direction: column; gap: 8px; } .wrap > .line, .ask { max-width: 860px; } .ask { display: grid; gap: 8px; padding: 12px; margin-bottom: 6px; border: 1px solid var(--st-hair); border-radius: var(--st-radius-lg); background: var(--st-surface); } .ask p { margin: 0; }
  .verdict { margin: 0; padding: 10px 12px; font-size: 0.84rem; line-height: 1.45; border-radius: var(--st-radius); background: var(--st-danger-bg); color: var(--st-danger); } .inForce { background: color-mix(in srgb, var(--st-ok) 14%, transparent); color: var(--st-ok); } .unknown { background: var(--st-warn-bg); color: var(--st-warn); }
  .bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; } .bar select { width: auto !important; } .line em { font-weight: 700; font-size: 0.95rem !important; } .far { overflow-x: auto; flex: none; } .paper { background: white; border: 1px solid var(--st-hair-strong); max-width: 1500px; } .paper :global(svg) { display: block; width: 100%; height: 100%; }
  @media (max-width: 767px) { .paper { min-width: 620px; } }
</style>
