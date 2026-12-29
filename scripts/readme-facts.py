import argparse
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
START = '<!-- readme-facts:start -->'
END = '<!-- readme-facts:end -->'
VALIDATION = 'engine/tests/validation'
PUBLISHED = ('benchmarks', 'commercial', 'open_source', 'textbooks')
EXPERIMENTS = 'web/src/components/research/experiments.ts'
CATALOGUE = 'research/papers.json'
EXAMPLES = 'web/src/lib/data/pro-examples.ts'
OFFERED = 'web/src/lib/i18n/offered.ts'
COMPLETE = 'web/src/lib/i18n/locales/complete'
FEATURES = 'web/config/features.json'
ALWAYS_COMPLETE = ('es', 'en', 'pt')
OFFERED_LIST = re.compile(r'export const OFFERED_LOCALES[^=]*=([^;]*);')
# A literal code, or a spread offered only when a feature flag is on: ...(research ? ['hu' as const] : [])
OFFERED_ITEM = re.compile(r"\.\.\.\((\w+) \? \[([^\]]*)\] : \[\]\)|'([a-z]{2})'")
ENTRY = re.compile(r"entry\(\{\s*id: '[^']+'.*?stats: \{([^}]*)\}", re.DOTALL)

NAMES = {
    'en': {'en': 'English', 'es': 'Spanish', 'pt': 'Portuguese', 'de': 'German', 'fr': 'French',
           'tr': 'Turkish', 'zh': 'Chinese', 'hu': 'Hungarian', 'it': 'Italian', 'nl': 'Dutch',
           'ru': 'Russian', 'id': 'Indonesian', 'ja': 'Japanese', 'vi': 'Vietnamese', 'ko': 'Korean',
           'pl': 'Polish', 'ar': 'Arabic', 'hi': 'Hindi'},
    'es': {'en': 'inglés', 'es': 'español', 'pt': 'portugués', 'de': 'alemán', 'fr': 'francés',
           'tr': 'turco', 'zh': 'chino', 'hu': 'húngaro', 'it': 'italiano', 'nl': 'neerlandés',
           'ru': 'ruso', 'id': 'indonesio', 'ja': 'japonés', 'vi': 'vietnamita', 'ko': 'coreano',
           'pl': 'polaco', 'ar': 'árabe', 'hi': 'hindi'},
}

READMES = {'README.md': 'en', 'README.es.md': 'es'}


def is_ignored(attribute):
    return attribute.startswith('#[ignore') or (attribute.startswith('#[cfg_attr') and 'ignore' in attribute)


def validation_tests(root):
    """Test functions under the published-source folders, not counting ignored ones. Comments and
    blank lines between the attributes and the `fn` keep the attributes, as rustc does."""
    count = 0
    paths = sorted(p for folder in PUBLISHED for p in (root / VALIDATION / folder).rglob('*.rs'))
    for path in paths:
        attributes = []
        for line in path.read_text(encoding='utf-8').splitlines():
            rest = line.strip()
            while rest.startswith('#['):
                end = rest.find(']')
                if end < 0:
                    break
                attributes.append(rest[:end + 1].replace(' ', ''))
                rest = rest[end + 1:].strip()
            if not rest or rest.startswith('//'):
                continue
            if '#[test]' in attributes and not any(is_ignored(a) for a in attributes):
                count += 1
            attributes = []
    return count


def research(root):
    ids = re.findall(r"paperId: '([^']+)'", (root / EXPERIMENTS).read_text(encoding='utf-8'))
    papers = json.loads((root / CATALOGUE).read_text(encoding='utf-8'))['papers']
    status = {p['id']: p.get('status') for p in papers}
    missing = [i for i in ids if i not in status]
    if missing:
        raise SystemExit(f'{EXPERIMENTS}: not in {CATALOGUE}: {", ".join(missing)}')
    figures = sum(1 for i in ids if status[i] == 'published-figures-compared')
    return len(ids), figures, len(papers)


def examples(root):
    text = (root / EXAMPLES).read_text(encoding='utf-8')
    entries = ENTRY.findall(text)
    if not entries or len(entries) != text.count('entry({'):
        raise SystemExit(f"{EXAMPLES}: read {len(entries)} entry({{ id, stats }}) of {text.count('entry({')}")
    members = [int(m) for s in entries for m in re.findall(r'members: (\d+)', s)]
    if not members:
        raise SystemExit(f'{EXAMPLES}: no example states its members')
    return len(entries), max(members)


