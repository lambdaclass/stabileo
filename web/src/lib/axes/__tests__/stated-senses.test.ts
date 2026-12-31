import { afterEach, describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from 'svelte/server';
import { axesStore } from '../axes.svelte';
import { twoD } from '../display';
import { allChoices } from '../frame';
import { senseText } from '../user-names';
import { modelStore, uiStore } from '../../store';
import { t } from '../../i18n';
import en from '../../i18n/locales/en';
import ContextHelp from '../../../components/property/ContextHelp.svelte';
import SupportDetails from '../../../components/property/SupportDetails.svelte';
import SelectedEntityPanel from '../../../components/floating-tools/SelectedEntityPanel.svelte';
import ToolLoadOptions from '../../../components/floating-tools/ToolLoadOptions.svelte';
import ToolSupportOptions from '../../../components/floating-tools/ToolSupportOptions.svelte';

afterEach(() => { axesStore.reset(); modelStore.clear(); uiStore.clearSelection(); uiStore.showHelpPanel = false; });

const REVERSED = () => t('axes.ilSignReversed');

/** What a title says about the way a positive value goes, against where the model takes a positive one. */
function told(html: string, text: string): boolean {
  const at = html.indexOf(`title="${text}`);
  expect(at, text).toBeGreaterThan(-1);
  return html.slice(at + 7, html.indexOf('"', at + 7)).endsWith(REVERSED());
}

describe('a text that states a positive sense agrees with where the typed value goes, in each of the 48 axes', () => {
  it('of an imposed displacement, in the three places it is typed', () => {
    const node = modelStore.addNode(0, 0);
    const support = modelStore.addSupport(node, 'fixed');
    for (const c of allChoices()) {
      axesStore.choice = c;
      uiStore.analysisMode = '2d';
      uiStore.supportType = 'fixed';
      uiStore.currentTool = 'select';
      uiStore.selectSupport(support);
      const pages = [
        ['float.prescribed', '', render(ToolSupportOptions).body],
        ['float.prescribed', '', render(SelectedEntityPanel).body],
        ['prop.imposed', 'Title', render(SupportDetails, { props: { supId: support, sup: modelStore.supports.get(support) } }).body],
      ] as const;
      for (const [head, tail, html] of pages) {
        for (const [dof, toModel] of [['Dx', twoD.fromX], ['Dy', twoD.fromZ], ['Drz', twoD.fromRot]] as const) {
          expect(told(html, t(`${head}${dof}${tail}`)), `${JSON.stringify(c)} ${head}${dof}`).toBe(toModel(1) < 0);
        }
      }
    }
  });

  it('of the vertical force of a nodal load, and the help beside it', () => {
    modelStore.addNode(0, 0);
    uiStore.showHelpPanel = true;
    for (const c of allChoices()) {
      axesStore.choice = c;
      uiStore.analysisMode = '2d';
      uiStore.currentTool = 'load';
      uiStore.loadType = 'nodal';
      uiStore.loadIsGlobal = true;
      const up = c.up[0] === '+', right = c.right[0] === '+';
      expect(render(ToolLoadOptions).body.includes(REVERSED()), JSON.stringify(c)).toBe(!up);
      expect(render(ContextHelp).body.includes(t('ctxHelp.applyLoads.step3')), JSON.stringify(c)).toBe(up && right);
    }
  });
});

it('adds nothing where the sense is the text\'s own', () => {
  expect(senseText(t, 'positive = upward', 1)).toBe('positive = upward');
  expect(senseText(t, 'positive = upward', -1)).toBe(`positive = upward ${REVERSED()}`);
});

it('every component that shows such a text gives its sense', () => {
  const keys = Object.entries(en as Record<string, string>).filter(([, v]) => /positive = (up|right|counter)|[Nn]egative values = down/.test(v)).map(([k]) => k);
  expect(keys.length).toBeGreaterThanOrEqual(8);
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.(svelte|ts)$/.test(e.name) && !/__tests__|i18n/.test(join(dir, e.name)) ? [join(dir, e.name)] : []));
  const bare: string[] = [];
  let shown = 0;
  for (const f of files(join(__dirname, '../../../../src'))) {
    for (const line of readFileSync(f, 'utf8').split('\n')) {
      for (const k of keys.filter((key) => line.includes(`'${key}'`))) {
        shown++;
        if (!/senseText\(/.test(line) && !/twoD\.x\(1\) > 0 && twoD\.z\(1\) > 0/.test(line)) bare.push(`${f}: ${k}`);
      }
    }
  }
  expect(shown).toBeGreaterThanOrEqual(8);
  expect(bare).toEqual([]);
});
