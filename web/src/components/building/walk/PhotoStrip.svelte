<script lang="ts">
  import { i18n, t } from '../../../lib/i18n';
  import { uiStore } from '../../../lib/store';
  import { portal } from '../../../lib/utils/portal';
  import { fileOf } from '../../../lib/building/walk/files';
  import { keepPhoto } from '../../../lib/building/walk/page-file';
  import type { Photo } from '../../../lib/building/walk/types';

  let { photos, onadd, onremove }: { photos: readonly Photo[]; onadd?: (p: Photo[]) => void; onremove?: (id: string) => void } = $props();
  let busy = $state(0), open = $state.raw<Photo | null>(null), url = $state(''), lost = $state(false);
  async function take(e: Event & { currentTarget: HTMLInputElement }) {
    const files = [...(e.currentTarget.files ?? [])]; e.currentTarget.value = '';
    for (const f of files) {
      busy++;
      try { onadd?.([await keepPhoto(f)]); } catch { uiStore.toast(t('works.photo.notKept'), 'error'); } finally { busy--; }
    }
  }
  $effect(() => {
    const p = open; url = ''; lost = false;
    if (!p) return;
    let mine = '', gone = false;
    void fileOf(p.id).then((b) => { if (gone) return; if (b) url = mine = URL.createObjectURL(b); else lost = true; });
    return () => { gone = true; if (mine) URL.revokeObjectURL(mine); };
  });
</script>

<div class="strip" data-testid="photos">
  {#if onadd}
    <label class="shoot"><input type="file" accept="image/*" capture="environment" onchange={take} data-testid="photo-camera" /><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.6" /></svg>{t('works.photo.take')}</label>
    <label class="pickone"><input type="file" accept="image/*" multiple onchange={take} data-testid="photo-pick" />{t('works.photo.pick')}</label>
  {/if}
  {#each photos as p (p.id)}<button type="button" class="ph mini" onclick={() => (open = p)} aria-label={t('works.photo.one')} data-testid="photo"><img src={p.thumb} alt="" /></button>{/each}
  {#if busy}<span class="ph wait" role="status">…</span>{/if}
</div>

{#if open}
  <div class="full" use:portal role="dialog" aria-modal="true" aria-label={t('works.photo.one')}>
    <img src={url || open.thumb} alt="" />
    {#if lost}<p>{t('works.photo.elsewhere')}</p>{/if}
    <footer><span>{new Date(open.at).toLocaleString(i18n.locale, { dateStyle: 'short', timeStyle: 'short' })}</span>{#if onremove}<button onclick={() => { onremove!(open!.id); open = null; }}>{t('bim.delete')}</button>{/if}<button onclick={() => (open = null)} data-testid="photo-close">{t('account.close')}</button></footer>
  </div>
{/if}

<style>
  .strip { display: flex; flex-wrap: wrap; gap: 7px; align-items: stretch; } input { position: absolute; width: 1px !important; min-height: 0 !important; height: 1px; opacity: 0; pointer-events: none; }
  label { position: relative; display: flex !important; flex-direction: row !important; align-items: center; justify-content: center; gap: 8px !important; min-height: 52px; padding: 0 16px; font-size: 0.86rem !important; font-weight: 600; border-radius: var(--st-radius); cursor: pointer; } .shoot { flex: 1; color: var(--st-text-on-accent) !important; background: var(--st-accent-fill); } .pickone { color: var(--st-text) !important; background: var(--st-surface-3); border: 1px solid var(--st-hair-strong); } label:focus-within { outline: 2px solid var(--st-interactive); outline-offset: 2px; }
  svg { width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linejoin: round; } .shoot ~ .ph { flex: none; }
  .ph { width: 62px; height: 62px; padding: 0; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); overflow: hidden; background: var(--st-surface-3); cursor: pointer; display: grid; place-items: center; } .ph img { width: 100%; height: 100%; object-fit: cover; }
  .full { position: fixed; inset: 0; z-index: 400; background: black; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; color: white; font-family: var(--st-sans); } .full img { flex: 1; min-height: 0; max-width: 100%; object-fit: contain; } .full p { margin: 0; padding: 0 20px; font-size: 0.84rem; text-align: center; }
  footer { display: flex; gap: 12px; align-items: center; padding: 10px 14px calc(14px + env(safe-area-inset-bottom, 0px)); font-size: 0.82rem; } footer button { min-height: 44px; padding: 0 16px; font: inherit; color: inherit; background: none; border: 1px solid currentColor; border-radius: var(--st-radius); cursor: pointer; }
</style>
