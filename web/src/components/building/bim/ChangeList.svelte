<script lang="ts">
  import { t, tp } from '../../../lib/i18n';
  import { currentBuilding } from '../../../lib/building/project';
  import { groupChanges, type ElementChange, type Trait } from '../../../lib/building/revisions/element-diff';
  import type { ComparedSheet } from '../../../lib/building/revisions/issue';

  let { changes, compared }: { changes: ElementChange[]; compared: ComparedSheet | null } = $props();
  const groups = $derived(groupChanges(changes));
  const level = (id: string) => currentBuilding().levels.find((l) => l.id === id)?.name ?? '';
  const SAID: Trait[] = ['name', 'mark', 'type', 'material'];
  const fromTo = (c: ElementChange) => c.traits.filter((x) => SAID.includes(x)).map((x) => `${c.before?.look[x] ?? '–'} → ${c.after?.look[x] ?? '–'}`).join(', ');
  const names = (l: readonly ElementChange[]) => { const all = l.map((c) => c.mark || c.before?.look.name || c.after?.look.name || '').filter(Boolean); return all.length > 8 ? `${all.slice(0, 8).join(', ')}, +${all.length - 8}` : all.join(', '); };
</script>

<div class="list" data-testid="rev-changes" data-count={changes.length}>
  <p class="lb">{t('bim.rev.changes')}{#if changes.length}<b>{changes.length}</b>{/if}</p>
  {#if compared}<p class="sub" data-testid="rev-places" data-places={compared.places}>{compared.state === 'new' ? t('bim.rev.sheetNew') : compared.state === 'same' ? t('bim.rev.sheetSame') : tp('bim.rev.places', { n: compared.places })} {#if compared.places}{t('bim.rev.key')}{/if}</p>{/if}
  {#if !groups.length}<p class="sub">{t('bim.rev.noChanges')}</p>{/if}
  <ul>{#each groups as g (`${g.what}${g.kind}${g.levelId}${g.traits.join()}`)}<li><em class={g.what}>{t(`bim.rev.what.${g.what}`)}</em><span><b>{t(`bim.kind.${g.kind}`)} {names(g.changes)}</b>{[level(g.levelId), g.changes.length > 1 ? g.changes.length : ''].filter(Boolean).map((x) => ` · ${x}`).join('')}{#if g.traits.length}<small>{g.traits.map((x) => t(`bim.rev.trait.${x}`)).join(', ')}{g.changes.length === 1 && fromTo(g.changes[0]!) ? `: ${fromTo(g.changes[0]!)}` : ''}</small>{/if}</span></li>{/each}</ul>
</div>

<style>
  .list { width: 100%; max-width: 1500px; box-sizing: border-box; padding: 11px 13px; display: grid; gap: 7px; background: var(--st-surface); border: 1px solid var(--st-hair); border-radius: var(--st-radius-lg); } .lb { margin: 0; font-size: 0.82rem; font-weight: 600; display: flex; gap: 8px; } .lb b { color: var(--st-accent); }
  ul { margin: 0; padding: 0; list-style: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); gap: 6px 16px; max-height: 190px; overflow: auto; } li { display: flex; gap: 8px; align-items: baseline; font-size: 0.78rem; line-height: 1.4; min-width: 0; } li b { font-weight: 600; } small { display: block; color: var(--st-text-2); font-size: 0.74rem; }
  em { font-style: normal; font-size: 0.72rem; flex: none; width: 52px; } .added { color: var(--st-info); } .removed { color: var(--st-danger); } .changed { color: var(--st-warn); }
</style>
