"""Package only known offline HTML demos. Never export inputs or checkpoints."""

import json
import zipfile
from html import escape
from pathlib import Path

HERE = Path(__file__).resolve().parent
CARDS = (
    (
        "proposals.html",
        "AI and Rust",
        "Three tries to save steel",
        "Compare the two models and a fixed list. See why the lightest proposal can lose.",
    ),
    (
        "sizing.html",
        "Brace sizing",
        "How light can the braces go?",
        "Try five tube sizes in four bays. Change the drift limit and turn the wind across 384 frames.",
    ),
    (
        "priority.html",
        "Checking predictions",
        "Which brace moves need a second look?",
        "Choose a review budget and reveal the biggest errors in 6,144 brace moves across 384 frames.",
    ),
    (
        "world.html",
        "Structural world model",
        "What changes when you add a brace?",
        "Change the wind, add braces and compare movement at each roof corner with Rust.",
    ),
    (
        "policy.html",
        "Three solver checks",
        "Which three layouts would you check?",
        "Explore all 552 frames. Compare JEPA, direct prediction and other ways to choose three of 924 brace layouts.",
    ),
    (
        "transfer.html",
        "Graph learning",
        "Can a model learn where to put braces?",
        "Pick four bays out of eight. See which three layouts the model chose and compare them with all 70 Rust analyses.",
    ),
    (
        "revision.html",
        "Model review",
        "Why won’t this frame solve?",
        "Find two joints in the same place. Reconnect a brace, test a beam release and keep a planned opening.",
    ),
    (
        "active.html",
        "Sensor placement",
        "Where should we measure next?",
        "Take up to four readings on a 3D frame. Watch the suggested joint change and compare false alarms across methods.",
    ),
    (
        "shed.html",
        "Design search",
        "What does clearance cost?",
        "Raise the centre of a 30 m truss or increase the required roof loads. Compare steel mass and inspect a section cut.",
    ),
    (
        "reliability.html",
        "Measurement uncertainty",
        "When should the model withhold a guess?",
        "Compare correct guesses, mistakes and abstentions when loads, stiffness or instrument readings change.",
    ),
    (
        "members/demo.html",
        "Model review",
        "Which gap matters most?",
        "Look for the deleted member. Change the question to see which addition most reduces movement under load.",
    ),
    (
        "debugger/demo.html",
        "Model review",
        "Can a planned opening fool the model?",
        "Inspect a facade and mark a gap as intentional. Watch how the remaining suggestions change.",
    ),
    (
        "planner/demo.html",
        "Bracing",
        "What happens after three edits?",
        "Start without braces. Add one X at a time and compare movement in millimeters along two paths.",
    ),
    (
        "pairs/demo.html",
        "Bracing",
        "Which three layouts should Rust check?",
        "Compare fifteen possible pairs of braces with the three shortlisted layouts.",
    ),
    (
        "hybrid/demo.html",
        "Bracing",
        "How far can six analyses go?",
        "Watch a search change direction after each solver result. Compare the final layout with a simple motion rule.",
    ),
    (
        "corners/demo.html",
        "Bracing",
        "Does tracking each corner help?",
        "Try buildings 6014 and 6035. Compare the corner model with the physics rule and look for a missed target.",
    ),
)


def reliability():
    metrics = Path("members/projected-metrics.json")
    source = "Local run"
    if not metrics.is_file():
        metrics = HERE.parent / "reference" / "projected-metrics.json"
        source = "Reference run"
    data = json.loads(metrics.read_text())
    payload = json.dumps(data, allow_nan=False, separators=(",", ":")).replace(
        "<", r"\u003c"
    )
    html = (
        (HERE / "reliability.html")
        .read_text()
        .replace("METRIC_SOURCE", source)
        .replace("/*MEMBER_CSS*/", (HERE / "member_review.css").read_text())
        .replace("PROJECTED_DATA", payload)
    )
    Path("reliability.html").write_text(html)


