import { promptText } from "../src/content/text.js";
// Runs every in-browser test and shows PASS or FAIL.

import { defineScanTests } from "./cases.js";

const tests = [];

function test(name, run) {
  tests.push({ name, run });
}

test("self-check text loaded", async () => {
  const text = promptText;
  if (text.length <= 2000) {
    throw new Error(`src/content/self-check.txt is ${text.length} characters; need more than 2,000.`);
  }
  return `src/content/self-check.txt is ${text.length} characters.`;
});

defineScanTests(test);

function cell(text, className) {
  const td = document.createElement("td");
  td.textContent = text;
  if (className) td.className = className;
  return td;
}

const summary = document.querySelector("#summary");
const results = document.querySelector("#results");
let passed = 0;
let failed = 0;
const extras = [];

for (const item of tests) {
  let result = "PASS";
  let details = "";
  try {
    details = (await item.run()) ?? "";
    passed += 1;
    if (typeof details === "string") {
      for (const line of details.split("\n")) {
        if (line.startsWith("leaky-app:") || line.startsWith("clean-app:")) extras.push(line);
      }
    }
  } catch (err) {
    result = "FAIL";
    details = err instanceof Error ? err.message : String(err);
    failed += 1;
  }
  const row = document.createElement("tr");
  row.append(cell(item.name), cell(result, result === "PASS" ? "pass" : "fail"), cell(details));
  results?.append(row);
}

if (summary) {
  summary.textContent = [`${passed} passed, ${failed} failed`, ...extras].join("\n");
}
