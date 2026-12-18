function mountDebugger(document, cases) {
  const $ = (id) => document.getElementById(id);
  const sides = ["South", "North", "West", "East"];
  const label = ([f, z, b, d]) =>
    sides[f] +
    " · story " +
    (z + 1) +
    " · bay " +
    (b + 1) +
    (d ? " ↖" : " ↗");
  const equal = (a, b) => a.every((v, i) => v === b[i]);
  let choice = 0,
    revealed = false;
  cases.forEach((item, i) =>
    $("case").add(
      new document.defaultView.Option("#" + item.id + " · " + item.group, i),
    ),
  );
  $("case").value = 0;
  $("state").value = 1;
  $("method").value = "jepa";
  function face(grid, f, guess, missing, gaps) {
    const size = 34,
      x = (b) => 24 + b * size,
      y = (z) => 230 - z * size;
    const line = (a, b, c, d, color, w, dashed = false) =>
      '<line x1="' +
      x(a) +
      '" y1="' +
      y(b) +
      '" x2="' +
      x(c) +
      '" y2="' +
      y(d) +
      '" stroke="' +
      color +
      '" stroke-width="' +
      w +
      '" ' +
      (dashed ? 'stroke-dasharray="6 4"' : "") +
      "/>";
    const text = (a, b, msg) =>
      '<text x="' +
      a +
      '" y="' +
      b +
      '" fill="#d9edef" font-size="12" text-anchor="middle">' +
      msg +
      "</text>";
    const brace = ([, z, b, d], color, w, dashed) =>
      line(b + d, z, b + 1 - d, z + 1, color, w, dashed);
    let svg =
      '<svg viewBox="0 0 214 255" role="img" aria-label="' +
      sides[f] +
      ' elevation">' +
      text(109, 15, sides[f]);
    for (const [side, z, b] of gaps)
      if (side === f)
        svg +=
          '<rect x="' +
          x(b) +
          '" y="' +
          y(z + 1) +
          '" width="34" height="34" fill="#615582"/>';
    for (let z = 0; z <= 6; z++) {
      svg += line(0, z, 5, z, "#688898", 1.5);
      if (z < 6) svg += text(10, y(z + 0.5) + 4, z + 1);
    }
    for (let b = 0; b <= 5; b++) {
      svg += line(b, 0, b, 6, "#688898", 1.5);
      if (b < 5) svg += text(x(b + 0.5), 248, b + 1);
    }
    grid.forEach((row, z) =>
      row.forEach((state, b) => {
        for (let d = 0; d < 2; d++)
          if (state & (1 << d)) svg += brace([f, z, b, d], "#e1f1f4", 2.5);
      }),
    );
    if (missing && missing[0] === f) svg += brace(missing, "#59ecc5", 7);
    if (guess[0] === f) svg += brace(guess, "#ffbc58", 4, true);
    return svg + "</svg>";
  }
  function draw() {
    const item = cases[+$("case").value],
      removed = +$("state").value === 1;
    const frame = item.states[+removed],
      annotated = $("gaps").checked;
    const guesses =
      frame.ranks[$("method").value + (annotated ? "_annotated" : "")];
    const guess = guesses[choice];
    $("options").innerHTML = guesses
      .map(
        (p, i) =>
          '<button data-rank="' +
          i +
          '" aria-pressed="' +
          (choice === i) +
          '">' +
          (i + 1) +
          ". " +
          label(p) +
          "</button>",
      )
      .join("");
    document.querySelectorAll("[data-rank]").forEach(
      (btn) =>
        (btn.onclick = () => {
          choice = +btn.dataset.rank;
          draw();
        }),
    );
    $("faces").innerHTML = frame.cells
      .map((grid, f) =>
        face(
          grid,
          f,
          guess,
          revealed && removed ? item.missing : null,
          annotated ? item.gaps : [],
        ),
      )
      .join("");
    $("legend").textContent =
      "White · existing braces     /     Orange · selected guess" +
      (annotated ? "     /     Purple · marked openings" : "") +
      (revealed && removed ? "     /     Green · removed brace" : "");
    $("reveal").hidden = !removed;
    $("reveal").textContent = revealed ? "Hide answer" : "Reveal answer";
    let message =
      "The model sees the brace pattern only. The solver results are hidden until you reveal the answer.";
    if (!removed)
      message =
        "Nothing was removed. Every proposed addition here is a false lead.";
    else if (revealed) {
      const index = guesses.findIndex((p) => equal(p, item.missing));
      message =
        "Removed brace at " +
        label(item.missing) +
        ". " +
        (index < 0
          ? "It was outside the top three."
          : "It ranked #" + (index + 1) + ".") +
        " Peak story movement changed from " +
        item.states[0].mm.toFixed(3) +
        " to " +
        item.states[1].mm.toFixed(3) +
        " mm.";
    }
    $("result").textContent = message;
  }
  function reset() {
    choice = 0;
    revealed = false;
    draw();
  }
  $("case").onchange =
    $("state").onchange =
    $("method").onchange =
    $("gaps").onchange =
      reset;
  $("next").onclick = () => {
    $("case").value = (+$("case").value + 1) % cases.length;
    reset();
  };
  $("reveal").onclick = () => {
    revealed = !revealed;
    draw();
  };
  reset();
}
if (typeof module !== "undefined") module.exports = mountDebugger;
else
  mountDebugger(
    document,
    JSON.parse(document.getElementById("study").textContent),
  );
