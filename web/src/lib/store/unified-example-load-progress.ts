import { generateSavedLoads } from './saved-loads';
import { EngineMessageError, msg } from '../codes/message';
import { teAll } from '../i18n/engine-text';
import type { LoadExampleModel } from './example-load-progress';
import { exampleProgress } from './example-progress.svelte';
import { nextFrame } from './mesh-progress.svelte';

export function generateExampleLoads(nameKey: string): void {
  const reasons = generateSavedLoads();
  if (reasons) throw new EngineMessageError(msg('pro.examples.loadGenerationRefused', {
    example: msg(nameKey),
    reasons: teAll(reasons).join(' '),
  }));
}

export async function withExampleProgress(name: string, load: LoadExampleModel): Promise<void> {
  exampleProgress.begin(name);
  try {
    await nextFrame();
    await load(async () => {
      exampleProgress.step('loads');
      await nextFrame();
    });
    exampleProgress.step('draw');
    await nextFrame();
  } finally {
    exampleProgress.end();
  }
}
