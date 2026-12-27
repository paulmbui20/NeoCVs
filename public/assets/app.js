$(function () {
  $("#print").on("click", () => window.print());
  const $form = $("#cv");
  if (!$form.length) return;
  const spec = $form.data("spec"),
    data = $form.data("cv") || {};
  let uid = 0,
    timer,
    dirty = false;
  const icon = (d) =>
    `<svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="${d}"/></svg>`;
  const status = (text, cls) =>
    $("#status")
      .attr("class", "mb-4 min-h-6 " + cls)
      .text(text);

  function row(fields, many, values) {
    const $row = $('<div class="row space-y-3">');
    fields.forEach((f) => {
      const long = ["Summary", "Achievements", "Skills"].includes(f);
      const $in = $(long ? '<textarea rows="4">' : "<input>")
        .attr({ id: "f" + ++uid, "data-f": f, maxlength: 2000 })
        .addClass("field")
        .val(values[f] || "");
      $row.append(
        $("<div>").append(
          $("<label>")
            .attr("for", "f" + uid)
            .text(f),
          $in,
        ),
      );
    });
    if (many)
      $('<button type="button" class="btn remove">')
        .html(icon("M3 3l10 10M13 3L3 13") + "Remove entry")
        .appendTo($row);
    return $row;
  }

  $.each(spec, (name, [many, fields]) => {
    const $set = $("<fieldset>")
      .attr("data-s", name)
      .append($("<legend>").text(name));
    const $rows = $('<div class="space-y-6">').appendTo($set);
    (data[name] || (many ? [] : [{}])).forEach((v) =>
      $rows.append(row(fields, many, v)),
    );
    if (many)
      $('<button type="button" class="btn mt-3">')
        .html(icon("M8 2v12M2 8h12") + "Add entry")
        .on("click", () => {
          const $r = row(fields, many, {}).appendTo($rows);
          $r.find(".field").first().trigger("focus");
        })
        .appendTo($set);
    $form.append($set);
  });

  function save() {
    clearTimeout(timer);
    const out = {};
    $form.find("fieldset").each(function () {
      out[$(this).data("s")] = $(this)
        .find(".row")
        .map(function () {
          const r = {};
          $(this)
            .find(".field")
            .each(function () {
              r[$(this).data("f")] = this.value;
            });
          return r;
        })
        .get();
    });
    status("Saving", "text-zinc-400");
    return $.post("?p=save", {
      csrf: $form.data("csrf"),
      data: JSON.stringify(out),
    })
      .done((_, __, x) => {
        if (x.status !== 204)
          return status(
            "Not saved. Log in again in a new tab, then reload.",
            "text-red-400",
          );
        dirty = false;
        status("Saved", "text-green-400");
      })
      .fail(() =>
        status(
          "Not saved. Check your connection, then select Save.",
          "text-red-400",
        ),
      );
  }
  const changed = () => {
    dirty = true;
    clearTimeout(timer);
    timer = setTimeout(save, 900);
  };
  $form
    .on("input", changed)
    .on("submit", (e) => e.preventDefault())
    .on("click", ".remove", function () {
      const $set = $(this).closest("fieldset");
      $(this).closest(".row").remove();
      $set.children("button").trigger("focus");
      changed();
    });
  $("#save").on("click", save);
  $("#preview").on("click", (e) => {
    e.preventDefault();
    save().done((_, __, x) => {
      if (x.status === 204) location.href = "?p=print";
    });
  });
  $(window).on("beforeunload", (e) => {
    if (dirty) e.preventDefault();
  });
});
