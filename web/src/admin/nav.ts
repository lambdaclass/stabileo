import type { AdminPage } from './admin-route.svelte';

export const NAV_GROUPS: { key: 'people' | 'product' | 'growth' | 'system'; pages: AdminPage[] }[] = [
  { key: 'people', pages: ['users', 'institutions', 'map'] },
  { key: 'product', pages: ['metrics', 'projects', 'feedback', 'autoresearch'] },
  { key: 'growth', pages: ['ads'] },
  { key: 'system', pages: ['settings', 'allowlist', 'audit'] },
];
