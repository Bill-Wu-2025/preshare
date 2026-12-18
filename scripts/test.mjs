import "./check-license.mjs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { defineScanTests } from "../tests/cases.js";
import { promptText } from "../src/content/text.js";
import { strict as assert } from "node:assert";

const tests = [["self-check text loaded", () => {
  assert.ok(promptText.startsWith("PRESHARE SELF-CHECK") && promptText.length > 2000);
}]];
defineScanTests((name, run) => tests.push([name, run]));
let failed = 0;
for (const [name, run] of tests) {
  try { await run(); }
  catch (error) {
    failed++;
    console.error("FAIL", name, error.message);
  }
}
console.log(tests.length - failed, "passed,", failed, "failed");
const ui = spawnSync(process.execPath, [fileURLToPath(new URL("test-interface.mjs", import.meta.url))], { stdio: "inherit" });
if (failed || ui.status !== 0) process.exitCode = 1;
