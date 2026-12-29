<script lang="ts">
  import type { InstallLabels } from '../../lib/blog/types';
  import { MCP_COMMANDS, MCP_CURSOR_FILE, MCP_CURSOR_LINK, MCP_DOCTOR, MCP_EXTENSION_URL, MCP_ONE_CLICK, MCP_RUN } from '../../lib/mcp-install';
  import CopyCode from './CopyCode.svelte';

  let { labels }: { labels: InstallLabels } = $props();
</script>

{#snippet code(text: string)}<CopyCode code={text} copy={labels.copy} copied={labels.copied} />{/snippet}

<div class="mcp-install">
  <details name="mcp-client" open>
    <summary>{MCP_ONE_CLICK.desktop}</summary>
    <ol>{#each labels.desktop as step}<li>{step}</li>{/each}</ol>
    <a class="btn btn-primary" href={MCP_EXTENSION_URL}>{labels.download}</a>
  </details>
  <details name="mcp-client">
    <summary>{MCP_ONE_CLICK.cursor}</summary>
    <a class="btn btn-primary" href={MCP_CURSOR_LINK}>{labels.cursor}</a>
    <p>{labels.file}</p>
    {@render code(MCP_CURSOR_FILE)}
  </details>
  {#each MCP_COMMANDS as { name, command }}
    <details name="mcp-client">
      <summary>{name}</summary>
      <p>{labels.terminal}</p>
      {@render code(command)}
    </details>
  {/each}
  <details name="mcp-client">
    <summary>{labels.other}</summary>
    <p>{labels.otherText}</p>
    {@render code(MCP_RUN)}
    <p>{labels.check}</p>
    {@render code(MCP_DOCTOR)}
  </details>
</div>

<style>
  .mcp-install {
    margin: 1.5rem 0 2rem;
    border: 1px solid var(--card-hair);
    border-radius: var(--lp-radius);
    background: var(--card);
  }
  details + details { border-top: 1px solid var(--card-hair); }
  summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 52px;
    padding: 0 1.1rem;
    color: var(--fg);
    font-weight: 600;
    cursor: pointer;
    list-style: none;
  }
  summary::-webkit-details-marker { display: none; }
  summary::after {
    content: '';
    width: 0.5rem;
    height: 0.5rem;
    border-right: 1.5px solid currentColor;
    border-bottom: 1.5px solid currentColor;
    transform: translateY(-25%) rotate(45deg);
  }
  details[open] > summary::after { transform: translateY(25%) rotate(225deg); }
  summary:focus-visible { outline: 2px solid var(--lp-accent); outline-offset: -2px; }
  details > :global(:not(summary)) { margin-inline: 1.1rem; }
  details > :global(:last-child) { margin-bottom: 1.25rem; }
  p { margin: 0.75rem 1.1rem 0; font-size: 1rem; }
  ol { margin: 0 1.1rem 1rem; padding-left: 1.25rem; font-size: 1rem; }
  li + li { margin-top: 0.35rem; }
</style>
