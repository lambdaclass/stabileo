function mountSensors(document, { frames, start, selected }) {
  const $ = (id) => document.getElementById(id);
  const rms = (v) => Math.sqrt(v.reduce((s, x) => s + x * x, 0) / v.length);
  const mm = (x) => x.toFixed(4);
  const describe = (g) =>
    (g.kind === "column" ? "Column" : "Beam " + g.axis) +
    " · story " +
    g.story +
    " · " +
    g.ends.join(" → ");
  frames.forEach((row, i) =>
    $("case").add(
      new document.defaultView.Option("#" + row.id + " · " + row.group, i),
    ),
  );
  $("case").value = start;
  $("condition").value = "low";
  $("method").value = "selected";
  $("selected").textContent =
    selected.model.toUpperCase() + " + geometry · selected";
  let pick = 0,
    revealed = false;
  function draw(reset = false) {
    const row = frames[+$("case").value];
    const state = row.conditions[$("condition").value];
    const candidates = state.methods[$("method").value];
    const before = rms(state.before);
    const errors = candidates.map((c) => rms(c.error));
    const best = errors.indexOf(Math.min(...errors));
    const alarm = before > state.threshold;
    const matches = errors.filter((value) => value <= state.threshold).length;
    const recommend = alarm && matches > 0;
    if (reset) {
      pick = best;
      revealed = false;
    }
    const candidate = candidates[pick],
      gap = row.gaps[candidate.index],
      truth = row.gaps[row.removed];
    const whole = $("whole").checked || (revealed && truth.story !== gap.story);
    $("caption").textContent =
      describe(gap) + (whole ? " · whole frame" : " · selected story");
    $("view").innerHTML = drawReview(
      row,
      candidate.index,
      +$("angle").value,
      whole,
      revealed ? row.removed : null,
      row.sensors,
    );
    $("legend").textContent =
      "Orange · selected gap" +
      (whole ? "   /   Cyan · roof instruments" : "") +
      (revealed ? "   /   Green · missing member" : "");
    $("count").textContent =
      "3 of " + row.gaps.length + " gaps checked · in shortlist order";
    $("summary").innerHTML =
      "Roof error before filling a gap <strong>" +
      mm(before) +
      " mm</strong><br>Noise threshold " +
      mm(state.threshold) +
      " mm";
    $("choices").innerHTML = candidates
      .map(
        (c, i) =>
          `<button data-pick="${i}" aria-pressed="${i === pick}">${describe(row.gaps[c.index])}<span>${mm(errors[i])} mm${i === best ? "<br>Closest" : ""}</span></button>`,
      )
      .join("");
    for (const b of document.querySelectorAll("[data-pick]"))
      b.onclick = () => {
        pick = +b.dataset.pick;
        draw();
      };
    $("hint").textContent = !alarm
      ? "Below the noise threshold. The live command would stop here."
      : !recommend
        ? "Even the closest match leaves more error than noise explains. Check the load and measurement assumptions."
        : matches > 1
          ? matches +
            " additions fit within the noise threshold. The closest one is highlighted initially."
          : "Try gap " +
            (best + 1) +
            " first. It gives the smallest error. Select any row to inspect it.";
    $("reveal").textContent = revealed
      ? "Hide answer"
      : "Reveal missing member";
    const verdict = !recommend
      ? "No suggestion."
      : candidates[best].index === row.removed
        ? "Correct match."
        : candidates.some((c) => c.index === row.removed)
          ? "The closest match was wrong. The shortlist included the answer."
          : "The shortlist missed it.";
    $("answer").textContent = revealed
      ? verdict + " Removed " + describe(truth) + "."
      : "";
    $("readings").innerHTML = state.readings
      .map((xyz, i) => {
        const triplet = (v) => v.slice(3 * i, 3 * i + 3);
        const cells = [
          ...xyz,
          rms(triplet(state.before)),
          rms(triplet(candidate.error)),
        ];
        const [node, name] = row.sensors[i];
        return `<tr><td>${name} · ${node}</td>${cells.map((n) => "<td>" + mm(n) + "</td>").join("")}</tr>`;
      })
      .join("");
  }
  for (const k of ["case", "condition", "method"])
    $(k).onchange = () => draw(true);
  $("next").onclick = () => {
    $("case").value = (+$("case").value + 1) % frames.length;
    draw(true);
  };
  $("whole").onchange = $("angle").oninput = () => draw();
  $("reveal").onclick = () => {
    revealed = !revealed;
    draw();
  };
  draw(true);
}
mountSensors(
  document,
  JSON.parse(document.getElementById("study").textContent),
);
