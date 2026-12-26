/* Offline metadata parser and descriptive traffic analysis. No networking APIs. */
(function(root, factory) {
  const model = factory();
  if (typeof module === "object" && module.exports) module.exports = model;
  else root.TrafficModel = model;
})(typeof globalThis !== "undefined" ? globalThis : this, function() {
  "use strict";
  const HEADER = "timestamp,source,destination,protocol,destination_port,bytes";
  const MAX_ROWS = 10000;
  const MAX_SIZE = 2 * 1024 * 1024;
  const PROTOCOLS = ["TCP", "UDP", "ICMP", "OTHER"];
  const TEST_IP = /^(192\.0\.2|198\.51\.100|203\.0\.113)\.(0|[1-9]\d{0,2})$/;
  const RULES = Object.freeze({ highRate: 20, portDiversity: 8, minuteBytes: 18000 });
  function validIP(text) {
    const match = TEST_IP.exec(text);
    return !!match && Number(match[2]) >= 1 && Number(match[2]) <= 254;
  }
  function number(text, min, max) {
    return /^(0|[1-9]\d*)$/.test(text) && Number.isSafeInteger(Number(text)) &&
      Number(text) >= min && Number(text) <= max;
  }
  function timestamp(text) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(text)) return false;
    const time = Date.parse(text);
    return Number.isFinite(time) && new Date(time).toISOString() === text.slice(0, -1) + ".000Z";
  }
  function parseCSV(csv) {
    if (typeof csv !== "string" || csv.length > MAX_SIZE) throw new Error("File exceeds the 2 MiB limit.");
    const lines = csv.replace(/^\uFEFF/, "").split(/\r?\n/);
    while (lines.length && lines[lines.length - 1] === "") lines.pop();
    if (lines.shift() !== HEADER) throw new Error("CSV header must match the documented six-column schema.");
    if (!lines.length) throw new Error("Provide at least one metadata row.");
    if (lines.length > MAX_ROWS) throw new Error("CSV exceeds the 10,000-row limit.");
    return lines.map((line, index) => {
      const fail = reason => { throw new Error("Row " + (index + 2) + ": " + reason); };
      const fields = line.split(",");
      if (fields.length !== 6) fail("expected six unquoted fields.");
      const [time, source, destination, protocol, port, bytes] = fields;
      if (!timestamp(time)) fail("timestamp must be a valid UTC date and time (YYYY-MM-DDTHH:mm:ssZ).");
      if (!validIP(source) || !validIP(destination)) fail("use only documentation IPv4 aliases (RFC 5737, host numbers 1–254).");
      if (!PROTOCOLS.includes(protocol)) fail("protocol must be TCP, UDP, ICMP or OTHER.");
      if (protocol === "TCP" || protocol === "UDP") {
        if (!number(port, 1, 65535)) fail("destination port must be 1–65535.");
      } else if (port !== "0") fail("destination port must be 0 for ICMP or OTHER.");
      if (!number(bytes, 0, 65535)) fail("bytes must be an integer from 0 to 65535.");
      return { timestamp: time, source, destination, protocol, port: Number(port), bytes: Number(bytes) };
    });
  }
  function analyze(rows, filter = {}) {
    const included = rows.filter(row => (!filter.protocol || filter.protocol === row.protocol) &&
      (!filter.source || filter.source === row.source));
    const protocols = Object.fromEntries(PROTOCOLS.map(p => [p, 0]));
    const sources = new Set(), destinations = new Set(), minutes = new Map(), bySource = new Map(),
      byPair = new Map(), talkers = new Map();
    let bytes = 0;
    for (const row of included) {
      const minute = row.timestamp.slice(0, 16) + ":00Z";
      protocols[row.protocol]++;
      sources.add(row.source); destinations.add(row.destination); bytes += row.bytes;
      const timeline = minutes.get(minute) || { minute, count: 0, bytes: 0 };
      timeline.count++; timeline.bytes += row.bytes; minutes.set(minute, timeline);
      const srcKey = minute + "|" + row.source;
      const bucket = bySource.get(srcKey) || { minute, source: row.source, count: 0, bytes: 0 };
      bucket.count++; bucket.bytes += row.bytes;
      bySource.set(srcKey, bucket);
      const talker = talkers.get(row.source) || { source: row.source, count: 0, bytes: 0 };
      talker.count++; talker.bytes += row.bytes; talkers.set(row.source, talker);
      if (row.port > 0) {
        const key = srcKey + "|" + row.destination;
        const pair = byPair.get(key) || { minute, source: row.source, destination: row.destination, ports: new Set() };
        // Combine TCP/UDP port values, so duplicates never inflate distinct port counts.
        pair.ports.add(row.port); byPair.set(key, pair);
      }
    }
    const alerts = [];
    for (const item of bySource.values()) {
      if (item.count >= RULES.highRate) alerts.push({ kind: "Packet burst", minute: item.minute,
        source: item.source, destination: "Any", observed: item.count + " packets", threshold: "≥ " + RULES.highRate + " packets/min" });
      if (item.bytes >= RULES.minuteBytes) alerts.push({ kind: "High byte volume", minute: item.minute,
        source: item.source, destination: "Any", observed: item.bytes.toLocaleString("en-US") + " bytes", threshold: "≥ " + RULES.minuteBytes.toLocaleString("en-US") + " bytes/min" });
    }
    for (const item of byPair.values()) {
      if (item.ports.size >= RULES.portDiversity) alerts.push({ kind: "Port variety", minute: item.minute,
        source: item.source, destination: item.destination, observed: item.ports.size + " distinct ports", threshold: "≥ " + RULES.portDiversity + " ports/min" });
    }
    alerts.sort((a, b) => a.minute.localeCompare(b.minute) || a.source.localeCompare(b.source) || a.kind.localeCompare(b.kind) || a.destination.localeCompare(b.destination));
    return {
      count: included.length, bytes, sourceCount: sources.size, destinationCount: destinations.size,
      protocols, timeline: [...minutes.values()].sort((a,b) => a.minute.localeCompare(b.minute)),
      talkers: [...talkers.values()].sort((a,b) => b.bytes - a.bytes || a.source.localeCompare(b.source)),
      alerts, rows: included.slice().sort((a,b) => b.timestamp.localeCompare(a.timestamp))
    };
  }
  return { HEADER, MAX_ROWS, MAX_SIZE, PROTOCOLS, RULES, parseCSV, analyze };
});
