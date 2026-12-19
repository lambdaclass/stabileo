import { SHOWN_PRO_EXAMPLES, type ProExample } from '../../data/pro-examples';

export const COLLECTIONS = ['edif', 'ind', 'cub', 'pue', 'tor', 'cab', 'fun', 'tq', 'est', 'mad', 'ver'] as const;
export type CollectionId = (typeof COLLECTIONS)[number];

export type LibraryMaterial = 'rc' | 'steel' | 'mixed' | 'cable' | 'timber' | 'masonry';

export interface LibraryVariant { example: string; labelKey: string; featured?: boolean }
export interface LibraryCard { id: string; titleKey: string; collections: CollectionId[]; materials: LibraryMaterial[]; variants: LibraryVariant[] }

const one = (id: string, example: string, collections: CollectionId[], materials: LibraryMaterial[], featured = false): LibraryCard =>
  ({ id, titleKey: `ex.${example}`, collections, materials, variants: [{ example, labelKey: `ex.${example}`, featured }] });

const many = (id: string, collections: CollectionId[], materials: LibraryMaterial[], variants: Array<[string, boolean?]>): LibraryCard =>
  ({ id, titleKey: `library.card.${id}`, collections, materials, variants: variants.map(([example, featured]) => ({ example, labelKey: `library.variant.${example}`, featured: !!featured })) });

export const LIBRARY_CARDS: readonly LibraryCard[] = [
  one('party-wall', 'pro-rc-party-wall', ['edif'], ['rc'], true),
  one('rc-house', 'pro-rc-house', ['edif'], ['rc']),
  many('rc-frames', ['edif'], ['rc'], [['pro-rc-four-storey'], ['pro-rc-steel-columns'], ['pro-rc-lift-core']]),
  one('diagrid', 'xl-diagrid-tower', ['edif', 'tor'], ['steel']),
  one('simple-shed', 'pro-simple-shed', ['ind', 'cub'], ['steel'], true),
  one('crane-hangar', 'pro-crane-hangar', ['ind'], ['steel'], true),
  one('storehouse', 'pro-concrete-wall-storehouse', ['ind'], ['rc', 'steel']),
  one('pipe-rack', 'pipe-rack', ['ind'], ['steel']),
  many('rc-tanks', ['tq', 'ind'], ['rc'], [['pro-tank-rc'], ['pro-digester']]),
  one('steel-tank', 'pro-tank-steel', ['tq', 'ind'], ['steel']),
  many('elevated-tank', ['tq', 'tor'], ['rc'], [['pro-elevated-tank', true], ['pro-intze-tower']]),
  one('gas-sphere', 'pro-gas-sphere', ['tq', 'ind'], ['steel']),
  one('silo', 'pro-steel-silo', ['tq', 'ind'], ['steel'], true),
  many('rc-shells', ['cub', 'tq'], ['rc'], [['pro-barrel-shell'], ['pro-rc-dome']]),
  one('umbrellas', 'pro-hypar-umbrellas', ['cub', 'tq'], ['rc'], true),
  one('guyed-tower', 'pro-guyed-tower', ['tor', 'cab'], ['steel', 'cable']),
  one('offshore', 'offshore-platform', ['tor', 'ind'], ['steel']),
  one('mat', 'mat-foundation', ['fun'], ['rc']),
  one('bombonera', 'la-bombonera', ['est'], ['rc', 'steel'], true),
  one('scordelis-lo', 'pro-scordelis-lo', ['ver', 'cub'], ['rc']),
];

export interface ShownCard extends LibraryCard { examples: ProExample[] }

export function shownCards(offered: readonly ProExample[] = SHOWN_PRO_EXAMPLES): ShownCard[] {
  const byId = new Map(offered.map((e) => [e.id, e]));
  return LIBRARY_CARDS.flatMap((c) => {
    const variants = c.variants.filter((v) => byId.has(v.example));
    return variants.length ? [{ ...c, variants, examples: variants.map((v) => byId.get(v.example)!) }] : [];
  });
}

export function uncarded(offered: readonly ProExample[] = SHOWN_PRO_EXAMPLES): string[] {
  const listed = new Set(LIBRARY_CARDS.flatMap((c) => c.variants.map((v) => v.example)));
  return offered.filter((e) => !listed.has(e.id)).map((e) => e.id);
}

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function cardMatches(words: string, text: string): boolean {
  const hay = fold(text);
  return fold(words).split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}
