export type CardVariant = 'featured' | 'large' | 'medium' | 'small' | 'list';

/** `span` is out of 12 columns on a wide screen; `wide` takes the whole row on a two-column tablet. */
export type Slot<T> = { item: T; variant: CardVariant; span: number; wide: boolean };

const ROWS: { size: number; variant: CardVariant }[] = [
  { size: 2, variant: 'large' },
  { size: 3, variant: 'medium' },
  { size: 4, variant: 'list' },
  { size: 4, variant: 'small' },
  { size: 3, variant: 'medium' },
];

/** The index in rows of different sizes on a 12-column grid; a last, shorter row still fills its width. */
export function indexLayout<T>(items: T[]): Slot<T>[] {
  if (items.length === 0) return [];
  const slots: Slot<T>[] = [{ item: items[0], variant: 'featured', span: 12, wide: true }];
  let at = 1;
  for (let r = 0; at < items.length; r++) {
    const row = ROWS[r % ROWS.length];
    const take = items.slice(at, at + row.size);
    take.forEach((item, k) => {
      const lone = row.variant === 'list' && k === take.length - 1 && take.length % 2 === 1;
      const wide = row.variant === 'list' || (take.length % 2 === 1 && k === take.length - 1);
      slots.push({ item, variant: row.variant, span: row.variant === 'list' && !lone ? 6 : lone ? 12 : 12 / take.length, wide });
    });
    at += take.length;
  }
  return slots;
}
