import argparse
import json
import re
from pathlib import Path


def plain(markdown):
    return re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", markdown).replace("**", "")


def sentences(paragraph, count):
    return "".join(re.split(r"(?<=。)|(?<=\. )", paragraph)[:count]).rstrip()


def rows(section, *, advisories=True):
    lines = [line.strip() for line in section.splitlines() if line.strip()]
    first = next((i for i, line in enumerate(lines) if "|" in line), len(lines))
    table = lines[first:]
    if any(not line.startswith("|") or not line.endswith("|") for line in table):
        raise ValueError("Malformed release table row")
    if len(table) >= 2 and re.fullmatch(r"\|(?:\s*:?-+:?\s*\|)+", table[1]):
        table = table[2:]
    if not table:
        raise ValueError("Release table has no data rows")
    result = []
    for line in table:
        cells = [plain(cell.strip()) for cell in line[1:-1].split("|")]
        pattern, width = (r"SA-\d{4}-\d{3}", 3) if advisories else (r"\d+", 2)
        if not line.endswith("|") or not re.fullmatch(pattern, cells[0]) or len(cells) != width or not all(cells):
            raise ValueError(f"Malformed release table row: {line}")
        result.append(cells)
    return result


def sync(root, locale):
    source = (root / "docs/releases" / f"v0.6.1.{locale}.md").read_text()
    article = root / "web/src/lib/blog/translations" / locale / "stabileo-0-6-1.ts"
    text = article.read_text()
    prefix, declaration, remainder = text.partition("const body: PostBody =")
    literal = remainder.lstrip()
    body, length = json.JSONDecoder().raw_decode(literal)
    sections = re.split(r"^## ", source, flags=re.MULTILINE)
    _, action, advisories, changes, other, limitations = sections
    blocks = body["blocks"]
    tables = [block for block in blocks if block["k"] == "table"]
    [advisory_table, changes_table] = tables
    [limitations_list] = [block for block in blocks if block["k"] == "ul"]
    paragraphs = [block for block in blocks if block["k"] == "p"]
    [introduction, _, other_changes] = paragraphs
    [note] = [block for block in blocks if block["k"] == "note"]
    body["title"] = source.splitlines()[0].removeprefix("# ")
    introduction["t"] = plain(action.split("\n\n")[1])
    body["excerpt"] = sentences(introduction["t"], 2)
    note["t"] = plain(advisories.split("\n\n")[1])
    advisory_table["rows"] = rows(advisories)
    changes_table["rows"] = rows(changes, advisories=False)
    other_changes["t"] = sentences(plain(other.split("\n\n")[1]), 3)
    items = re.split(r"^ {0,3}[-*+] +", limitations, flags=re.MULTILINE)[1:]
    if not items or any(not item.strip() for item in items):
        raise ValueError("Release limitations must contain nonempty list items")
    limitations_list["items"] = [plain(" ".join(item.split())) for item in items]
    whitespace = remainder.removesuffix(literal)
    encoded = json.dumps(body, ensure_ascii=False, indent=2)
    article.write_text(prefix + declaration + whitespace + encoded + literal[length:])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("locale", choices=["de", "fr", "hu", "it", "nl", "tr", "zh"], nargs="+")
    for locale in parser.parse_args().locale:
        sync(Path(__file__).resolve().parents[1], locale)
