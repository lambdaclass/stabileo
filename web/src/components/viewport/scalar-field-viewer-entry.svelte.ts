/**
 * Entry of the research viewer bundle (vite.research-viewer.config.ts): the app's
 * ScalarFieldViewer, built on its own so research pages can load it at run time without changing
 * how the application's chunks are split. The page passes plain data and gets an update handle.
 */
import { mount, unmount } from 'svelte';
import ScalarFieldViewer from './ScalarFieldViewer.svelte';
import { setSceneTheme } from '../../lib/three/selection-helpers';
import { setInkTheme } from '../../lib/theme/ink';

export type ViewerProps = Record<string, unknown>;

/** The scene reads its colours when it is built, so a page that changes theme mounts the viewer again. */
export function mountScalarFieldViewer(target: HTMLElement, initial: ViewerProps) {
  const light = target.ownerDocument?.documentElement.dataset.theme === 'light';
  setInkTheme(light);
  setSceneTheme(light, 'public');
  const props = $state({ ...initial });
  const component = mount(ScalarFieldViewer, { target, props: props as never }) as { fit?: () => void };
  return {
    update(next: ViewerProps) {
      Object.assign(props, next);
    },
    fit() {
      component.fit?.();
    },
    destroy() {
      unmount(component);
    },
  };
}
