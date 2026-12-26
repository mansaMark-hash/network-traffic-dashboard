const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const M = require("../model.js");
const demo = fs.readFileSync("examples/synthetic.csv","utf8");
const row = "2026-01-01T00:00:00Z,192.0.2.1,198.51.100.1,TCP,443,800";
const csv = (...rows) => M.HEADER + "\n" + rows.join("\n") + "\n";

test("demo uses the same synthetic fixture and is parsed correctly", () => {
  const sandbox = {window:{}};
  vm.runInNewContext(fs.readFileSync("demo.js","utf8"),sandbox);
  assert.equal(sandbox.window.DEMO_CSV,demo);
  const rows = M.parseCSV(demo);
  assert.equal(rows.length,65);
  const data = M.analyze(rows);
  assert.equal(data.count,65); assert.equal(data.timeline.length,6);
  assert.deepEqual(data.protocols,{TCP:44,UDP:18,ICMP:3,OTHER:0});
  assert.equal(data.alerts.length,3);
  assert.equal(data.sourceCount,5);
  assert.equal(data.destinationCount,4);
});
test("accept BOM, CRLF and final blank lines", () => {
  assert.equal(M.parseCSV("\uFEFF"+csv(row).replace(/\n/g,"\r\n")+"\r\n").length,1);
});
test("reject wrong schema and empty dataset", () => {
  assert.throws(()=>M.parseCSV("bad\n"+row),/header/);
  assert.throws(()=>M.parseCSV(M.HEADER+"\n"),/at least one/);
});
test("reject invalid and non-canonical timestamps", () => {
  for (const bad of ["2026-02-30T00:00:00Z","2026-01-01T24:00:00Z","2026-01-01T00:00:00+00:00","2026-1-1T00:00:00Z"])
    assert.throws(()=>M.parseCSV(csv(row.replace("2026-01-01T00:00:00Z",bad))),/timestamp/);
});
test("reject real, malformed and network/broadcast addresses", () => {
  for (const ip of ["10.0.0.1","8.8.8.8","192.0.2.256","192.0.2.01","192.0.2.0","192.0.2.255","::1"])
    assert.throws(()=>M.parseCSV(csv(row.replace("192.0.2.1",ip))),/documentation IPv4/);
});
test("reject unsupported protocols, invalid ports and noninteger bytes", () => {
  for (const bad of [row.replace("TCP,443","HTTP,443"),row.replace("TCP,443","TCP,0"),row.replace("TCP,443","UDP,65536"),row.replace("TCP,443","ICMP,443"),row.replace("800","-1"),row.replace("800","1e3"),row.replace("800","65536")])
    assert.throws(()=>M.parseCSV(csv(bad)),/protocol|port|bytes/);
});
test("reject quotes, extra fields, blank interior row and HTML-like input", () => {
  for(const invalid of [csv(row+",secret"),csv(row,"",row),csv(row.replace("TCP","<img>")),csv(row.replace("TCP",'"TCP"'))])
    assert.throws(()=>M.parseCSV(invalid),/fields|protocol/);
});
test("enforce file and row bounds", () => {
  assert.throws(()=>M.parseCSV("x".repeat(M.MAX_SIZE+1)),/limit/);
  assert.throws(()=>M.parseCSV(csv(...Array(M.MAX_ROWS+1).fill(row))),/10,000/);
  assert.equal(M.parseCSV(csv(...Array(M.MAX_ROWS).fill(row))).length,10000);
});
test("numeric boundary cases and zero-byte nontransport metadata", () => {
  const rows=M.parseCSV(csv(row.replace("TCP,443,800","UDP,65535,65535"),row.replace("TCP,443,800","OTHER,0,0")));
  assert.equal(rows[0].port,65535);assert.equal(rows[1].bytes,0);
});
test("rate threshold is inclusive and per source fixed UTC minute", () => {
  const input = M.parseCSV(csv(...Array(20).fill(row.replace("800","10"))));
  assert.equal(M.analyze(input.slice(0,19)).alerts.length,0);
  assert.equal(M.analyze(input).alerts[0].kind,"Packet burst");
  input[19].timestamp="2026-01-01T00:01:00Z";
  assert.equal(M.analyze(input).alerts.length,0);
});
test("byte volume threshold is inclusive, independent of packet count", () => {
  const item = M.parseCSV(csv(row.replace("800","18000")));
  assert.equal(M.analyze(item).alerts[0].kind,"High byte volume");
  item[0].bytes=17999;
  assert.equal(M.analyze(item).alerts.length,0);
});
test("distinct port rule counts unique values and treats endpoint pairs independently", () => {
  const rows=M.parseCSV(csv(...Array.from({length:8},(_,i)=>row.replace("443",String(i+1)))));
  assert.equal(M.analyze(rows).alerts[0].kind,"Port variety");
  rows[7].port=rows[0].port;
  assert.equal(M.analyze(rows).alerts.length,0);
  rows[7].port=8; rows[7].destination="198.51.100.2";
  assert.equal(M.analyze(rows).alerts.length,0);
});
test("filters, aggregate ordering and no-match behavior", () => {
  const rows=M.parseCSV(demo);
  const result=M.analyze(rows,{source:"192.0.2.90",protocol:"TCP"});
  assert.equal(result.count,22); assert.equal(result.bytes,22000);assert.equal(result.alerts.length,2);
  const empty=M.analyze(rows,{source:"192.0.2.90",protocol:"UDP"});
  assert.equal(empty.count,0); assert.deepEqual(empty.alerts,[]); assert.deepEqual(empty.timeline,[]);
  const all=M.analyze(rows);
  assert.ok(all.rows[0].timestamp >= all.rows.at(-1).timestamp);
  assert.ok(all.talkers[0].bytes >= all.talkers.at(-1).bytes);
});
