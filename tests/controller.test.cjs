const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const M = require("../model.js");

class Element {
  constructor(tag = "div") {
    this.tag = tag; this.children = []; this.textContent = ""; this.value = "";
    this.hidden = false; this.files = []; this.handlers = {};
  }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  setAttribute(name, value) { this[name] = value; }
  addEventListener(name, callback) { this.handlers[name] = callback; }
  async fire(name) { await this.handlers[name](); }
}

function boot() {
  const ids = [...fs.readFileSync("index.html", "utf8").matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  const elements = new Map(ids.map(id => [id, new Element()]));
  const context = {
    window: { TrafficModel: M }, document: {
      getElementById(id) { assert.ok(elements.has(id), "missing HTML element "+id); return elements.get(id); },
      createElement(tag) { return new Element(tag); }
    }, Option: class extends Element { constructor(label,value) { super("option");this.textContent=label;this.value=value; } }
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync("demo.js","utf8"),context);
  vm.runInContext(fs.readFileSync("app.js","utf8"),context);
  return id => elements.get(id);
}
const valid = M.HEADER+"\n2026-01-01T12:00:00Z,192.0.2.1,198.51.100.1,UDP,53,55\n";
function file(text) { return { size: text.length, text: async () => text }; }

test("HTML IDs connect to actual controller; demo metrics and filters", async () => {
  const $=boot();
  assert.equal($("count").textContent,"65");
  assert.equal($("flags").textContent,"3");
  assert.equal($("packets").children.length,65);
  assert.equal($("source").children.length,6);
  $("protocol").value="UDP"; await $("protocol").fire("change");
  assert.equal($("count").textContent,"18");
  $("source").value="192.0.2.90"; await $("source").fire("change");
  assert.equal($("count").textContent,"0");
  assert.equal($("packets").children[0].children[0].textContent,"No matching packets.");
  await $("clear").fire("click");
  assert.equal($("count").textContent,"65");
});
test("valid local metadata replaces demo; rejected file preserves prior data", async () => {
  const $=boot();
  $("upload").files=[file(valid)];
  await $("upload").fire("change");
  assert.equal($("count").textContent,"1");
  assert.equal($("dataset").textContent,"Local sanitized CSV");
  $("upload").files=[file(valid.replace("192.0.2.1","8.8.8.8"))];
  await $("upload").fire("change");
  assert.equal($("count").textContent,"1");
  assert.equal($("error").hidden,false);
  assert.match($("error").textContent,/retained/);
  await $("demo").fire("click");
  assert.equal($("dataset").textContent,"Synthetic lab demo");
  assert.equal($("error").hidden,true);
});
test("late file read cannot overwrite reset or a newer selection", async () => {
  const $=boot();
  let resolve;
  $("upload").files=[{size:valid.length,text:()=>new Promise(r=>resolve=r)}];
  const pending = $("upload").fire("change");
  await $("demo").fire("click");
  resolve(valid);
  await pending;
  assert.equal($("count").textContent,"65");
  assert.equal($("dataset").textContent,"Synthetic lab demo");

  $("upload").files=[{size:valid.length,text:()=>new Promise(r=>resolve=r)}];
  const earlier = $("upload").fire("change");
  $("upload").files=[file(valid.replace("55","56"))];
  await $("upload").fire("change");
  resolve(valid);
  await earlier;
  assert.equal($("bytes").textContent,"56 B");
});
test("huge file rejected without calling File.text", async () => {
  const $=boot();
  $("upload").files=[{size:M.MAX_SIZE+1,text:()=>{throw Error("must not read");}}];
  await $("upload").fire("change");
  assert.equal($("count").textContent,"65");
  assert.match($("error").textContent,/2 MiB/);
});
