import type { ExamplePreview } from './preview-geometry';

let map = $state<Record<string, ExamplePreview> | null>(null);
let requested = false;

function request(): void {
  if (requested) return;
  requested = true;
  const base = import('./previews.generated.json').then((m) => m.default as Record<string, ExamplePreview>);
  const unified = __PUBLIC_FEATURES__.proPlatesUnified
    ? import('./previews.unified.generated.json').then((m) => m.default as Record<string, ExamplePreview>)
    : Promise.resolve({});
  void Promise.all([base, unified]).then(([b, u]) => { map = { ...b, ...u }; });
}

export const examplePreviews = {
  get(id: string): ExamplePreview | undefined {
    request();
    return map?.[id];
  },
};
