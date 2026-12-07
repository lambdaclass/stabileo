import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { codeToModel } from '../format';
import { plainCodeFragment, readCodeFragment } from '../share';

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

  it('is refused when its text is not valid URL encoding', () => {
    const r = readCodeFragment('#code=t.%E0%A4%A');
    expect(r.snapshot).toBeNull();
    expect(r.errors[0]!.message).toBe('the link is damaged');
  });
});
