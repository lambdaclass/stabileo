type Entry = { id: string; doi: string; crossref: { title: string; authors: string[]; year: number } };

function bibName(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? `${parts.at(-1)}, ${parts.slice(0, -1).join(' ')}` : name;
}

export function bibtexKey(id: string): string {
  return id.replace(/[^a-z0-9]/gi, '');
}

export function bibtex(entry: Entry): string {
  return [
    `@misc{${bibtexKey(entry.id)},`,
    `  author    = {${entry.crossref.authors.map(bibName).join(' and ')}},`,
    `  title     = {{${entry.crossref.title}}},`,
    `  year      = {${entry.crossref.year}},`,
    '  publisher = {Zenodo},',
    '  note      = {Preprint},',
    `  doi       = {${entry.doi}},`,
    `  url       = {https://doi.org/${entry.doi}}`,
    '}',
  ].join('\n');
}