def shed():
    source = Path("shed/comparison.json")
    study = json.loads(source.read_text()) if source.is_file() else None
    if study and "levels" not in study["results"][0]:
        print(
            "Using the saved shed demo. Run the shed experiment to add roof load options locally."
        )
        study = None
    if study is None:
        study = json.loads((HERE.parent / "reference" / "shed.json").read_text())
    for key in ("refinement", "search", "confirmation"):
        study[key] = json.loads(
            (HERE.parent / "reference" / f"shed-{key}.json").read_text()
        )
    data = json.dumps(study, allow_nan=False, separators=(",", ":")).replace(
        "<", r"\u003c"
    )
    page = (
        (HERE / "shed.html")
        .read_text()
        .replace("/*SHED_CONTROLLER*/", (HERE / "shed.js").read_text())
        .replace("SHED_DATA", data)
    )
    Path("shed.html").write_text(page)


def bracing_demo(name, result, folder="transfer"):
    file = Path(folder) / result
    if not file.is_file():
        file = HERE.parent / "reference" / f"{name}.json"
    study = json.loads(file.read_text())
    data = json.dumps(study, allow_nan=False, separators=(",", ":")).replace(
        "<", r"\u003c"
    )
    page = (
        (HERE / f"{name}.html")
        .read_text()
        .replace("/*MEMBER_CSS*/", (HERE / "member_review.css").read_text())
        .replace("/*DRAW_FRAME*/", (HERE / "frame.js").read_text())
        .replace("/*TRANSFER_VIEW*/", (HERE / f"{name}.js").read_text())
        .replace("TRANSFER_DATA", data)
    )
    Path(f"{name}.html").write_text(page)


def build():
    bracing_demo("proposals", "demo.json", "sizing/proposal")
    bracing_demo("sizing", "demo.json", "sizing")
    bracing_demo("priority", "priority.json", "world/force-study")
    bracing_demo("world", "demo.json", "world")
    bracing_demo("transfer", "report.json")
    bracing_demo("policy", "policy-report.json")
    shed()
    reliability()
    study = json.loads((HERE.parent / "reference" / "roof-preview.json").read_text())
    frame = study["frames"][study["start"]]
    hero = {k: frame[k] for k in ("nodes", "members", "braces", "gaps", "sensors")}
    full = Path("members/sensors.html").is_file()
    first = "members/sensors.html" if full else "preview.html"
    paths = [first]
    cards = []
    for path, category, title, body in CARDS:
        if not Path(path).is_file():
            continue
        paths.append(path)
        cards.append(
            f'<a class="card" href="{path}"><small>{category}</small><h3>{escape(title)}</h3><p>{escape(body)}</p><b>Open experiment →</b></a>'
        )
    template = (HERE / "gallery.html").read_text()
    data = json.dumps(hero, separators=(",", ":"), allow_nan=False).replace(
        "<", r"\u003c"
    )
    html = (
        template.replace("FIRST_LINK", first)
        .replace("FRAME_COUNT", "24" if full else "3")
        .replace("<!--CARDS-->", "\n".join(cards))
        .replace("/*DRAW_FRAME*/", (HERE / "member_draw.js").read_text())
        .replace("FRAME_DATA", data)
    )
    Path("index.html").write_text(html)
    # Use a fixed timestamp and a small explicit allowlist for portable replay.
    tmp = Path("offline.tmp")
    with zipfile.ZipFile(tmp, "w") as archive:
        for path in ["index.html", *paths]:
            archive.writestr(
                zipfile.ZipInfo(path),
                Path(path).read_bytes(),
                compress_type=zipfile.ZIP_DEFLATED,
            )
    with zipfile.ZipFile(tmp) as archive:
        if archive.testzip() or archive.namelist() != ["index.html", *paths]:
            raise ValueError("Incomplete demo archive")
    tmp.replace("stabileo-demos.zip")
    print(len(paths), "offline demos", flush=True)


if __name__ == "__main__":
    build()
