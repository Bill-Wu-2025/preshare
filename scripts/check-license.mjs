// Keep the public site, GitHub and the downloadable skill on the same license.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { strict as assert } from "node:assert";
import { promptText, skillText, skillFiles } from "../src/content/text.js";
import { siteFiles } from "./site-files.mjs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8").replaceAll("\r\n", "\n");
const hash = (s) => createHash("sha256").update(s).digest("hex");
const expected = "PolyForm-Noncommercial-1.0.0";
const title = "PolyForm Noncommercial 1.0.0";
const pkg = JSON.parse(read("package.json"));
const lock = JSON.parse(read("package-lock.json")).packages[""];
assert.equal(pkg.license, expected);
assert.equal(lock.license, expected);
assert.equal(lock.version, pkg.version);
assert.equal(JSON.parse(read("package-lock.json")).version, pkg.version);
for (const page of ["index.html", "test.html", "startup.sh"]) {
  assert.ok(read(page).includes('name="version" content="' + pkg.version + '"'), "Stale version in " + page);
}
assert.ok(promptText.startsWith("PRESHARE SELF-CHECK (v" + pkg.version + ")"));
assert.ok(licenseHeaderMatches(promptText) && licenseHeaderMatches(skillText));
function licenseHeaderMatches(text) {
  return text.includes("Preshare " + pkg.version + " | " + title);
}
assert.equal(read(".grok/skills/preshare/SKILL.md"), skillText);
assert.equal(hash(read("LICENSE")), "ffcca38841adb694b6f380647e15f17c446a4d1656fed51a1e2041d064c94cc8");
assert.equal(hash(read("vendor/fflate-LICENSE.txt")), "0a1df3a083d0c010560aa342e87959c8c1070e6fd54545741f083f22d0c8b551");
const prior = read("NOTICES.txt");
assert.equal(hash(prior.slice(prior.indexOf("MIT License"))), "758535a04f5c477bd7c616ec7a13a904be62e6df18fe9eeb7762a2d124ae4324");
assert.ok(read("README.md").includes(title) && !read("README.md").includes("MIT-licensed web app"));
assert.ok(read("LICENSE_SCOPE.md").includes("0.1.1") && read("LICENSE_SCOPE.md").includes("General commercial use"));
const notices = read("NOTICE").split("\n").filter(line => line.startsWith("Required Notice:"));
assert.equal(notices.length, 2);
assert.ok(skillText.includes("\nlicense: " + expected + "\n"));
assert.ok(skillText.includes('version: "' + pkg.version + '"'));
for (const text of [skillText, promptText]) {
  assert.ok(text.includes(title) && text.includes("https://polyformproject.org/licenses/noncommercial/1.0.0"));
  for (const line of notices) assert.ok(text.includes(line));
}
for (const name of ["LICENSE", "NOTICE", "NOTICES.txt", "LICENSE_SCOPE.md", "vendor/fflate-LICENSE.txt"]) {
  assert.ok(siteFiles.includes(name), "Missing in site: " + name);
  for (const page of ["index.html", "test.html"]) {
    assert.ok(read(page).includes('href="' + name + '"') && read(page).includes(title));
  }
}
for (const name of ["LICENSE", "NOTICE", "NOTICES.txt"]) {
  assert.equal(skillFiles.find(f => f.path === "preshare/" + name)?.text, read(name));
}
console.log("License check passed:", expected);
