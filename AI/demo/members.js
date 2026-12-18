function mountMembers(document, { frames, selected }) {
  const drawReviewFrame =
    typeof module !== "undefined" ? require("./member_draw.js") : drawReview;
  const $ = (id) => document.getElementById(id);
  const label = (g) => (g.kind === "column" ? "Column" : "Beam " + g.axis);
  const location = (g) =>
    label(g) + " · story " + g.story + " · " + g.ends.join(" → ");
  const percent = (x) => (100 * x).toFixed(3) + "%";
  frames.forEach((row, i) =>
    $("case").add(
      new document.defaultView.Option("#" + row.id + " · " + row.group, i),
    ),
  );
  $("case").value = 0;
  $("task").value = 0;
  let pick = 0,
    revealed = false;
  function draw() {
    const row = frames[+$("case").value],
      task = +$("task").value;
    const order = row.ranks[$("method").value][task];
    const current = order[pick],
      g = row.gaps[current];
    const right = task ? row.maximum : row.removed;
    const truth = row.gaps[right];
    const whole = $("whole").checked || (revealed && truth.story !== g.story);
    $("caption").textContent =
      location(g) + (whole ? " · whole frame" : " · selected story");
    $("view").innerHTML = drawReviewFrame(
      row,
      current,
      +$("angle").value,
      whole,
      revealed ? right : null,
    );
    $("legend").textContent =
      "Dashed orange · selected gap    /    Blue · braces" +
      (revealed ? "    /    Green · answer" : "");
    $("count").textContent = row.gaps.length + " gaps · top three";
    $("heading").textContent = task
      ? "Compare movement"
      : "Find the missing member";
    $("hint").textContent = task
      ? "Which addition would lower load-weighted movement most? Each guess adds one member to the original frame."
      : "The other gaps are intentional. Select a guess to inspect its endpoints and rotate the drawing.";
    $("choices").innerHTML = order
      .map((id, i) => {
        const slot = row.gaps[id];
        return (
          '<button data-pick="' +
          i +
          '" aria-pressed="' +
          (i === pick) +
          '">' +
          (i + 1) +
          ". " +
          label(slot) +
          " · story " +
          slot.story +
          "<span>" +
          slot.ends.join(" → ") +
          "</span></button>"
        );
      })
      .join("");
    document.querySelectorAll("[data-pick]").forEach(
      (b) =>
        (b.onclick = () => {
          pick = +b.dataset.pick;
          draw();
        }),
    );
    $("reveal").textContent = revealed ? "Hide answer" : "Reveal answer";
    const rank = order.indexOf(right);
    $("answer").textContent = revealed
      ? (task ? "Largest effect" : "Removed member") +
        " — " +
        location(truth) +
        ". " +
        (rank < 0 ? "Outside the top three." : "Ranked #" + (rank + 1) + ".") +
        " Adding the selected member reduces load-weighted movement by " +
        percent(g.effect) +
        ". The largest reduction is " +
        percent(row.gaps[row.maximum].effect) +
        "."
      : "";
  }
  function reset() {
    pick = 0;
    revealed = false;
    draw();
  }
  $("case").onchange = $("method").onchange = reset;
  $("task").onchange = () => {
    $("method").value = selected[+$("task").value];
    reset();
  };
  $("next").onclick = () => {
    $("case").value = (+$("case").value + 1) % frames.length;
    reset();
  };
  $("whole").onchange = $("angle").oninput = draw;
  $("reveal").onclick = () => {
    revealed = !revealed;
    draw();
  };
  $("task").onchange();
}
if (typeof module !== "undefined") module.exports = mountMembers;
else
  mountMembers(
    document,
    JSON.parse(document.getElementById("study").textContent),
  );
