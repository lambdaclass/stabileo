export type GalleryTab = 'literature' | 'own';

export const GALLERY_TABS: readonly GalleryTab[] = ['literature', 'own'];

const OWN_HASHES = ['#original-research', '#stabileo-research', '#jaie-2026', '#original'];

export const tabOfHash = (hash: string): GalleryTab => (OWN_HASHES.includes(hash) ? 'own' : 'literature');

export const hashOfTab = (tab: GalleryTab): string => (tab === 'own' ? '#stabileo-research' : '');

export function tabAfterKey(current: GalleryTab, key: string): GalleryTab | undefined {
  const i = GALLERY_TABS.indexOf(current);
  const n = GALLERY_TABS.length;
  const to = ({ ArrowRight: i + 1, ArrowLeft: i - 1 + n, Home: 0, End: n - 1 } as Record<string, number | undefined>)[key];
  return to === undefined ? undefined : GALLERY_TABS[to % n];
}
