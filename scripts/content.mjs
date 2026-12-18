// Sync the portable prompt and skill with the web app. No network or hidden frames.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8").replaceAll("\r\n", "\n");
const prompt = read("../src/content/self-check.txt");
const skill = read("../src/content/skill/SKILL.md");
const legal = ["LICENSE", "NOTICE", "NOTICES.txt"].map(name => ({
  path: "preshare/" + name, text: read("../" + name)
}));
const source = [
  "// Generated with npm run sync:content from self-check.txt and skill/SKILL.md.",
  "export const promptText = " + JSON.stringify(prompt) + ";",
  "export const skillText = " + JSON.stringify(skill) + ";",
  'export const skillFiles = [{path: "preshare/SKILL.md", text: skillText}, ...' + JSON.stringify(legal) + "];",
  "",
].join("\n");
writeFileSync(new URL("../src/content/text.js", import.meta.url), source);
const folder = new URL("../.grok/skills/preshare/", import.meta.url);
mkdirSync(folder, { recursive: true });
writeFileSync(new URL("SKILL.md", folder), skill);
