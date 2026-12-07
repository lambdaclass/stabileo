import { publicUrl } from '../../../lib/i18n/public-routes';
import { CODE_AUDIT_PATH } from './data';
import { AUDIT_STRINGS, type AuditLocale } from './i18n';

export type SectionHead = { path: string; title: string; description: string; graph: Record<string, unknown>[] };

export function codeAuditHead(locale: AuditLocale, labels: { research: string; researchTitle: string }): SectionHead {
  const t = AUDIT_STRINGS[locale];
  const url = publicUrl(CODE_AUDIT_PATH, locale);
  const gallery = publicUrl('/research', locale);
  return {
    path: CODE_AUDIT_PATH,
    title: `${t.metaTitle} — Stabileo Research`,
    description: t.metaDescription,
    graph: [
      {
        '@type': 'Article',
        '@id': `${url}#article`,
        url,
        mainEntityOfPage: url,
        headline: t.title,
        name: t.title,
        description: t.metaDescription,
        inLanguage: locale,
        isPartOf: { '@type': 'CollectionPage', '@id': gallery, name: labels.researchTitle },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Stabileo', item: publicUrl('/', locale) },
          { '@type': 'ListItem', position: 2, name: labels.research, item: gallery },
          { '@type': 'ListItem', position: 3, name: t.title, item: url },
        ],
      },
    ],
  };
}
