import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import ProRibbon from '../ProRibbon.svelte';
import { modelStore } from '../../../lib/store';

afterEach(() => modelStore.clear());

const props = (errorCount: number | null) => ({
  onSolve: () => {}, onReport: () => {}, canSolve: true, canReport: false, isSolving: false,
  errorCount, proPanel: null, onOpenProject: () => {},
});
const modelBadge = (html: string) => /data-testid="pr-stage-model"[^>]*>[\s\S]*?(?:<span class="pr-badge[^"]*" data-tone="(\w+)"[^>]*>([^<]*)<\/span>[\s\S]*?)?<\/button>/.exec(html);

describe('the MODEL stage badge', () => {
  it('shows nothing while the model check has not run, never a clean tick', () => {
    modelStore.addNode(0, 0, 0);
    const m = modelBadge(render(ProRibbon, { props: props(null) }).body);
    expect(m).not.toBeNull();
    expect(m![1]).toBeUndefined();
  });

  it('shows the tick for a checked clean model and the count for errors', () => {
    modelStore.addNode(0, 0, 0);
    expect(modelBadge(render(ProRibbon, { props: props(0) }).body)!.slice(1, 3)).toEqual(['ok', '✓']);
    expect(modelBadge(render(ProRibbon, { props: props(2) }).body)!.slice(1, 3)).toEqual(['danger', '2']);
  });
});
