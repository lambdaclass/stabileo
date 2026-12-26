"""Bundle an offline frame viewer with only the Python standard library."""

import argparse
import json
from pathlib import Path

AI = Path(__file__).resolve().parents[1]
DEMO = AI / "demo"
REFERENCE = AI / "reference" / "roof-preview.json"
FRAMES = (34009, 34003, 34000)


def bundle(name, output, data):
    payload = json.dumps(data, separators=(",", ":"), allow_nan=False)
    template = (DEMO / (name + ".html")).read_text()
    script = (
        (DEMO / "member_draw.js").read_text()
        + "\n"
        + (DEMO / (name + ".js")).read_text()
    )
    css = (DEMO / "member_review.css").read_text()
    Path(output).write_text(
        template.replace("/*MEMBER_CSS*/", css)
        .replace("/*MEMBERS_JS*/", script)
        .replace("MEMBER_DATA", payload.replace("<", r"\u003c"))
    )


def subset(study):
    """Keep the same three illustrative cases across reference updates."""
    rows = {row["id"]: row for row in study["frames"]}
    return {
        "selected": study["selected"],
        "start": 0,
        "frames": [rows[i] for i in FRAMES],
    }


def capture():
    source = Path("sensors.html").read_text()
    payload = source.split('<script id="study" type="application/json">', 1)[1].split(
        "</script>", 1
    )[0]
    data = subset(json.loads(payload))
    # Keep numeric arrays compact while separating the individual frame records.
    body = json.dumps(data, allow_nan=False, separators=(",", ":"))
    REFERENCE.write_text(body.replace('},{"id":', '},\n{"id":') + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--capture",
        action="store_true",
        help="Refresh the three reference cases from a full run.",
    )
    if parser.parse_args().capture:
        capture()
    study = json.loads(REFERENCE.read_text())
    if tuple(row["id"] for row in study["frames"]) != FRAMES:
        raise ValueError("Incomplete reference preview")
    bundle("sensors", "preview.html", study)
