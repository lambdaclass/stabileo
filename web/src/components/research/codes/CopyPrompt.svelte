<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { auditLocale, fill } from './i18n';
  import { LAB_STRINGS } from './lab-copy';

  let { text, target }: { text: string; target: string } = $props();
  const p = $derived(LAB_STRINGS[auditLocale(publicI18n.locale)].prompt);
  let state = $state<'idle' | 'copied' | 'failed'>('idle');
  let timer: ReturnType<typeof setTimeout> | undefined;

  function fallback(value: string): boolean {
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }

  async function copy() {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      ok = fallback(text);
    }
    state = ok ? 'copied' : 'failed';
    clearTimeout(timer);
    timer = setTimeout(() => (state = 'idle'), 2000);
  }
</script>

<button type="button" class="cp" class:cp-done={state === 'copied'} aria-label={fill(p.label, { target })} data-prompt={text} onclick={copy}>
  <span aria-hidden="true">{state === 'copied' ? p.copied : state === 'failed' ? p.failed : p.copy}</span>
</button>
<span class="cp-live" aria-live="polite">{state === 'copied' ? p.copied : state === 'failed' ? p.failed : ''}</span>

<style>
  .cp {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    justify-self: start;
    min-height: 44px;
    min-width: 44px;
    padding: 0.35rem 0.85rem;
    border: 1px solid var(--card-hair);
    border-radius: 999px;
    background: transparent;
    color: var(--fg);
    font: 600 0.82rem/1.2 var(--lp-sans);
    cursor: pointer;
  }
  .cp:hover {
    border-color: var(--lp-accent);
  }
  .cp:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
  }
  .cp-done {
    border-color: var(--ok);
    color: var(--ok);
  }
  .cp-live {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
