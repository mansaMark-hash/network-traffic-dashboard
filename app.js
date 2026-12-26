"use strict";
(() => {
  const M = window.TrafficModel;
  const $ = id => document.getElementById(id);
  let rows = [];
  let generation = 0;
  const format = value => value.toLocaleString("en-US");
  function formatBytes(value) {
    if (value < 1024) return format(value) + " B";
    if (value < 1024 * 1024) return (value / 1024).toFixed(1) + " KiB";
    return (value / (1024 * 1024)).toFixed(1) + " MiB";
  }
  function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function empty(parent, text) { parent.replaceChildren(el("p", text, "empty")); }
  function bars(parent, entries, formatter = format) {
    parent.replaceChildren();
    if (!entries.length) { empty(parent, "No matching traffic."); return; }
    const peak = Math.max(1, ...entries.map(e => e.value));
    for (const e of entries) {
      const row = el("div", undefined, "bar-row");
      const progress = el("progress", undefined, "meter");
      progress.max = peak; progress.value = e.value;
      progress.setAttribute("aria-label", e.label + ": " + formatter(e.value));
      row.append(el("span", e.label), progress, el("strong", formatter(e.value)));
      parent.append(row);
    }
  }
  function render() {
    const result = M.analyze(rows, { protocol: $("protocol").value, source: $("source").value });
    $("count").textContent = format(result.count);
    $("bytes").textContent = formatBytes(result.bytes);
    $("sources").textContent = format(result.sourceCount);
    $("destinations").textContent = format(result.destinationCount) + " destination aliases";
    $("flags").textContent = $("flag-badge").textContent = format(result.alerts.length);
    $("summary").textContent = result.count + " packets, " + result.alerts.length + " review flags displayed.";
    bars($("protocols"), result.count ? M.PROTOCOLS.map(label => ({label,value:result.protocols[label]})) : []);
    // Include the date with each minute to avoid ambiguity across multiple dates.
    bars($("timeline"), result.timeline.slice(-60).map(x => ({
      label: x.minute.slice(0,10) + " " + x.minute.slice(11,16), value:x.count
    })));
    bars($("talkers"), result.talkers.slice(0,8).map(x => ({label:x.source,value:x.bytes})), formatBytes);
    $("alerts").replaceChildren();
    if (!result.alerts.length) empty($("alerts"), "No flags for the current selection. This does not establish that traffic is safe.");
    for (const a of result.alerts.slice(0,100)) {
      const card = el("article", undefined, "alert-card");
      const heading = el("h3", a.kind);
      const endpoint = a.destination === "Any" ? a.source : a.source + " → " + a.destination;
      card.append(heading, el("p", endpoint + " · " + a.minute),
        el("strong", a.observed), el("p", "Demo threshold: " + a.threshold));
      $("alerts").append(card);
    }
    if (result.alerts.length > 100) $("alerts").append(el("p", "Showing first 100 of " + result.alerts.length + " flags.", "muted"));
    $("packets").replaceChildren();
    if (!result.rows.length) {
      const tr = el("tr"), td = el("td", "No matching packets."); td.colSpan = 6; tr.append(td); $("packets").append(tr);
    } else {
      for (const packet of result.rows.slice(0,100)) {
        const row = el("tr");
        for (const value of [packet.timestamp, packet.source, packet.destination, packet.protocol, packet.port || "—", format(packet.bytes)]) {
          row.append(el("td", String(value)));
        }
        $("packets").append(row);
      }
    }
    $("row-count").textContent = "LATEST " + Math.min(100,result.rows.length) + " OF " + result.rows.length;
  }
  function setError(message) {
    $("error").textContent = message || "";
    $("error").hidden = !message;
  }
  function load(csv, label) {
    // Atomic update: validation finishes before existing display is replaced.
    const parsed = M.parseCSV(csv);
    rows = parsed;
    $("protocol").value = "";
    const sources = [...new Set(rows.map(row => row.source))].sort();
    $("source").replaceChildren(new Option("All sources", ""));
    for (const source of sources) $("source").append(new Option(source, source));
    $("dataset").textContent = label;
    $("dataset-count").textContent = format(rows.length) + " rows loaded locally";
    setError("");
    render();
  }
  $("protocol").addEventListener("change", render);
  $("source").addEventListener("change", render);
  $("clear").addEventListener("click", () => { $("protocol").value = ""; $("source").value = ""; render(); });
  $("demo").addEventListener("click", () => {
    generation++; $("upload").value = ""; load(window.DEMO_CSV, "Synthetic lab demo");
  });
  $("upload").addEventListener("change", async () => {
    const thisGeneration = ++generation;
    const file = $("upload").files[0];
    if (!file) return;
    try {
      if (file.size > M.MAX_SIZE) throw new Error("File exceeds the 2 MiB limit.");
      const csv = await file.text();
      if (thisGeneration !== generation) return;
      // Do not display filenames, which may themselves contain personal information.
      load(csv, "Local sanitized CSV");
    } catch (error) {
      if (thisGeneration === generation) setError("File rejected. " + error.message + " Previous dataset retained.");
    } finally {
      if (thisGeneration === generation) $("upload").value = "";
    }
  });
  load(window.DEMO_CSV, "Synthetic lab demo");
})();
