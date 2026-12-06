export type PaperLocale = 'en' | 'es' | 'pt';

export const PAPER_LOCALES: readonly PaperLocale[] = ['en', 'es', 'pt'];

export type PaperCopy = {
  headline: string;
  summary: string;
  idea: string[];
  findings: { value: string; text: string }[];
  figureAlt: string;
  figureCaption: string;
  machine: string[];
  numerical: string[];
  limits: string;
};

export type StabileoPaper = {
  paperId: string;
  /** research/papers/papers/<folder> in this repository. */
  folder: string;
  /** research/papers/<lean>, the paper's own Lean 4 library, when it has one. */
  lean: string | null;
  /** /screenshots/<base>-{800,1600}.{avif,webp}; w and h are the 1600 px file's size. */
  figure: { base: string; w: number; h: number };
  copy: Record<PaperLocale, PaperCopy>;
};

export function paperLocale(locale: string): PaperLocale {
  return (PAPER_LOCALES as readonly string[]).includes(locale) ? (locale as PaperLocale) : 'en';
}
