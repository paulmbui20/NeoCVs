$(function () {
  $("#print").on("click", () => window.print());
  const $form = $("#cv");
  if (!$form.length) return;

  const spec = $form.data("spec");
  const data = $form.data("cv") || {};
  const $tabs = $("#section-tabs");
  let uid = 0;
  let timer;
  let dirty = false;
  let revision = 0;
  let pending = null;
  let activeSection = 0;
  const sectionNames = Object.keys(spec);
  const checkboxFields = ["I currently work here", "Currently studying"];
  const icon = (d) =>
    `<svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="${d}"/></svg>`;
  const status = (text, cls = "text-zinc-400") =>
    $("#status")
      .attr("class", "mb-3 min-h-6 text-sm " + cls)
      .text(text);
  const rowsFor = (name) => $form.find(`[data-s="${name}"] .row`);
  const inputFor = ($row, name) =>
    $row.find(".field, .check-field").filter(function () {
      return $(this).data("f") === name;
    });

  function fieldType(field) {
    if (field === "Email") return "email";
    if (field === "Phone") return "tel";
    if (field === "LinkedIn URL" || field === "GitHub URL") return "url";
    if (field.startsWith("Date ") || field === "Next renewal/expiry date")
      return "date";
    if (field === "Start (MM/YYYY)" || field === "End (MM/YYYY)") return "text";
    if (field === "Start year" || field === "End year") return "number";
    if (field === "Summary" || field === "Achievements") return "textarea";
    return "text";
  }

  function row(fields, many, values) {
    const $row = $('<div class="row entry-card space-y-4">');
    fields.forEach((field) => {
      const id = "f" + ++uid;
      const type = fieldType(field);
      if (checkboxFields.includes(field)) {
        const $checkbox = $("<input>")
          .attr({ id, type: "checkbox", "data-f": field, value: "Yes" })
          .addClass("check-field")
          .prop("checked", values[field] === "Yes");
        $row.append(
          $("<label>")
            .addClass("check-label")
            .attr("for", id)
            .append($checkbox, document.createTextNode(field)),
        );
        return;
      }

      const $input =
        type === "textarea"
          ? $("<textarea>").attr("rows", field === "Summary" ? 5 : 4)
          : $("<input>").attr("type", type);
      $input
        .attr({ id, "data-f": field, maxlength: 2000 })
        .addClass("field")
        .val(values[field] || "");
      if (field === "Start (MM/YYYY)" || field === "End (MM/YYYY)") {
        $input
          .attr({
            pattern: "(0[1-9]|1[0-2])/[0-9]{4}",
            placeholder: "MM/YYYY",
            inputmode: "numeric",
          })
          .attr("title", "Use MM/YYYY, for example 06/2024.");
      }
      if (
        field === "Date obtained" ||
        field === "Date acquired" ||
        field === "Date renewed"
      )
        $input.attr("max", new Date().toISOString().slice(0, 10));
      if (field === "Start year" || field === "End year") {
        $input
          .attr({ min: 1900, max: new Date().getFullYear() + 10 })
          .attr("placeholder", "YYYY");
      }
      if (type === "url") {
        $input.attr("placeholder", "https://").attr("pattern", "https://.+");
      }
      if (field === "Technical skills" || field === "Soft skills")
        $input.attr("placeholder", "Separate skills with commas");

      $row.append(
        $("<div>")
          .addClass("field-wrap")
          .append($("<label>").attr("for", id).text(field), $input),
      );
    });
    if (many)
      $('<button type="button" class="btn btn-remove remove">')
        .html(icon("M3 3l10 10M13 3L3 13") + "Remove entry")
        .appendTo($row);
    return $row;
  }

  function setCompletion($tab, value, active) {
    $tab.find(".tab-percent").text(active ? value + "%" : "Optional");
    $tab.toggleClass("tab-complete", active && value === 100);
    $tab.toggleClass("tab-incomplete", active && value < 100);
    $tab
      .find(".tab-indicator")
      .css("--section-progress", active ? value + "%" : "0%");
  }

  function createSection(name, index, many, fields) {
    const id = "section-" + index;
    const $tab = $('<button type="button" role="tab" class="section-tab">')
      .attr({
        id: id + "-tab",
        "aria-controls": id,
        "aria-selected": index === 0 ? "true" : "false",
        tabindex: index === 0 ? "0" : "-1",
      })
      .append(
        $('<span class="tab-indicator" aria-hidden="true">'),
        $('<span class="tab-copy">').append(
          $("<strong>").text(name),
          $('<span class="tab-percent">').text("Optional"),
        ),
        $('<span class="tab-arrow" aria-hidden="true">').text("›"),
      )
      .on("click", () => showSection(index));
    $tabs.append($tab);

    const $set = $("<fieldset>")
      .attr({
        id,
        "data-s": name,
        role: "tabpanel",
        "aria-labelledby": id + "-tab",
        tabindex: "0",
      })
      .append(
        $("<legend>").addClass("section-legend").text(name),
        $("<p>").addClass("section-hint").text(sectionHint(name)),
      );
    const $rows = $('<div class="space-y-4">').appendTo($set);
    const existing = data[name] || (many ? [] : [{}]);
    existing.forEach((values) => $rows.append(row(fields, many, values)));
    if (many) {
      const $add = $('<button type="button" class="btn btn-add mt-4">')
        .html(icon("M8 2v12M2 8h12") + "Add entry")
        .on("click", () => {
          if (rowsFor(name).length >= 15) {
            status(
              "Each section can have at most 15 entries.",
              "text-amber-300",
            );
            return;
          }
          const $newRow = row(fields, many, {}).appendTo($rows);
          $newRow.find(".field, .check-field").first().trigger("focus");
          changed();
        });
      $set.append($add);
    }
    $form.append($set);
  }

  function sectionHint(name) {
    const hints = {
      "Personal details":
        "Add the contact details employers need to reach you.",
      Profile: "Summarise your experience, strengths and career goals.",
      Experience: "List your most relevant roles, starting with the latest.",
      Education: "Add your qualifications and the years you attended.",
      Skills: "Use commas to separate your technical and soft skills.",
      "Certifications & training":
        "Include professional certificates, courses and other training.",
      "Professional memberships":
        "Add your current registration or membership details.",
      Referees: "Add referees only when you have their permission.",
    };
    return hints[name] || "";
  }

  function showSection(index) {
    activeSection = Math.max(0, Math.min(index, sectionNames.length - 1));
    $form.find("fieldset").each(function (i) {
      $(this).prop("hidden", i !== activeSection);
    });
    $tabs.find('[role="tab"]').each(function (i) {
      const active = i === activeSection;
      $(this)
        .attr({
          "aria-selected": String(active),
          tabindex: active ? "0" : "-1",
        })
        .toggleClass("is-active", active);
    });
    $("#previous").prop("disabled", activeSection === 0);
    $("#next").toggleClass("hidden", activeSection === sectionNames.length - 1);
    $("#preview").toggleClass(
      "hidden",
      activeSection !== sectionNames.length - 1,
    );
  }

  sectionNames.forEach((name, index) => {
    const [many, fields] = spec[name];
    createSection(name, index, many, fields);
  });

  function isFilled($input) {
    return $input.is(":checkbox")
      ? $input.prop("checked")
      : String($input.val() || "").trim() !== "";
  }

  function rowHasValue($row) {
    return $row
      .find(".field, .check-field")
      .toArray()
      .some((input) => isFilled($(input)));
  }

  function requireFields($row, names) {
    names.forEach((name) => inputFor($row, name).prop("required", true));
  }

  function validateTimeline() {
    let valid = true;
    $form.find(".field, .check-field").each(function () {
      this.setCustomValidity("");
      this.required = false;
    });

    rowsFor("Experience").each(function () {
      const $row = $(this);
      if (!rowHasValue($row)) return;
      requireFields($row, ["Job title", "Employer", "Start (MM/YYYY)"]);
      const $current = inputFor($row, "I currently work here");
      const current = $current.prop("checked");
      const $end = inputFor($row, "End (MM/YYYY)");
      if (current) {
        if ($end.val()) {
          $end[0].setCustomValidity(
            "Leave the end date blank for a current role.",
          );
          valid = false;
        }
      } else {
        $end.prop("required", true);
      }
      const start = String(inputFor($row, "Start (MM/YYYY)").val() || "");
      const end = String($end.val() || "");
      const month = (value) => {
        const match = /^(0[1-9]|1[0-2])\/([0-9]{4})$/.exec(value);
        const year = match ? Number(match[2]) : 0;
        return match && year >= 1900 && year <= new Date().getFullYear() + 10
          ? year * 12 + Number(match[1])
          : null;
      };
      if (
        month(start) !== null &&
        month(end) !== null &&
        month(end) < month(start)
      ) {
        $end[0].setCustomValidity(
          "The end date cannot be before the start date.",
        );
        valid = false;
      }
    });

    rowsFor("Education").each(function () {
      const $row = $(this);
      if (!rowHasValue($row)) return;
      requireFields($row, [
        "Institution",
        "Qualification / Degree",
        "Start year",
      ]);
      const $current = inputFor($row, "Currently studying");
      const current = $current.prop("checked");
      const $start = inputFor($row, "Start year");
      const $end = inputFor($row, "End year");
      if (current) {
        if ($end.val()) {
          $end[0].setCustomValidity(
            "Leave the end year blank while currently studying.",
          );
          valid = false;
        }
      } else {
        $end.prop("required", true);
      }
      if (
        Number($start.val()) &&
        Number($end.val()) &&
        Number($end.val()) < Number($start.val())
      ) {
        $end[0].setCustomValidity(
          "The end year cannot be before the start year.",
        );
        valid = false;
      }
    });

    rowsFor("Certifications & training").each(function () {
      const $row = $(this);
      if (rowHasValue($row))
        requireFields($row, [
          "Certification name",
          "Issuing organisation",
          "Date obtained",
        ]);
    });

    rowsFor("Professional memberships").each(function () {
      const $row = $(this);
      if (!rowHasValue($row)) return;
      requireFields($row, [
        "Professional body",
        "Membership type",
        "Membership/Registration number",
        "Date acquired",
      ]);
      const acquired = inputFor($row, "Date acquired").val();
      const renewed = inputFor($row, "Date renewed").val();
      const expiry = inputFor($row, "Next renewal/expiry date").val();
      if (acquired && renewed && renewed < acquired) {
        inputFor($row, "Date renewed")[0].setCustomValidity(
          "Renewal cannot be before the acquired date.",
        );
        valid = false;
      }
      const previous = renewed || acquired;
      if (previous && expiry && expiry < previous) {
        inputFor($row, "Next renewal/expiry date")[0].setCustomValidity(
          "Expiry cannot be before the previous registration date.",
        );
        valid = false;
      }
    });

    rowsFor("Referees").each(function () {
      const $row = $(this);
      if (rowHasValue($row)) requireFields($row, ["Name", "Phone or email"]);
    });

    const $phone = inputFor(rowsFor("Personal details").first(), "Phone");
    const phone = String($phone.val() || "").trim();
    const digits = phone.replace(/\D/g, "").length;
    if (
      phone &&
      (!/^\+?[0-9][0-9\s().-]{5,24}$/.test(phone) || digits < 7 || digits > 15)
    ) {
      $phone[0].setCustomValidity(
        "Enter a valid phone number with 7 to 15 digits.",
      );
      valid = false;
    }
    rowsFor("Referees").each(function () {
      const $contact = inputFor($(this), "Phone or email");
      const value = String($contact.val() || "").trim();
      if (!value) return;
      const count = value.replace(/\D/g, "").length;
      const phoneValid =
        /^\+?[0-9][0-9\s().-]{5,24}$/.test(value) && count >= 7 && count <= 15;
      if (!phoneValid && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
        $contact[0].setCustomValidity(
          "Enter a valid email address or phone number.",
        );
        valid = false;
      }
    });
    return valid && $form[0].checkValidity();
  }

  function sectionProgress(name) {
    if (name === "Personal details") {
      const $me = rowsFor(name).first();
      const values = ["Full name", "Email"].map((field) =>
        isFilled(inputFor($me, field)),
      );
      return {
        active: true,
        value: Math.round((values.filter(Boolean).length / 2) * 100),
      };
    }
    if (name === "Profile" || name === "Skills") {
      const $inputs = rowsFor(name).first().find(".field");
      const filled = $inputs.filter(function () {
        return isFilled($(this));
      }).length;
      return {
        active: filled > 0,
        value: Math.round((filled / Math.max(1, $inputs.length)) * 100),
      };
    }

    const requirements = {
      Experience: {
        required: ["Job title", "Employer", "Start (MM/YYYY)"],
        conditional: ["End (MM/YYYY)", "I currently work here"],
      },
      Education: {
        required: ["Institution", "Qualification / Degree", "Start year"],
        conditional: ["End year", "Currently studying"],
      },
      "Certifications & training": {
        required: [
          "Certification name",
          "Issuing organisation",
          "Date obtained",
        ],
      },
      "Professional memberships": {
        required: [
          "Professional body",
          "Membership type",
          "Membership/Registration number",
          "Date acquired",
        ],
      },
      Referees: { required: ["Name", "Phone or email"] },
    }[name];
    const $rows = rowsFor(name).filter(function () {
      return rowHasValue($(this));
    });
    if (!$rows.length) return { active: false, value: 0 };
    let total = 0;
    let complete = 0;
    $rows.each(function () {
      const $row = $(this);
      const checks = requirements.required.slice();
      if (
        requirements.conditional &&
        !isFilled(inputFor($row, requirements.conditional[1]))
      )
        checks.push(requirements.conditional[0]);
      checks.forEach((field) => {
        total++;
        if (isFilled(inputFor($row, field))) complete++;
      });
    });
    return { active: true, value: Math.round((complete / total) * 100) };
  }

  function updateCompletion() {
    let total = 0;
    let complete = 0;
    sectionNames.forEach((name, index) => {
      const progress = sectionProgress(name);
      setCompletion(
        $tabs.find('[role="tab"]').eq(index),
        progress.value,
        progress.active,
      );
      if (progress.active) {
        total++;
        complete += progress.value;
      }
    });
    const value = total ? Math.round(complete / total) : 0;
    $("#completion-label").text(value + "%");
    $("#completion-track").attr("aria-valuenow", value);
    $("#completion-fill").css("width", value + "%");
  }

  function collect() {
    const out = {};
    $form.find("fieldset").each(function () {
      const $section = $(this);
      out[$section.data("s")] = $section
        .find(".row")
        .map(function () {
          const entry = {};
          $(this)
            .find(".field, .check-field")
            .each(function () {
              entry[$(this).data("f")] = $(this).is(":checkbox")
                ? $(this).prop("checked")
                  ? "Yes"
                  : ""
                : this.value;
            });
          return entry;
        })
        .get();
    });
    return out;
  }

  function serverError(xhr) {
    const errors = xhr.responseJSON && xhr.responseJSON.errors;
    return Array.isArray(errors) && errors.length
      ? errors[0]
      : "Not saved. Check your connection, then select Save.";
  }

  function save() {
    clearTimeout(timer);
    if (!validateTimeline()) {
      status(
        "Please correct the highlighted fields before saving.",
        "text-amber-300",
      );
      $form[0].reportValidity();
      return $.Deferred().reject().promise();
    }
    if (pending) return pending.then(() => save());

    const savedRevision = revision;
    status("Saving");
    const request = $.post("?p=save", {
      csrf: $form.data("csrf"),
      data: JSON.stringify(collect()),
    })
      .done((_, __, xhr) => {
        if (xhr.status !== 204) {
          status(
            "The server did not confirm the save. Please try again.",
            "text-red-400",
          );
          return;
        }
        dirty = revision !== savedRevision;
        status(
          dirty ? "Saving newer changes..." : "All changes saved.",
          dirty ? "text-amber-300" : "text-emerald-300",
        );
      })
      .fail((xhr) => status(serverError(xhr), "text-red-300"));
    pending = request;
    request.always(() => {
      if (pending === request) pending = null;
    });
    return request;
  }

  function changed() {
    revision++;
    dirty = true;
    status("Unsaved changes", "text-amber-300");
    updateCompletion();
    clearTimeout(timer);
    timer = setTimeout(save, 900);
  }

  $form.on("input change", ".field, .check-field", changed);
  $form.on("click", ".remove", function () {
    $(this).closest(".row").remove();
    changed();
  });
  $("#save").on("click", save);
  $("#previous").on("click", () => showSection(activeSection - 1));
  $("#next").on("click", () => showSection(activeSection + 1));
  $tabs.on("keydown", "[role=tab]", function (event) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const offset = event.key === "ArrowRight" ? 1 : -1;
    const index =
      (activeSection + offset + sectionNames.length) % sectionNames.length;
    showSection(index);
    $tabs.find('[role="tab"]').eq(index).trigger("focus");
  });
  $("#preview").on("click", (event) => {
    event.preventDefault();
    save().done((_, __, xhr) => {
      if (xhr.status === 204) location.href = "?p=print";
    });
  });
  $(window).on("beforeunload", (event) => {
    if (dirty) event.preventDefault();
  });

  showSection(0);
  updateCompletion();
});