def languages(root):
    text = (root / OFFERED).read_text(encoding='utf-8')
    found = OFFERED_LIST.search(text)
    if not found:
        raise SystemExit(f'{OFFERED}: OFFERED_LOCALES not found')
    production = json.loads((root / FEATURES).read_text(encoding='utf-8'))['production']
    codes = []
    for gate, gated, code in OFFERED_ITEM.findall(found[1]):
        if not gate:
            codes.append(code)
            continue
        if gate not in production:
            raise SystemExit(f'{OFFERED}: {gate} is not a feature in {FEATURES}')
        if production[gate]:
            codes += re.findall(r"'([a-z]{2})'", gated)
    complete = root / COMPLETE
    offered = []
    for code in codes:
        flag = complete / f'{code}.ts'
        if re.search(r'COMPLETE = true', flag.read_text(encoding='utf-8')) if flag.exists() else code in ALWAYS_COMPLETE:
            offered.append(code)
    return offered


def facts(root):
    tests = validation_tests(root)
    runnable, figures, catalogued = research(root)
    count, largest = examples(root)
    return {'tests': tests, 'runnable': runnable, 'figures': figures, 'catalogued': catalogued,
            'examples': count, 'largest': largest, 'languages': languages(root)}


def thousands(n, lang):
    return f'{n:,}'.replace(',', '.' if lang == 'es' else ',')


def series(items, lang):
    joiner = ' y ' if lang == 'es' else ' and '
    return items[0] if len(items) == 1 else ', '.join(items[:-1]) + joiner + items[-1]


def block(f, lang):
    unnamed = [c for c in f['languages'] if c not in NAMES[lang]]
    if unnamed:
        raise SystemExit(f"scripts/readme-facts.py: add the name of {', '.join(unnamed)} to NAMES")
    names = series([NAMES[lang][c] for c in f['languages']], lang)
    if lang == 'es':
        lines = [
            f"- **{thousands(f['tests'], lang)}** tests que comparan el motor con fuentes publicadas: benchmarks como NAFEMS y MacNeal–Harder, manuales de verificación, problemas de libro y la respuesta de otros programas ([`{VALIDATION}`]({VALIDATION})).",
            f"- **{f['runnable']}** papers y benchmarks clásicos reproducidos en [Stabileo Research](https://stabileo.com/es/research/), que corren en el navegador; **{f['figures']}** de ellos comparados figura por figura con el paper publicado. El catálogo tiene **{f['catalogued']}** papers ([`research/papers.yaml`](research/papers.yaml)).",
            f"- **{f['examples']}** ejemplos listos para calcular en PRO, desde un primer pórtico plano hasta un estadio de {thousands(f['largest'], lang)} barras.",
            f"- La interfaz en **{len(f['languages'])}** idiomas: {names}.",
        ]
    else:
        lines = [
            f"- **{thousands(f['tests'], lang)}** tests that check the engine against published sources: benchmarks such as NAFEMS and MacNeal–Harder, verification manuals, textbook problems and other programs' answers ([`{VALIDATION}`]({VALIDATION})).",
            f"- **{f['runnable']}** papers and classic benchmarks reproduced in [Stabileo Research](https://stabileo.com/en/research/), runnable in the browser; **{f['figures']}** of them compared figure by figure with the published paper. The catalogue holds **{f['catalogued']}** papers ([`research/papers.yaml`](research/papers.yaml)).",
            f"- **{f['examples']}** ready-to-solve examples in PRO, from a first plane frame to a stadium of {thousands(f['largest'], lang)} members.",
            f"- The interface in **{len(f['languages'])}** languages: {names}.",
        ]
    return '\n'.join([START, *lines, END])


def replaced(text, new_block, name):
    if text.count(START) != 1 or text.count(END) != 1:
        raise SystemExit(f'{name}: expected one {START} … {END} block')
    head, rest = text.split(START, 1)
    _, tail = rest.split(END, 1)
    return head + new_block + tail


def main(argv=None):
    parser = argparse.ArgumentParser(description='The numbers in the README, measured from the repository.')
    parser.add_argument('--write', action='store_true', help='rewrite the blocks instead of checking them')
    parser.add_argument('--root', type=pathlib.Path, default=ROOT)
    args = parser.parse_args(argv)
    f = facts(args.root)
    stale = []
    for name, lang in READMES.items():
        path = args.root / name
        text = path.read_text(encoding='utf-8')
        new = replaced(text, block(f, lang), name)
        if new != text:
            if args.write:
                path.write_text(new, encoding='utf-8')
            stale.append(name)
    if stale and not args.write:
        print(f"README numbers are out of date in {', '.join(stale)}. Run `make readme.facts` and commit the result.", file=sys.stderr)
        return 1
    for name in stale:
        print(f'updated {name}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
