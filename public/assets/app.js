$(function () {
  $("#print").on("click", () => window.print());
  const $dataNode = $("#cv-data");
  if (!$dataNode.length) return;

  const spec = $dataNode.data("spec");
  let cv = $dataNode.data("cv") || {};
  const csrf = $dataNode.data("csrf");
  const sectionNames = Object.keys(spec);
  const $tabs = $("#section-tabs");
  const $panels = $("#section-panels");
  let activeSection = 0;
  let controlId = 0;

  const sectionInfo = {
    "Personal details": {
      hint: "How employers can contact you.",
      primary: "Full name",
      singular: "personal details",
    },
    Profile: {
      hint: "A concise introduction to your experience and direction.",
      primary: "Summary",
      singular: "profile",
    },
    Experience: {
      hint: "Your roles, newest first. Add dates and mark a current role.",
      primary: "Job title",
      singular: "role",
    },
    Education: {
      hint: "Qualifications, institutions and attendance dates.",
      primary: "Qualification / Degree",
      singular: "qualification",
    },
    Skills: {
      hint: "Separate skills with commas.",
      primary: "Technical skills",
      singular: "skills",
    },
    Languages: {
      hint: "Add each language and your level of proficiency.",
      primary: "Language",
      singular: "language",
    },
    "Certifications & training": {
      hint: "Relevant certificates, courses and training.",
      primary: "Certification name",
      singular: "certification",
    },
    "Professional memberships": {
      hint: "Current registrations and professional body memberships.",
      primary: "Professional body",
      singular: "membership",
    },
    Referees: {
      hint: "Only list referees who have agreed to be contacted.",
      primary: "Name",
      singular: "referee",
    },
  };

  const oneEntrySections = new Set(["Personal details", "Profile", "Skills"]);
  const checkboxFields = new Set([
    "I currently work here",
    "Currently studying",
  ]);

  function status(message, type = "neutral") {
    $("#status")
      .text(message)
      .attr("data-state", type)
      .toggleClass("is-error", type === "error")
      .toggleClass("is-success", type === "success");
  }

  function filled(value) {
    return String(value || "").trim() !== "";
  }

  function hasValues(row) {
    return Object.values(row || {}).some((value) => filled(value));
  }

  function currentRows(section) {
    return Array.isArray(cv[section]) ? cv[section] : [];
  }

  function setCompletion($tab, value, isActive) {
    $tab.find(".tab-percent").text(isActive ? `${value}%` : "Optional");
    $tab.toggleClass("tab-complete", isActive && value === 100);
    $tab.toggleClass("tab-incomplete", isActive && value < 100);
    $tab
      .find(".tab-indicator")
      .css("--section-progress", isActive ? `${value}%` : "0%");
  }

  function entryProgress(section, row) {
    const required = {
      Experience: ["Job title", "Employer", "Start (MM/YYYY)"],
      Education: ["Institution", "Qualification / Degree", "Start year"],
      "Certifications & training": [
        "Certification name",
        "Issuing organisation",
        "Date obtained",
      ],
      "Professional memberships": [
        "Professional body",
        "Membership type",
        "Membership/Registration number",
        "Date acquired",
      ],
      Languages: ["Language"],
      Referees: ["Name", "Phone or email"],
    }[section];
    if (!required) return null;

    const checks = required.slice();
    if (section === "Experience" && row["I currently work here"] !== "Yes")
      checks.push("End (MM/YYYY)");
    if (section === "Education" && row["Currently studying"] !== "Yes")
      checks.push("End year");
    const complete = checks.filter((field) => filled(row[field])).length;
    return { complete, total: checks.length };
  }

  function sectionProgress(section) {
    if (section === "Personal details") {
      const row = currentRows(section)[0] || {};
      const count = ["Full name", "Email"].filter((field) =>
        filled(row[field]),
      ).length;
      return { active: true, value: Math.round((count / 2) * 100) };
    }

    if (section === "Profile" || section === "Skills") {
      const row = currentRows(section)[0] || {};
      const fields = spec[section][1];
      const populated = fields.filter((field) => filled(row[field])).length;
      return {
        active: populated > 0,
        value: Math.round((populated / fields.length) * 100),
      };
    }

    const rows = currentRows(section).filter(hasValues);
    if (!rows.length) return { active: false, value: 0 };

    let complete = 0;
    let total = 0;
    rows.forEach((row) => {
      const progress = entryProgress(section, row);
      if (!progress) return;
      complete += progress.complete;
      total += progress.total;
    });
    return {
      active: true,
      value: total ? Math.round((complete / total) * 100) : 0,
    };
  }

  function updateCompletion() {
    let active = 0;
    let total = 0;
    sectionNames.forEach((section, index) => {
      const progress = sectionProgress(section);
      setCompletion(
        $tabs.find('[role="tab"]').eq(index),
        progress.value,
        progress.active,
      );
      if (progress.active) {
        active++;
        total += progress.value;
      }
    });
    const percent = active ? Math.round(total / active) : 0;
    $("#completion-label").text(`${percent}%`);
    $("#completion-track")
      .attr("aria-valuenow", percent)
      .attr("aria-valuetext", `${percent}% complete`);
    $("#completion-fill").css("width", `${percent}%`);
  }

  function icon(name) {
    const paths = {
      edit: "M3 11.5 11.5 3a2.12 2.12 0 0 1 3 3L6 14.5 2 15zM10 4.5 13 7.5",
      add: "M8 2v12M2 8h12",
      remove: "M3 3l10 10M13 3 3 13",
    };
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 16 16");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", paths[name]);
    svg.append(path);
    return svg;
  }

  function makeButton(label, action, section, index, className) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.dataset.action = action;
    button.dataset.section = section;
    if (index !== undefined) button.dataset.index = String(index);
    button.append(
      icon(action === "remove" ? "remove" : action === "add" ? "add" : "edit"),
    );
    button.append(document.createTextNode(label));
    return button;
  }

  function makeTab(section, index) {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.id = `section-${index}-tab`;
    tab.className = "section-tab";
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", `section-${index}`);
    tab.setAttribute("aria-selected", index === 0 ? "true" : "false");
    tab.setAttribute("tabindex", index === 0 ? "0" : "-1");

    const marker = document.createElement("span");
    marker.className = "tab-indicator";
    marker.setAttribute("aria-hidden", "true");
    const copy = document.createElement("span");
    copy.className = "tab-copy";
    const title = document.createElement("strong");
    title.textContent = section;
    const percent = document.createElement("span");
    percent.className = "tab-percent";
    percent.textContent = "Optional";
    copy.append(title, percent);
    tab.append(marker, copy);
    tab.addEventListener("click", () => showSection(index));
    $tabs.append(tab);
  }

  function makePanel(section, index) {
    const panel = document.createElement("section");
    panel.id = `section-${index}`;
    panel.className = "section-panel";
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", `section-${index}-tab`);
    panel.setAttribute("tabindex", "0");
    panel.hidden = index !== 0;

    const header = document.createElement("header");
    header.className = "section-panel-heading";
    const copy = document.createElement("div");
    const heading = document.createElement("h2");
    heading.textContent = section;
    const hint = document.createElement("p");
    hint.textContent = sectionInfo[section]?.hint || "";
    copy.append(heading, hint);

    const [many] = spec[section];
    const rows = currentRows(section);
    const singleton = oneEntrySections.has(section);
    const action = singleton && rows.some(hasValues) ? "edit" : "add";
    const actionLabel = singleton
      ? action === "edit"
        ? `Edit ${sectionInfo[section].singular}`
        : `Add ${sectionInfo[section].singular}`
      : `Add ${sectionInfo[section].singular}`;
    const add = makeButton(
      actionLabel,
      action,
      section,
      singleton && action === "edit" ? 0 : undefined,
      "btn btn-primary section-action",
    );
    if (many && rows.length >= 15) {
      add.disabled = true;
      add.title = "This section already has the maximum of 15 entries.";
    }
    header.append(copy, add);

    const tableWrap = document.createElement("div");
    tableWrap.className = "table-wrap";
    tableWrap.setAttribute("role", "region");
    tableWrap.setAttribute(
      "aria-label",
      `${section} entries. Scroll horizontally to see all columns on small screens.`,
    );
    tableWrap.tabIndex = 0;
    const table = document.createElement("table");
    table.className = "entry-table";
    const caption = document.createElement("caption");
    caption.className = "sr-only";
    caption.textContent = `${section} entries`;
    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");
    ["Entry", "Details", "Actions"].forEach((label) => {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = label;
      headRow.append(th);
    });
    thead.append(headRow);
    const tbody = document.createElement("tbody");
    tbody.dataset.rowsFor = section;
    table.append(caption, thead, tbody);
    tableWrap.append(table);

    const empty = document.createElement("div");
    empty.className = "empty-state";
    const emptyTitle = document.createElement("strong");
    emptyTitle.textContent = `No ${sectionInfo[section].singular} added yet`;
    const emptyText = document.createElement("p");
    emptyText.textContent = `Use “${actionLabel}” to add this information.`;
    empty.append(emptyTitle, emptyText);

    panel.append(header, tableWrap, empty);
    $panels.append(panel);
  }

  function showSection(index, focusTab = false) {
    activeSection = Math.max(0, Math.min(index, sectionNames.length - 1));
    $panels.children('[role="tabpanel"]').each(function (panelIndex) {
      this.hidden = panelIndex !== activeSection;
    });
    $tabs.find('[role="tab"]').each(function (tabIndex) {
      const selected = tabIndex === activeSection;
      this.setAttribute("aria-selected", String(selected));
      this.tabIndex = selected ? 0 : -1;
      this.classList.toggle("is-active", selected);
    });
    if (focusTab) $tabs.find('[role="tab"]').eq(activeSection).trigger("focus");
  }

  function localDate() {
    const date = new Date();
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-");
  }

  function fieldType(field) {
    if (field === "Email") return "email";
    if (field === "Phone") return "tel";
    if (field === "LinkedIn URL" || field === "GitHub URL") return "url";
    if (field.startsWith("Date ") || field === "Next renewal/expiry date")
      return "date";
    if (field === "Start year" || field === "End year") return "number";
    if (field === "Summary" || field === "Achievements") return "textarea";
    return "text";
  }

  function fieldHelp(field) {
    if (field === "Start (MM/YYYY)" || field === "End (MM/YYYY)")
      return "Enter month and year, for example 06/2024.";
    if (field === "Technical skills" || field === "Soft skills")
      return "Separate each skill with a comma.";
    if (field === "Next renewal/expiry date")
      return "Leave blank if there is no scheduled renewal or expiry.";
    if (field === "Proficiency")
      return "For example: fluent, conversational or basic.";
    return "";
  }

  function makeControl(field, value) {
    const wrapper = document.createElement("div");
    wrapper.className = checkboxFields.has(field)
      ? "modal-field modal-checkbox"
      : "modal-field";
    const id = `modal-field-${++controlId}`;

    if (checkboxFields.has(field)) {
      const label = document.createElement("label");
      label.className = "checkbox-label";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.id = id;
      checkbox.value = "Yes";
      checkbox.dataset.field = field;
      checkbox.checked = value === "Yes";
      label.append(checkbox, document.createTextNode(field));
      wrapper.append(label);
      return wrapper;
    }

    const label = document.createElement("label");
    label.htmlFor = id;
    label.textContent = field;
    const type = fieldType(field);
    const input =
      type === "textarea"
        ? document.createElement("textarea")
        : document.createElement("input");
    if (input instanceof HTMLInputElement) input.type = type;
    input.id = id;
    input.name = field;
    input.dataset.field = field;
    if (type !== "number" && type !== "date") input.maxLength = 2000;
    input.value = value || "";
    if (field === "Start (MM/YYYY)" || field === "End (MM/YYYY)") {
      input.placeholder = "MM/YYYY";
      input.inputMode = "numeric";
      input.pattern = "(0[1-9]|1[0-2])/[0-9]{4}";
      input.title = "Use MM/YYYY, for example 06/2024.";
    }
    if (field === "Start year" || field === "End year") {
      input.min = "1900";
      input.max = String(new Date().getFullYear() + 10);
      input.placeholder = "YYYY";
    }
    if (
      field === "Date obtained" ||
      field === "Date acquired" ||
      field === "Date renewed"
    )
      input.max = localDate();
    if (type === "url") {
      input.placeholder = "https://";
      input.pattern = "https://.+";
    }
    if (field === "Technical skills" || field === "Soft skills")
      input.placeholder = "e.g. PHP, MySQL, API design";
    if (field === "Summary" || field === "Achievements")
      input.rows = field === "Summary" ? 5 : 4;

    wrapper.append(label, input);
    const hint = fieldHelp(field);
    if (hint) {
      const help = document.createElement("small");
      help.id = `${id}-hint`;
      help.className = "field-help";
      help.textContent = hint;
      input.setAttribute("aria-describedby", help.id);
      wrapper.append(help);
    }
    return wrapper;
  }

  function buildModalForm(section, initial) {
    const form = document.createElement("form");
    form.className = "cv-modal-form";
    form.addEventListener("submit", (event) => event.preventDefault());
    spec[section][1].forEach((field) =>
      form.append(makeControl(field, initial[field] || "")),
    );
    return form;
  }

  function readModalValues(form, section) {
    const values = {};
    spec[section][1].forEach((field) => {
      const input = Array.from(form.querySelectorAll("[data-field]")).find(
        (control) => control.dataset.field === field,
      );
      values[field] = checkboxFields.has(field)
        ? input.checked
          ? "Yes"
          : ""
        : input.value.trim();
    });
    return values;
  }

  function requiredFields(section, values) {
    if (!hasValues(values)) return [];
    const requirements = {
      Experience: ["Job title", "Employer", "Start (MM/YYYY)"],
      Education: ["Institution", "Qualification / Degree", "Start year"],
      "Certifications & training": [
        "Certification name",
        "Issuing organisation",
        "Date obtained",
      ],
      "Professional memberships": [
        "Professional body",
        "Membership type",
        "Membership/Registration number",
        "Date acquired",
      ],
      Languages: ["Language"],
      Referees: ["Name", "Phone or email"],
    };
    const fields = (requirements[section] || []).slice();
    if (section === "Experience" && values["I currently work here"] !== "Yes")
      fields.push("End (MM/YYYY)");
    if (section === "Education" && values["Currently studying"] !== "Yes")
      fields.push("End year");
    return fields;
  }

  function validMonth(value) {
    const match = /^(0[1-9]|1[0-2])\/([0-9]{4})$/.exec(value);
    const year = match ? Number(match[2]) : 0;
    return match && year >= 1900 && year <= new Date().getFullYear() + 10
      ? year * 12 + Number(match[1])
      : null;
  }

  function validDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    return (
      date.getFullYear() === year &&
      date.getMonth() === month - 1 &&
      date.getDate() === day
    );
  }

  function validPhone(value) {
    const digits = value.replace(/\D/g, "").length;
    return (
      /^\+?[0-9][0-9\s().-]{5,24}$/.test(value) && digits >= 7 && digits <= 15
    );
  }

  function validateEntry(section, values) {
    const errors = [];
    const add = (field, message) => errors.push({ field, message });
    const required = requiredFields(section, values);
    required.forEach((field) => {
      if (!filled(values[field])) add(field, "is required.");
    });
    Object.entries(values).forEach(([field, value]) => {
      if (value.length > 2000) add(field, "must be 2,000 characters or fewer.");
    });

    if (section === "Personal details") {
      if (
        filled(values.Email) &&
        (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.Email) ||
          values.Email.length > 190)
      )
        add("Email", "must be a valid email address.");
      if (filled(values.Phone) && !validPhone(values.Phone))
        add("Phone", "must contain 7 to 15 digits.");
      ["LinkedIn URL", "GitHub URL"].forEach((field) => {
        if (!filled(values[field])) return;
        try {
          const url = new URL(values[field]);
          if (url.protocol !== "https:" || url.username || url.password)
            add(field, "must be a valid HTTPS URL.");
        } catch {
          add(field, "must be a valid HTTPS URL.");
        }
      });
    }

    if (section === "Experience") {
      const start = validMonth(values["Start (MM/YYYY)"] || "");
      const end = validMonth(values["End (MM/YYYY)"] || "");
      if (filled(values["Start (MM/YYYY)"]) && start === null)
        add(
          "Start (MM/YYYY)",
          "must use MM/YYYY with a year from 1900 onward.",
        );
      if (filled(values["End (MM/YYYY)"]) && end === null)
        add("End (MM/YYYY)", "must use MM/YYYY with a valid year.");
      if (
        values["I currently work here"] === "Yes" &&
        filled(values["End (MM/YYYY)"])
      )
        add("End (MM/YYYY)", "must be blank for a current role.");
      if (start !== null && end !== null && end < start)
        add("End (MM/YYYY)", "cannot be before the start date.");
    }

    if (section === "Education") {
      const validYear = (value) =>
        /^(19\d{2}|20\d{2}|21\d{2})$/.test(value) &&
        Number(value) <= new Date().getFullYear() + 10;
      const start = values["Start year"] || "";
      const end = values["End year"] || "";
      if (filled(start) && !validYear(start))
        add("Start year", "must be a valid year.");
      if (filled(end) && !validYear(end))
        add("End year", "must be a valid year.");
      if (values["Currently studying"] === "Yes" && filled(end))
        add("End year", "must be blank while currently studying.");
      if (validYear(start) && validYear(end) && Number(end) < Number(start))
        add("End year", "cannot be before the start year.");
    }

    if (section === "Certifications & training") {
      const date = values["Date obtained"] || "";
      if (filled(date) && !validDate(date))
        add("Date obtained", "must be a valid date.");
      else if (filled(date) && date > localDate())
        add("Date obtained", "cannot be in the future.");
    }

    if (section === "Professional memberships") {
      const dateFields = [
        "Date acquired",
        "Date renewed",
        "Next renewal/expiry date",
      ];
      dateFields.forEach((field) => {
        const date = values[field] || "";
        if (filled(date) && !validDate(date))
          add(field, "must be a valid date.");
        else if (
          filled(date) &&
          field !== "Next renewal/expiry date" &&
          date > localDate()
        )
          add(field, "cannot be in the future.");
      });
      if (
        filled(values["Date acquired"]) &&
        filled(values["Date renewed"]) &&
        values["Date renewed"] < values["Date acquired"]
      )
        add("Date renewed", "cannot be before the acquired date.");
      const previous = values["Date renewed"] || values["Date acquired"];
      if (
        filled(previous) &&
        filled(values["Next renewal/expiry date"]) &&
        values["Next renewal/expiry date"] < previous
      )
        add(
          "Next renewal/expiry date",
          "cannot be before the previous registration date.",
        );
    }

    if (section === "Referees" && filled(values["Phone or email"])) {
      const contact = values["Phone or email"];
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) && !validPhone(contact))
        add("Phone or email", "must be a valid email address or phone.");
    }

    return errors;
  }

  function showValidationError(form, error) {
    const control = Array.from(form.querySelectorAll("[data-field]")).find(
      (item) => item.dataset.field === error.field,
    );
    if (control) {
      control.setCustomValidity(error.message);
      control.reportValidity();
      control.addEventListener("input", () => control.setCustomValidity(""), {
        once: true,
      });
    }
    Swal.showValidationMessage(`${error.field} ${error.message}`);
  }

  function makeCandidate(section, index, values) {
    const next = JSON.parse(JSON.stringify(cv));
    if (oneEntrySections.has(section)) {
      next[section] = [values];
      return next;
    }
    const rows = Array.isArray(next[section]) ? next[section] : [];
    if (index === null) rows.push(values);
    else rows[index] = values;
    next[section] = rows;
    return next;
  }

  function responseError(xhr) {
    const errors = xhr.responseJSON && xhr.responseJSON.errors;
    if (Array.isArray(errors) && errors.length) return errors[0];
    if (xhr.status === 403)
      return "Your session expired. Reload the page and try again.";
    return "Could not save this change. Check your connection and try again.";
  }

  function persist(next) {
    return $.ajax({
      url: "?p=save",
      method: "POST",
      data: {
        csrf,
        data: JSON.stringify(next),
      },
    });
  }

  function showSuccess(message) {
    return Swal.fire({
      icon: "success",
      title: "Saved",
      text: message,
      confirmButtonText: "Continue",
      buttonsStyling: false,
      customClass: {
        popup: "cv-swal-popup",
        confirmButton: "cv-swal-confirm",
      },
    });
  }

  function openEditor(section, index = null) {
    const existing = index === null ? {} : currentRows(section)[index] || {};
    const editing = index !== null;
    const form = buildModalForm(section, existing);

    Swal.fire({
      title: `${editing ? "Edit" : "Add"} ${sectionInfo[section].singular}`,
      html: form,
      showCancelButton: true,
      confirmButtonText: editing
        ? "Save changes"
        : `Add ${sectionInfo[section].singular}`,
      cancelButtonText: "Cancel",
      focusConfirm: false,
      showLoaderOnConfirm: true,
      allowOutsideClick: () => !Swal.isLoading(),
      allowEscapeKey: () => !Swal.isLoading(),
      buttonsStyling: false,
      customClass: {
        popup: "cv-swal-popup",
        confirmButton: "cv-swal-confirm",
        cancelButton: "cv-swal-cancel",
        actions: "cv-swal-actions",
      },
      didOpen: () => {
        form.querySelector("input:not([type=checkbox]), textarea")?.focus();
      },
      preConfirm: () => {
        form.querySelectorAll("[data-field]").forEach((control) => {
          control.setCustomValidity("");
          control.required = false;
        });
        const values = readModalValues(form, section);
        requiredFields(section, values).forEach((field) => {
          const control = Array.from(
            form.querySelectorAll("[data-field]"),
          ).find((item) => item.dataset.field === field);
          if (control) control.required = true;
        });
        const errors = validateEntry(section, values);
        if (errors.length) {
          showValidationError(form, errors[0]);
          return false;
        }
        if (!form.checkValidity()) {
          form.reportValidity();
          Swal.showValidationMessage("Check the highlighted fields.");
          return false;
        }
        if (!oneEntrySections.has(section) && !hasValues(values)) {
          Swal.showValidationMessage("Enter at least one value or cancel.");
          return false;
        }
        const next = makeCandidate(section, index, values);
        status("Saving changes...");
        return persist(next).then(
          () => {
            cv = next;
            render();
            status("Changes saved.", "success");
            return true;
          },
          (xhr) => {
            const message = responseError(xhr);
            status(message, "error");
            Swal.showValidationMessage(message);
            return false;
          },
        );
      },
    }).then((result) => {
      if (result.isConfirmed)
        showSuccess(`${section} ${editing ? "updated" : "added"}.`);
    });
  }

  function removeEntry(section, index) {
    Swal.fire({
      title: `Remove ${sectionInfo[section].singular}?`,
      text: "This entry will be removed from your CV.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Remove entry",
      cancelButtonText: "Keep it",
      showLoaderOnConfirm: true,
      allowOutsideClick: () => !Swal.isLoading(),
      allowEscapeKey: () => !Swal.isLoading(),
      buttonsStyling: false,
      customClass: {
        popup: "cv-swal-popup",
        confirmButton: "cv-swal-danger",
        cancelButton: "cv-swal-cancel",
        actions: "cv-swal-actions",
      },
      preConfirm: () => {
        const next = JSON.parse(JSON.stringify(cv));
        next[section].splice(index, 1);
        status("Saving changes...");
        return persist(next).then(
          () => {
            cv = next;
            render();
            status("Entry removed.", "success");
            return true;
          },
          (xhr) => {
            const message = responseError(xhr);
            status(message, "error");
            Swal.showValidationMessage(message);
            return false;
          },
        );
      },
    }).then((result) => {
      if (result.isConfirmed) showSuccess("The entry was removed.");
    });
  }

  function renderSection(section) {
    const [many] = spec[section];
    const singleton = oneEntrySections.has(section);
    const rows = currentRows(section).filter(hasValues);
    const index = sectionNames.indexOf(section);
    const $panel = $panels.find(`#section-${index}`);
    const $tbody = $panel.find("tbody");
    const table = $tbody.closest("table")[0];
    const tableWrap = $tbody.closest(".table-wrap")[0];
    const empty = $panel.find(".empty-state")[0];
    const add = $panel.find(".section-action")[0];

    $tbody.empty();
    rows.forEach((row, rowIndex) =>
      $tbody.append(renderEntryRow(section, row, rowIndex, many)),
    );
    table.hidden = rows.length === 0;
    tableWrap.hidden = rows.length === 0;
    empty.hidden = rows.length > 0;
    if (singleton) {
      add.dataset.action = rows.length ? "edit" : "add";
      if (rows.length) add.dataset.index = "0";
      else delete add.dataset.index;
      add.replaceChildren(
        icon(rows.length ? "edit" : "add"),
        document.createTextNode(
          rows.length
            ? `Edit ${sectionInfo[section].singular}`
            : `Add ${sectionInfo[section].singular}`,
        ),
      );
    }
    if (many) {
      add.disabled = currentRows(section).length >= 15;
      add.title = add.disabled
        ? "This section already has the maximum of 15 entries."
        : "";
    }
  }

  function renderEntryRow(section, row, index, many) {
    const tr = document.createElement("tr");
    const title = document.createElement("th");
    title.scope = "row";
    title.className = "entry-title";
    title.textContent = primaryValue(section, row);

    const details = document.createElement("td");
    const list = document.createElement("dl");
    list.className = "entry-details";
    spec[section][1].forEach((field) => {
      if (field === sectionInfo[section].primary) return;
      let value = displayValue(field, row[field]);
      if (
        section === "Experience" &&
        field === "End (MM/YYYY)" &&
        row["I currently work here"] === "Yes"
      )
        value = "Present";
      if (!filled(value)) return;
      const dt = document.createElement("dt");
      dt.textContent = field;
      const dd = document.createElement("dd");
      dd.textContent = value;
      list.append(dt, dd);
    });
    details.append(list);

    const actions = document.createElement("td");
    actions.className = "row-actions";
    actions.append(
      makeButton("Edit", "edit", section, index, "btn btn-small btn-edit"),
    );
    if (many)
      actions.append(
        makeButton(
          "Remove",
          "remove",
          section,
          index,
          "btn btn-small btn-remove",
        ),
      );
    tr.append(title, details, actions);
    return tr;
  }

  function primaryValue(section, row) {
    const primary = sectionInfo[section].primary;
    if (section === "Skills" && !filled(row[primary]))
      return row["Soft skills"] || "Skills";
    return row[primary] || `Untitled ${sectionInfo[section].singular}`;
  }

  function displayValue(field, value) {
    if (checkboxFields.has(field)) {
      if (value !== "Yes") return "";
      return field === "I currently work here"
        ? "Currently working here"
        : "Currently studying";
    }
    return String(value || "");
  }

  function addDefinition(list, label, value) {
    if (!filled(value)) return;
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.textContent = value;
    list.append(dt, dd);
  }

  function renderPreview() {
    const article = document.createElement("article");
    article.className = "live-cv-sheet";
    const personal = currentRows("Personal details")[0] || {};
    const heading = document.createElement("h2");
    heading.textContent = personal["Full name"] || "Your name";
    article.append(heading);
    if (filled(personal["Job title"])) {
      const title = document.createElement("p");
      title.className = "preview-job-title";
      title.textContent = personal["Job title"];
      article.append(title);
    }
    const contact = document.createElement("ul");
    contact.className = "preview-contact";
    ["Email", "Phone", "Location"].forEach((field) => {
      if (!filled(personal[field])) return;
      const item = document.createElement("li");
      item.textContent = personal[field];
      contact.append(item);
    });
    ["LinkedIn URL", "GitHub URL"].forEach((field) => {
      if (!filled(personal[field])) return;
      const item = document.createElement("li");
      let safeUrl = false;
      try {
        const parsed = new URL(personal[field]);
        safeUrl =
          parsed.protocol === "https:" && !parsed.username && !parsed.password;
      } catch {
        safeUrl = false;
      }
      if (safeUrl) {
        const link = document.createElement("a");
        link.href = personal[field];
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = field === "LinkedIn URL" ? "LinkedIn" : "GitHub";
        item.append(link);
      } else {
        item.textContent = `${field}: ${personal[field]}`;
      }
      contact.append(item);
    });
    if (contact.children.length) article.append(contact);

    sectionNames.forEach((section) => {
      if (section === "Personal details") return;
      const entries = currentRows(section).filter(hasValues);
      if (!entries.length) return;
      const sectionHeading = document.createElement("h3");
      sectionHeading.textContent = section;
      article.append(sectionHeading);
      entries.forEach((row) => {
        const item = document.createElement("section");
        item.className = "preview-entry";
        const itemHeading = document.createElement("h4");
        itemHeading.textContent = primaryValue(section, row);
        item.append(itemHeading);
        const details = document.createElement("dl");
        details.className = "preview-details";
        spec[section][1].forEach((field) => {
          if (field === sectionInfo[section].primary) return;
          let value = displayValue(field, row[field]);
          if (
            section === "Experience" &&
            field === "End (MM/YYYY)" &&
            row["I currently work here"] === "Yes"
          )
            value = "Present";
          addDefinition(details, field, value);
        });
        if (details.children.length) item.append(details);
        article.append(item);
      });
    });

    const $preview = $("#live-preview");
    $preview.empty().append(article);
    $("#preview-state").text("Saved preview");
  }

  function render() {
    sectionNames.forEach(renderSection);
    updateCompletion();
    renderPreview();
  }

  function setTabOrientation() {
    $tabs.attr(
      "aria-orientation",
      window.matchMedia("(min-width: 1024px)").matches
        ? "vertical"
        : "horizontal",
    );
  }

  setTabOrientation();
  window
    .matchMedia("(min-width: 1024px)")
    .addEventListener("change", setTabOrientation);

  $tabs.on("keydown", '[role="tab"]', function (event) {
    const orientation = $tabs.attr("aria-orientation");
    const forward =
      event.key === "ArrowRight" ||
      (orientation === "vertical" && event.key === "ArrowDown");
    const backward =
      event.key === "ArrowLeft" ||
      (orientation === "vertical" && event.key === "ArrowUp");
    let index = activeSection;
    if (forward) index = (activeSection + 1) % sectionNames.length;
    else if (backward)
      index = (activeSection - 1 + sectionNames.length) % sectionNames.length;
    else if (event.key === "Home") index = 0;
    else if (event.key === "End") index = sectionNames.length - 1;
    else return;
    event.preventDefault();
    showSection(index, true);
  });

  $panels.on("click", "[data-action]", function () {
    const section = this.dataset.section;
    const action = this.dataset.action;
    const index =
      this.dataset.index === undefined ? null : Number(this.dataset.index);
    if (action === "add") {
      if (currentRows(section).length >= 15) {
        status("Each section can contain at most 15 entries.", "error");
        return;
      }
      openEditor(section);
    } else if (action === "edit") {
      openEditor(section, index);
    } else if (action === "remove") {
      removeEntry(section, index);
    }
  });

  sectionNames.forEach((section, index) => {
    makeTab(section, index);
    makePanel(section, index);
  });
  showSection(0);
  render();
});
