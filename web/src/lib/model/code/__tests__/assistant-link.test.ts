import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { codeToModel } from '../format';
import { decodeCode, isPlainCodeFragment, plainCodeFragment, readCodeFragment } from '../share';

const doc = readFileSync(join(import.meta.dirname, '../../../../../public/ai/model-code.md'), 'utf8');
const example = /```stabileo-model\n([\s\S]*?)```/.exec(doc)![1]!;

describe('the model code page for assistants', () => {
  it('shows a model the app reads without an error', () => {
    const r = codeToModel(example);
    expect(r.errors).toEqual([]);
    expect(r.snapshot!.nodes).toHaveLength(4);
    expect(r.snapshot!.elements).toHaveLength(3);
    expect(r.snapshot!.supports).toHaveLength(2);
    expect(r.snapshot!.loads).toHaveLength(3);
  });

  it('links to the address this page is served at', () => {
    expect(readFileSync(join(import.meta.dirname, '../../../../../public/llms.txt'), 'utf8')).toContain('https://stabileo.com/ai/model-code.md');
  });
});

describe('a link that carries the model code as plain text', () => {
  it('opens the same model as the code itself', () => {
    expect(readCodeFragment(plainCodeFragment(example))).toEqual(codeToModel(example));
  });

  it('opens when an assistant leaves spaces and a stray % unencoded', () => {
    const handWritten = `#code=t.${example.replace(/\n/g, '%0A')}`;
    expect(readCodeFragment(handWritten)).toEqual(codeToModel(example));
    expect(decodeCode('t.50%25 and 50% of it')).toBe('50% and 50% of it');
  });

  it('is told apart from the compressed form', () => {
    expect(isPlainCodeFragment(plainCodeFragment(example))).toBe(true);
    expect(isPlainCodeFragment('#code=eJzLSM3JyQcABiwCFQ')).toBe(false);
  });
});
