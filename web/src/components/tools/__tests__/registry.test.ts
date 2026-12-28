import { afterEach, describe, expect, it, vi } from 'vitest';
import { TOOLS, TOPICS, findTool, toolLastmod, toolPaths, toolsIn } from '../registry';
import { TOOL_IDS } from '../calculators';
import { BATCH_IDS } from '../batch';
import { STUDIO_IDS } from '../studio/titles';
import { EXAMPLES } from '../../examples/catalog';
import { toolTranslations } from '../translations';
import { batchTranslations, tBatch } from '../batch-i18n';
import { hubTranslations } from '../hub-i18n';
import { PUBLIC_LOCALES } from '../../../lib/i18n/offered';
import { setPublicLocale } from '../../../lib/i18n/store.svelte';
import { PUBLIC_KEY_PREFIXES } from '../../../lib/i18n/public-prefixes';
import toolReviews from '../../../../../research/tools/batches/VALIDATION.json';

const text = (locale: Parameters<typeof setPublicLocale>[0], key: string) => {
  setPublicLocale(locale);
  const own = tBatch(key);
  return own === key ? batchTranslations[locale]?.[key] ?? hubTranslations[locale]?.[key] ?? toolTranslations[locale]?.[key] : own;
};

afterEach(() => { vi.unstubAllGlobals(); setPublicLocale('en'); });

describe('tool registry', () => {
  it('holds every calculator, batch tool and model once, each under a unique id', () => {
    const ids = TOOLS.map(tool => tool.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(TOOLS.filter(tool => tool.kind === 'calculator').map(tool => tool.id).sort()).toEqual([...TOOL_IDS].sort());
    expect(TOOLS.filter(tool => tool.kind === 'batch').map(tool => tool.id).sort()).toEqual(BATCH_IDS.filter(id => !STUDIO_IDS.some(studio => studio === id)).sort());
    expect(TOOLS.filter(tool => tool.kind === 'page').map(tool => tool.id).sort()).toEqual([...STUDIO_IDS, 'mohr-2d', 'mohr-3d'].sort());
    expect(TOOLS.filter(tool => tool.kind === 'model').map(tool => tool.id).sort()).toEqual(EXAMPLES.map(e => e.id).filter(id => !STUDIO_IDS.some(studio => studio === id)).sort());
  });

  it('files every tool under a topic and keeps a slot for stresses', () => {
    vi.stubGlobal('__PUBLIC_FEATURES__', { ...__PUBLIC_FEATURES__, tools: true });
    for (const tool of TOOLS) expect(TOPICS).toContain(tool.topic);
    expect(TOPICS).toEqual(['beams', 'stability', 'stresses', 'models']);
    expect(TOPICS.flatMap(toolsIn)).toHaveLength(TOOLS.length);
  });

  it('finds a tool by its path, with or without the trailing slash, and lists the index first', () => {
    expect(findTool('/tools/beam-frame')?.kind).toBe('model');
    expect(findTool('/tools/portal-frame/')?.kind).toBe('batch');
    expect(findTool('/tools')).toBeUndefined();
    expect(findTool('/tools/unknown')).toBeUndefined();
    expect(toolPaths()).toEqual(['/tools', ...TOOLS.map(tool => `/tools/${tool.id}`)]);
  });

  it('dates every tool by its review or by the day it states', () => {
    for (const tool of TOOLS) expect(toolLastmod(tool, toolReviews.batches), tool.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const latest = (batch: string) => toolReviews.batches.find(b => b.id === batch)!.reviews.map(r => r.date).sort().at(-1);
    expect(toolLastmod(findTool('/tools/portal-frame')!, toolReviews.batches)).toBe(latest('tools-batch-2'));
    expect(toolLastmod(findTool('/tools/cantilever-beam')!, toolReviews.batches)).toBe(latest('tools-batch-1'));
  });

  it('names and describes every tool and topic in all six languages', () => {
    for (const locale of PUBLIC_LOCALES) {
      for (const tool of TOOLS) {
        expect(text(locale, `tools.${tool.id}`), `${locale} ${tool.id}`).toBeTruthy();
        expect(text(locale, `tools.${tool.id}.subtitle`), `${locale} ${tool.id}`).toBeTruthy();
      }
      for (const topic of TOPICS) {
        expect(text(locale, `tools.topic.${topic}`), `${locale} ${topic}`).toBeTruthy();
        expect(text(locale, `tools.topic.${topic}.lead`), `${locale} ${topic}`).toBeTruthy();
      }
    }
  });

  it('keeps the tools hub strings in all six languages, out of the landing dictionary', () => {
    const keys = Object.keys(hubTranslations.en).sort();
    for (const locale of PUBLIC_LOCALES) {
      expect(Object.keys(hubTranslations[locale]).sort(), locale).toEqual(keys);
      for (const key of keys) expect(hubTranslations[locale][key].match(/\{\w+\}/g) ?? [], `${locale} ${key}`).toEqual(hubTranslations.en[key].match(/\{\w+\}/g) ?? []);
    }
    for (const key of keys) expect(PUBLIC_KEY_PREFIXES.some(prefix => key.startsWith(prefix)), key).toBe(false);
    for (const value of Object.values(hubTranslations.es)) expect(value).not.toMatch(/—|\b(mueve|mira|cambia) /);
  });
});
