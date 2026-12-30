<script lang="ts">
  let { code, copy, copied }: { code: string; copy: string; copied: string } = $props();
  let done = $state(false);
  let block: HTMLElement;
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function run() {
    try {
      await navigator.clipboard.writeText(code);
      done = true;
    } catch {
      getSelection()?.selectAllChildren(block);
      return;
    }
    clearTimeout(timer);
    timer = setTimeout(() => (done = false), 2000);
  }
</script>

<div class="copy-code">
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (a scrolling region needs the keyboard) -->
  <pre tabindex="0"><code bind:this={block}>{code}</code></pre>
  <button type="button" class="btn btn-ghost" onclick={run}>{done ? copied : copy}</button>
  <span class="copy-live" aria-live="polite">{done ? copied : ''}</span>
</div>

<style>
  .copy-code {
    display: flex;
    align-items: stretch;
    gap: 0.5rem;
    margin: 0.5rem 0 0;
  }
  pre {
    flex: 1;
    min-width: 0;
    margin: 0;
    padding: 0.75rem 0.9rem;
    overflow-x: auto;
    border: 1px solid var(--card-hair);
    border-radius: var(--lp-radius);
    background: var(--bg);
    color: var(--fg);
    font: 0.85rem/1.5 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  }
  button { align-self: start; flex: none; }
  .copy-live {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  @media (max-width: 560px) {
    .copy-code { flex-direction: column; }
  }
</style>
