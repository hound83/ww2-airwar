(() => {
  "use strict";
  const full = ["1944-01-01", "1944-07-31"];
  const ranges = {full, "big-week": ["1944-02-19", "1944-02-26"], "d-day": ["1944-06-05", "1944-06-10"],
    may: ["1944-05-01", "1944-05-31"], june: ["1944-06-01", "1944-06-30"], july: ["1944-07-01", "1944-07-31"]};
  const form = document.getElementById("filters");
  const field = name => form.elements.namedItem(name);
  const days = document.getElementById("days");
  const status = document.getElementById("filter-status");
  const csv = document.getElementById("csv-download");
  const more = document.getElementById("more");
  const coverageForce = document.getElementById("coverage-force");
  const presets = Array.from(document.querySelectorAll("[data-range]"));
  const dateLabel = new Intl.DateTimeFormat("en-GB", {day: "numeric", month: "short", timeZone: "UTC"});
  const monthLabel = new Intl.DateTimeFormat("en-GB", {month: "long", timeZone: "UTC"});
  const number = new Intl.NumberFormat("en-GB");
  const escape = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const fmt = value => value == null ? "—" : number.format(value);
  const searchText = value => value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const dateText = day => dateLabel.format(new Date(day + "T00:00:00Z"));
  let data, byId, linksById, bilateral, filtered = [], limit = 12;

  const playback = document.getElementById("archive-playback");
  const playbackPart = name => document.getElementById("archive-playback-" + name);
  const playbackRecord = playbackPart("record"), playbackPrev = playbackPart("prev"), playbackNext = playbackPart("next");
  const playbackPlay = playbackPart("play"), playbackMap = playbackPart("map"), playbackFrame = playbackPart("frame");
  const playbackCount = playbackPart("count"), playbackStatus = playbackPart("status");
  let activeRecordId = "", playbackIndex = 0, playbackTimer = null, playbackOptionsDirty = true;

  function sourceUrl(id, page) {
    return data.sources[id].url + (page ? "#page=" + page : "");
  }

  function sourceLink(id, locator, page) {
    const source = data.sources[id];
    return '<a href="' + escape(sourceUrl(id, page)) + '">' + escape(source.title) + '</a>' +
      (locator ? " · " + escape(locator) : "");
  }

  function displayTitle(record) {
    return record.localities?.length ? record.name + " · " + record.localities.slice(0, 3).join(", ") : record.name;
  }

  function evidenceFor(record) {
    return (linksById.get(record.id) || []).map(link => {
      const peerId = link.records.find(id => id !== record.id);
      const peer = byId.get(peerId);
      return '<p class="link-note"><strong>' + escape(link.label) + '</strong> · ' +
        escape(displayTitle(peer)) + '. ' + escape(link.note) + ' ' + sourceLink(link.source, link.locator, link.sourcePage) + '</p>';
    }).join("");
  }

  function recordDetails(record) {
    const metrics = Object.entries(record.metrics).map(([key, value]) =>
      '<div><dt>' + escape(data.metrics[key]) + '</dt><dd>' + escape(record.qualifiers?.[key] || "") + fmt(value) +
      (record.derivedMetrics?.includes(key) ? ' <small>(derived)</small>' : '') + '</dd></div>').join("");
    const details = [record.units, record.aircraft].filter(Boolean).join(" · ");
    const refs = (record.references || []).map(ref => '<p>' + sourceLink(ref.source, ref.locator, ref.sourcePage) + '</p>').join("");
    return (details ? '<p>' + escape(details) + '</p>' : '') +
      (record.localities?.length > 3 ? '<p>Reported locations · ' + escape(record.localities.join(", ")) + '</p>' : '') +
      (metrics ? '<dl class="metrics">' + metrics + '</dl>' : '<p class="muted">Aircraft counts unavailable in this entry.</p>') +
      (record.note ? '<p>' + escape(record.note) + '</p>' : '') + evidenceFor(record) +
      '<p>' + sourceLink(record.source, record.locator, record.sourcePage) + ' · ' + escape(data.sources[record.source].type) + '</p>' + refs;
  }

  function card(record) {
    return '<details class="record"><summary><span class="title">' + escape(displayTitle(record)) +
      '</span><span class="command">' + escape(data.forces[record.force].label) + ' · ' + escape(data.kinds[record.kind]) +
      (record.endDate ? ' · through ' + dateText(record.endDate) : '') + '</span></summary><div class="details">' +
      recordDetails(record) + '</div></details>';
  }

  function side(records, side) {
    const group = records.filter(r => data.forces[r.force].side === side);
    if (!group.length) return "";
    return '<div class="day-side"><h4>' + (side === "allied" ? "Allied" : "German") + '</h4>' + group.map(card).join("") + '</div>';
  }

  function currentRange() {
    return [field("from").value || full[0], field("to").value || full[1]];
  }

  function updateURL(hash = location.hash) {
    const params = new URLSearchParams(location.search);
    for (const key of ["from", "to", "preset", "force", "q", "evidence", "playback"]) params.delete(key);
    for (const [key, value] of Object.entries(window.AtlasReading?.params || {})) params.set(key, value);
    if (playback.open && filtered.length && activeRecordId) params.set("playback", activeRecordId);
    const [from, to] = currentRange();
    if (from !== full[0]) params.set("from", from);
    if (to !== full[1]) params.set("to", to);
    for (const name of ["force", "evidence", "q"]) {
      if (field(name).value.trim()) params.set(name, field(name).value.trim());
    }
    const query = params.toString();
    history.replaceState(null, "", location.pathname + (query ? "?" + query : "") + hash);
    for (const button of presets) {
      const [start, end] = ranges[button.dataset.range];
      button.setAttribute("aria-pressed", String(start === from && end === to));
    }
  }

  function pausePlayback() {
    clearInterval(playbackTimer);
    playbackTimer = null;
    playbackPlay.textContent = "Play";
    playbackPlay.setAttribute("aria-pressed", "false");
  }

  function relatedPlaybackLinks(record) {
    const links = linksById.get(record.id) || [];
    const peers = new Set(links.flatMap(link => link.records).filter(id => id !== record.id));
    if (!peers.size) return "";
    const items = [...peers].map(id => {
      const peer = byId.get(id);
      const query = new URLSearchParams(location.search);
      if (!filtered.some(row => row.id === id)) {
        for (const key of ["from", "to", "preset", "force", "q", "evidence"]) query.delete(key);
      }
      query.set("playback", id);
      return '<li><a href="?' + escape(query.toString()) + '#archive-playback">' +
        escape(dateText(peer.date) + " · " + displayTitle(peer)) + '</a></li>';
    });
    return '<p><strong>Related archive records</strong></p><ul>' + items.join("") + '</ul>';
  }

  function aerialEvidence(record) {
    const catalogue = window.AtlasArchiveAerial;
    const photo = catalogue?.photos[catalogue.recordPhotos[record.id]];
    if (!photo) {
      return '<p id="archive-aerial-note" class="muted">' +
        (catalogue ? "" : "The aerial-search index could not be loaded.") + '</p>';
    }
    const monthOnly = photo.date.length === 7;
    const observed = new Date((monthOnly ? photo.date + "-01" : photo.date) + "T00:00:00Z");
    const printedDate = observed.toLocaleDateString("en-GB", {
      year: "numeric", month: monthOnly ? "long" : "short", day: monthOnly ? undefined : "numeric", timeZone: "UTC"
    });
    const first = record.date.slice(0, photo.date.length);
    const last = (record.endDate || record.date).slice(0, photo.date.length);
    const when = photo.date < first ? "Earlier photograph" : photo.date > last ? "Later photograph" :
      monthOnly ? "Photograph from the same month" : "Photograph from the record period";
    const source = photo.url.startsWith("https://data.geopf.fr/") ? "IGN scan (TIFF)" : "Historic England catalogue";
    const subject = photo.basis === "identified airfield" ? " covering the worksheet airfield" : " covering a mapped locality";
    return '<p id="archive-aerial-note"><strong>' + when + subject + '</strong><br><a href="' +
      escape(photo.url) + '">' + escape(photo.place + " · " + printedDate + " · " + source) + '</a></p>';
  }

  function fieldEvidence(record) {
    const fields = window.AtlasArchiveAirfields?.[record.id];
    if (!fields?.length) return "";
    const previousDay = new Date(record.date + "T00:00:00Z");
    previousDay.setUTCDate(previousDay.getUTCDate() - 1);
    const from = previousDay.toISOString().slice(0, 10), to = record.endDate || record.date;
    const items = fields.map(field => {
      const params = new URLSearchParams({campaign: "western-missions", field: field.id, from, to, archiveRecord: record.id});
      return '<a href="./airfields.html?' + escape(params.toString()) + '">' + escape(field.name) + '</a>';
    });
    return '<p id="archive-field-links"><strong>Airfields identified in the mission worksheet</strong><br>' +
      'Compare ' + dateText(from) + ' and ' + dateText(to) + ' · ' + items.join(' · ') + '</p>';
  }

  function renderPlayback() {
    const visible = playback.open && filtered.length > 0;
    const record = visible ? filtered[playbackIndex] : null;
    playbackRecord.disabled = !visible;
    playbackPrev.disabled = !visible || playbackIndex === 0;
    playbackNext.disabled = !visible || playbackIndex === filtered.length - 1;
    playbackPlay.disabled = !visible || filtered.length < 2;
    if (!record) {
      playbackStatus.textContent = playback.open ? "No records match these filters." : "";
      playbackFrame.replaceChildren();
      window.AtlasArchivePlaces?.draw(playbackMap, null, []);
      return;
    }
    if (playbackOptionsDirty) {
      playbackRecord.innerHTML = filtered.map(row => '<option value="' + escape(row.id) + '">' +
        escape(dateText(row.date) + " · " + data.forces[row.force].label + " · " + displayTitle(row)) + '</option>').join("");
      playbackOptionsDirty = false;
    }
    playbackRecord.value = record.id;
    playbackStatus.textContent = "Record " + number.format(playbackIndex + 1) + " of " + number.format(filtered.length) +
      " · " + dateText(record.date) + (record.endDate && record.endDate !== record.date ? " through " + dateText(record.endDate) : "") + " 1944";
    playbackFrame.innerHTML = '<article><h3>' + escape(displayTitle(record)) + '</h3><p>' +
      escape(data.forces[record.force].label + " · " + data.kinds[record.kind]) + '</p><div class="details">' +
      aerialEvidence(record) + fieldEvidence(record) + recordDetails(record) + relatedPlaybackLinks(record) + '</div></article>';
    const photoNote = playbackFrame.querySelector("#archive-aerial-note");
    const drawing = window.AtlasArchivePlaces?.draw(playbackMap, record, filtered);
    if (!photoNote.textContent) {
      photoNote.textContent = "The search found no aerial photograph linked to this record in the IGN and Historic England indexes.";
      drawing?.then(mapped => {
        if (!photoNote.isConnected || !Number.isInteger(mapped)) return;
        photoNote.textContent = mapped ?
          "The IGN and Historic England indexes yielded no wartime photograph covering the mapped localities." :
          "The source records gave no mapped locality or identified airfield for this search of the IGN and Historic England aerial indexes.";
      });
    }
  }

  function selectPlayback(index, automatic = false) {
    if (!automatic || index >= filtered.length - 1) pausePlayback();
    playbackIndex = Math.max(0, Math.min(index, filtered.length - 1));
    activeRecordId = filtered[playbackIndex]?.id || "";
    updateURL("#archive-playback");
    renderPlayback();
  }

  function syncPlayback() {
    pausePlayback();
    playbackIndex = Math.max(0, filtered.findIndex(row => row.id === activeRecordId));
    if (filtered.length) activeRecordId = filtered[playbackIndex].id;
    const end = filtered.reduce((latest, row) => (row.endDate || row.date) > latest ? (row.endDate || row.date) : latest, "");
    playbackCount.textContent = filtered.length ? number.format(filtered.length) + " records · " + dateText(filtered[0].date) +
      " – " + dateText(end) + " 1944" : "0 records";
    playbackOptionsDirty = true;
    if (!filtered.length) playbackRecord.replaceChildren();
  }

  function bindPlayback(params) {
    activeRecordId = params.get("playback") || "";
    playback.open = playback.open || Boolean(activeRecordId || location.hash === "#archive-playback");
    playbackRecord.addEventListener("change", () => selectPlayback(playbackRecord.selectedIndex));
    playbackPrev.addEventListener("click", () => selectPlayback(playbackIndex - 1));
    playbackNext.addEventListener("click", () => selectPlayback(playbackIndex + 1));
    playbackPlay.addEventListener("click", () => {
      if (playbackTimer !== null) { pausePlayback(); return; }
      if (filtered.length < 2) return;
      if (playbackIndex === filtered.length - 1) selectPlayback(0);
      playbackPlay.textContent = "Pause";
      playbackPlay.setAttribute("aria-pressed", "true");
      playbackTimer = setInterval(() => selectPlayback(playbackIndex + 1, true), 4000);
    });
    playback.addEventListener("toggle", () => {
      pausePlayback();
      updateURL(playback.open ? "#archive-playback" : location.hash === "#archive-playback" ? "" : location.hash);
      renderPlayback();
    });
    window.addEventListener("hashchange", () => {
      if (location.hash === "#archive-playback") playback.open = true;
    });
    document.addEventListener("visibilitychange", () => { if (document.hidden) pausePlayback(); });
    window.addEventListener("pagehide", pausePlayback);
  }

  function renderDays() {
    const byDate = new Map();
    for (const r of filtered) {
      const bucket = byDate.get(r.date) || [];
      bucket.push(r);
      byDate.set(r.date, bucket);
    }
    days.innerHTML = Array.from(byDate).slice(0, limit).map(([date, records]) =>
      '<article class="day"><header><h3><time datetime="' + date + '">' + dateText(date) +
      '</time></h3>' + (records.some(hasBilateral) ? '<span class="muted">Evidence from both sides on this date or night</span>' : '') +
      '</header><div class="day-columns">' + side(records, "allied") + side(records, "german") + '</div></article>').join("");
    more.hidden = byDate.size <= limit;
    csv.disabled = filtered.length === 0;
    status.textContent = filtered.length ? number.format(filtered.length) + " records across " + byDate.size + " start dates. Showing " +
      Math.min(limit, byDate.size) + " dates." : currentRange()[0] > currentRange()[1] ?
      "Choose an end date on or after the start date." : "No records match these filters.";
  }

  function hasBilateral(record) {
    return bilateral.has(record.date) || Boolean(record.endDate && bilateral.has(record.endDate));
  }

  function applyFilters() {
    const [from, to] = currentRange();
    const force = field("force").value;
    const evidence = field("evidence").value;
    const q = searchText(field("q").value.trim());
    filtered = from <= to ? data.records.filter(record =>
      record.date <= to && (record.endDate || record.date) >= from &&
      (!force || force === record.force) &&
      (evidence !== "both" || hasBilateral(record)) &&
      (evidence !== "linked" || linksById.has(record.id)) &&
      (evidence !== "returns" || ["loss-return", "loss-type"].includes(record.kind)) &&
      (evidence !== "aerial" || Object.hasOwn(window.AtlasArchiveAerial?.recordPhotos || {}, record.id)) &&
      (evidence !== "airfield" || Object.hasOwn(window.AtlasArchiveAirfields || {}, record.id)) &&
      (!q || searchText([record.name, record.units, record.aircraft, ...(record.localities || [])]
        .filter(Boolean).join(" ")).includes(q))) : [];
    limit = 12;
    syncPlayback();
    updateURL();
    renderPlayback();
    renderDays();
  }

  function causeComparison(row) {
    if (!row.publishedByCause) return "";
    const causes = Object.entries(row.publishedByCause).map(([key, published]) => {
      const dates = row.capturedDaysByCause?.[key];
      const coverage = dates == null ? "" : " · " + fmt(dates) + " of " + fmt(row.totalDays) + " days";
      return '<li>' + escape(data.metrics[key]) + ' · ' + fmt(row.capturedByCause?.[key]) + ' / ' +
        fmt(published) + coverage + '</li>';
    }).join("");
    return '<details><summary>Daily sum and printed total by cause</summary><ul>' + causes + '</ul></details>';
  }

  function renderCoverage() {
    const id = coverageForce.value;
    const body = document.getElementById("coverage-rows");
    const rows = data.reconciliation.filter(row => row.force === id);
    body.innerHTML = rows.length ? rows.map(row =>
      '<tr role="row"><th scope="row" role="rowheader">' + monthLabel.format(new Date(row.month + "-01T00:00:00Z")) +
      '</th><td role="cell">' + fmt(row.captured) + '</td><td role="cell">' + fmt(row.published) + '</td><td role="cell">' + escape(row.scope) +
      (row.note ? '<br>' + escape(row.note) : '') + causeComparison(row) +
      '<div>' + sourceLink(row.source, row.locator, row.sourcePage) + '</div></td></tr>').join("") :
      '<tr role="row"><td role="cell" colspan="4">Monthly command returns are unavailable for this selection.</td></tr>';
  }

  function downloadCsv() {
    const columns = Object.keys(data.metrics);
    const fieldNames = ["id", "start_date", "end_date", "command", "record_type", "title", "reported_locations", "unit", "aircraft",
      ...columns, "number_qualifiers", "source_type", "source_url", "source_locator", "additional_sources", "evidence_links", "notes", "derived_metrics"];
    const cell = value => '"' + String(value ?? "").replaceAll('"', '""') + '"';
    const lines = [fieldNames.map(cell).join(",")];
    for (const r of filtered) {
      const source = data.sources[r.source];
      const refs = (r.references || []).map(ref => sourceUrl(ref.source, ref.sourcePage) + " · " + ref.locator).join(" | ");
      const links = (linksById.get(r.id) || []).map(link => link.label + " · " + link.records.join(" + ") +
        " · " + sourceUrl(link.source, link.sourcePage) + " · " + link.locator + " · " + link.note).join(" | ");
      lines.push([r.id, r.date, r.endDate, data.forces[r.force].label, data.kinds[r.kind], r.name,
        r.localities?.join(" | "), r.units, r.aircraft, ...columns.map(key => r.metrics[key]),
        Object.entries(r.qualifiers || {}).map(([key, value]) => key + " " + value).join(" | "),
        source.type, sourceUrl(r.source, r.sourcePage), r.locator, refs, links, r.note,
        r.derivedMetrics?.join(" | ")].map(cell).join(","));
    }
    const url = URL.createObjectURL(new Blob([lines.join("\r\n") + "\r\n"], {type: "text/csv;charset=utf-8"}));
    const a = document.createElement("a");
    a.href = url;
    a.download = "atlas-air-operations-1944.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function initialize(result) {
    data = result;
    byId = new Map(data.records.map(r => [r.id, r]));
    linksById = new Map();
    for (const link of data.links) {
      for (const id of link.records) linksById.set(id, [...(linksById.get(id) || []), link]);
    }
    const alliedDates = new Set(), germanDates = new Set();
    for (const record of data.records) {
      const allied = data.forces[record.force].side === "allied";
      if (!allied && ["estimate", "strength"].includes(record.kind)) continue;
      const dates = allied ? alliedDates : germanDates;
      dates.add(record.date);
      if (record.endDate) dates.add(record.endDate);
    }
    bilateral = new Set([...germanDates].filter(date => alliedDates.has(date)));

    const options = Object.entries(data.forces).map(([id, force]) => '<option value="' + escape(id) + '">' + escape(force.label) + '</option>').join("");
    field("force").insertAdjacentHTML("beforeend", options);
    coverageForce.innerHTML = options;
    coverageForce.value = "rafbc";
    const params = new URLSearchParams(location.search);
    const [start, end] = ranges[params.get("preset")] || full;
    const validDate = (value, fallback) => /^1944-0[1-7]-\d{2}$/.test(value || "") && value >= full[0] && value <= full[1] ? value : fallback;
    field("from").value = validDate(params.get("from"), start);
    field("to").value = validDate(params.get("to"), end);
    for (const name of ["force", "evidence", "q"]) {
      if (params.has(name)) field(name).value = params.get(name);
    }
    for (const button of presets) {
      button.addEventListener("click", () => {
        [field("from").value, field("to").value] = ranges[button.dataset.range];
        applyFilters();
      });
    }
    form.addEventListener("submit", event => event.preventDefault());
    form.addEventListener("input", applyFilters);
    coverageForce.addEventListener("change", renderCoverage);
    more.addEventListener("click", () => { limit += 12; renderDays(); });
    csv.addEventListener("click", downloadCsv);
    bindPlayback(params);
    renderCoverage();
    applyFilters();
  }

  fetch(document.getElementById("json-download").href)
    .then(response => {
      if (!response.ok) throw new Error("Unable to load source dataset");
      return response.json();
    })
    .then(initialize)
    .catch(() => { status.textContent = "The mission dataset could not be loaded. Try the JSON download above."; });
})();
