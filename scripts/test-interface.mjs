// Drive the actual application event listeners in Node. No browser dependencies or network.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildZip } from "../src/input/zip.js";
import { leakyApp } from "../tests/fixtures.js";
import { skillFiles } from "../src/content/text.js";

class Element {
  constructor(tagName = "div") {
    this.tagName = tagName;
    this.children = [];
    this.events = {};
    this.classList = { add() {}, remove() {} };
    this.textContent = this.value = "";
    this.checked = false;
  }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  setAttribute(key, value) { this[key] = value; }
  addEventListener(type, handler) { this.events[type] = handler; }
  emit(type, extra) {
    return this.events[type]?.({ preventDefault() {}, target: this, ...extra });
  }
  get text() { return [this.textContent, ...this.children.map(node => node.text)].join(" "); }
  find(predicate) {
    if (predicate(this)) return this;
    for (const child of this.children) {
      const found = child.find(predicate);
      if (found) return found;
    }
  }
}

const base = new URL(process.argv.includes("--built") ? "../dist/" : "../", import.meta.url);
const html = readFileSync(new URL("index.html", base), "utf8");
if (!globalThis.navigator) globalThis.navigator = { userAgent: "", platform: "" };
const elements = new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(m => ["#" + m[1], new Element()]));
const get = id => elements.get("#" + id);
globalThis.document = {
  documentElement: new Element(),
  querySelector: selector => elements.get(selector),
  querySelectorAll: () => [],
  createElement: tag => new Element(tag),
  createTextNode: text => Object.assign(new Element(), { textContent: text }),
};
globalThis.DOMParser = class { parseFromString() { return { documentElement: new Element("svg") }; } };
globalThis.requestAnimationFrame = fn => queueMicrotask(fn);
globalThis.fetch = async () => { throw Error("Unexpected network request"); };
await import(new URL("src/main.js", base));

const report = get("report");
const scanStatus = get("scan-status");
const ghStatus = get("github-status");
const firstBox = () => get("checklist").find(e => e.type === "checkbox");
const pick = (input, ...files) => {
  get(input).files = files;
  return get(input).emit("change");
};
const zip = (files, name = "example.zip") => new File([buildZip(files)], name);
const valid = () => pick("zip-input", zip(skillFiles, "skill.zip"));
const failedRepo = async () => {
  get("github-url").value = "https://grok.me/invalid";
  get("github-own").checked = true;
  await get("github-own").emit("change");
  await get("github-form").emit("submit");
  assert.match(ghStatus.textContent + scanStatus.textContent, /live apps/);
};
const checkEmpty = () => assert.equal(report.children.length, 0, "old report or actions still visible");
const tests = [
  ["rejected repo after clean ZIP", async () => {
    await valid();
    assert.match(report.text, /Download badge/);
    await failedRepo();
    checkEmpty();
  }],
  ["failed zip after findings", async () => {
    await pick("zip-input", zip(leakyApp().files));
    assert.match(report.text, /Copy all fixes/);
    await pick("zip-input", new File(["not a zip"], "bad.zip"));
    checkEmpty();
    assert.match(scanStatus.textContent, /could not read/i);
  }],
  ["folder after error resets notices and checklist", async () => {
    await failedRepo();
    get("download-status").textContent = "Old sample";
    firstBox().checked = true;
    const f = new File(["hello"], "a.txt");
    Object.defineProperty(f, "webkitRelativePath", { value: "project/a.txt" });
    await pick("folder-input", f);
    assert.match(report.text, /Checked 1 file\./);
    assert.equal(firstBox().checked, false);
    assert.equal(ghStatus.textContent + get("download-status").textContent, "");
    assert.match(report.text, /project/);
    assert.match(report.text, /\d{4}-\d\d-\d\dT\d\d:\d\d/);
  }],
  ["drop failure clears prior report", async () => {
    await valid();
    await get("panel-files").emit("drop", { dataTransfer: { files: [new File(["bad"],"broken.zip")] } });
    checkEmpty();
    assert.match(scanStatus.textContent, /could not read/i);
  }],
  ["clears before reading and discards late folder results", async () => {
    await valid();
    let finish;
    const wait = new Promise(resolve => { finish = resolve; });
    const pending = pick("folder-input", { name: "old.js", arrayBuffer: () => wait });
    const oldNodes = report.children.length;
    await pick("zip-input", zip(leakyApp().files));
    finish(new ArrayBuffer(0));
    await pending;
    assert.equal(oldNodes, 0);
    assert.match(report.text, /14 to fix/);
    assert.doesNotMatch(report.text, /Download badge/);
  }],
  ["late failure cannot replace newer success", async () => {
    let fail;
    const wait = new Promise((_, reject) => { fail = reject; });
    const pending = pick("zip-input", { name: "bad.zip", arrayBuffer: () => wait });
    await valid();
    fail(Error("late failure"));
    await pending;
    assert.equal(scanStatus.textContent, "");
    assert.match(report.text, /skill\.zip/);
  }],
  ["editing the repo invalidates the result and previous ownership confirmation", async () => {
    await valid();
    get("github-own").checked = true;
    get("github-url").value = "https://github.com/example/project";
    await get("github-url").emit("input");
    checkEmpty();
    assert.equal(get("github-own").checked, false);
    assert.equal(get("github-check").disabled, true);
  }],
  ["late GitHub progress and failure cannot overwrite the next check", async () => {
    const previous = globalThis.fetch;
    let resolveRequest;
    const wait = new Promise(resolve => { resolveRequest = resolve; });
    let signal;
    globalThis.fetch = async (_, options) => {
      signal = options.signal;
      return wait;
    };
    try {
      get("github-url").value = "https://github.com/example/demo";
      get("github-own").checked = true;
      await get("github-own").emit("change");
      const old = get("github-form").emit("submit");
      assert.equal(get("github-check").disabled, true);
      await valid();
      resolveRequest(new Response("", { status: 404 }));
      await old;
      assert.equal(signal.aborted, true);
      assert.equal(ghStatus.textContent + scanStatus.textContent, "");
      assert.match(report.text, /skill\.zip/);
    } finally { globalThis.fetch = previous; }
  }],
  ["a new result identifies only the current repository and branch", async () => {
    const previous = globalThis.fetch;
    globalThis.fetch = async url => {
      if (url.includes("raw.githubusercontent.com")) return new Response("hello");
      if (url.includes("/git/trees/")) return Response.json({tree:[{path:"file.txt",type:"blob",size:5}]});
      return Response.json({ default_branch: "main" });
    };
    try {
      get("github-url").value = "https://github.com/example/demo?private-note=omitted";
      get("github-own").checked = true;
      await get("github-own").emit("change");
      await get("github-form").emit("submit");
      assert.match(report.text, /example\/demo \(main\)/);
      assert.doesNotMatch(report.text, /private-note|skill\.zip/);
      assert.equal(get("github-check").disabled, false);
    } finally { globalThis.fetch = previous; }
  }],
  ["empty and skipped inputs cannot issue a badge", async () => {
    await valid();
    await pick("zip-input", zip([]));
    checkEmpty();
    await pick("zip-input", zip([{path:"yarn.lock", text:""}]));
    assert.doesNotMatch(report.text, /Download badge/);
    assert.match(report.text + scanStatus.textContent, /no files|0 files/i);
  }],
];
let failed = 0;
for (const [name, run] of tests) {
  try { await run(); }
  catch (err) { failed++; console.error("FAIL", name, err.message.slice(0, 180)); }
}
console.log("Interface:", tests.length - failed, "passed,", failed, "failed");
if (failed) process.exitCode = 1;
