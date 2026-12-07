import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import ProRibbon from '../ProRibbon.svelte';

const props = {
  onSolve: () => {}, onReport: () => {}, canSolve: true, canReport: false, isSolving: false,
  errorCount: null, proPanel: null, onOpenProject: () => {},
};

describe('the ribbon menus of a stage', () => {
  it('are all drawn, Export and Nonlinear both on Analyse', () => {
    const html = render(ProRibbon, { props }).body;
    const analyse = html.split(/<div class="pr-copy[^"]*" data-stage="/).find((s) => s.startsWith('analyse"')) ?? '';
    expect(analyse).toContain('data-text="Export\u00a0▾"');
    expect(analyse).toContain('data-text="Nonlinear\u00a0▾"');
  });
});
