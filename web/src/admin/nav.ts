import type { AdminPage } from './admin-route.svelte';

export type NavGroupKey = 'home' | 'people' | 'product' | 'growth' | 'system';

export const NAV_GROUPS: { key: NavGroupKey; pages: AdminPage[] }[] = [
  { key: 'home', pages: ['overview'] },
  { key: 'people', pages: ['users', 'institutions', 'map'] },
  { key: 'product', pages: ['metrics', 'projects', 'feedback', 'autoresearch', 'ai', 'provider'] },
  { key: 'growth', pages: ['ads'] },
  { key: 'system', pages: ['settings', 'allowlist', 'audit'] },
];
