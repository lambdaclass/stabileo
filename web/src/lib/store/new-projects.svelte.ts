/** `project-start.ts` for the screen: what new projects start with, current when another window changes it. */
import type { ProjectStart } from '../model/project-setup';
import type { AxesChoice } from '../axes/frame';
import { projectStart, setProjectStart, startAxes } from './project-start';
import { uiStore } from './ui.svelte';
import { t } from '../i18n';

let version = $state(0);
if (typeof window !== 'undefined') window.addEventListener('storage', () => { version++; });

export const newProjects = {
  get start(): ProjectStart { void version; return projectStart(); },
  get axes(): AxesChoice { void version; return startAxes(); },
  set(patch: Partial<ProjectStart>): void {
    if (!setProjectStart(patch)) uiStore.toast(t('templates.storageFull'), 'error');
    version++;
  },
};
