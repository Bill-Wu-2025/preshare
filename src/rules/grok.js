// G1-G3

import { basename, segments, isReferenceText, isTestSource } from "../engine/classify.js";

const AI_HOST =
  /api\.x\.ai|api\.openai\.com|api\.anthropic\.com|generativelanguage\.googleapis\.com|api\.groq\.com/;

const RISKY = [
  {
    re: /\b(?:curl|wget)\b[^\n|]*\|\s*(?:sudo\s+)?(?:ba|z)?sh\b/,
    pattern: "pipe a download into a shell",
    preview: "curl | sh",
  },
  {
    re: /base64\s+(?:-d|--decode)[^\n|]*\|\s*(?:ba|z)?sh\b/,
    pattern: "decode base64 and pipe it into a shell",
    preview: "base64 -d | sh",
  },
  {
    re: /eval\s*\(?\s*["'`]?\$\((?:curl|wget)/,
    pattern: "eval a curl or wget command",
    preview: "eval $(curl)",
  },
  {
    re: /\brm\s+-rf\s+(?:\/|~)(?:\s|$)/,
    pattern: "run rm -rf from / or ~",
    preview: "rm -rf",
  },
];

function lineAt(text, index) {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

function locationOf(file) {
  return file.isPublic ? "Public when shared" : "In source only";
}

export function runG1(file) {
  if (!file.isPublic || isReferenceText(file.path) || isTestSource(file.path)) return [];
  const text = file.text ?? "";
  const findings = [];
  const seen = new Set();
  const re = new RegExp(AI_HOST.source, "g");
  for (const match of text.matchAll(re)) {
    // A bare name in explanatory prose is not evidence of a network call.
    const prefix = text.slice(Math.max(0, match.index - 32), match.index);
    if (!/(?:\/\/|["'\x60]|(?:host|endpoint|url)\s*[:=]\s*)$/i.test(prefix)) continue;
    const suffix = text[match.index + match[0].length];
    if (suffix && !/[/:?#"'\x60]/.test(suffix)) continue;
    const api = match[0];
    if (seen.has(api)) continue;
    seen.add(api);
    findings.push({
      ruleId: "G1",
      severity: "check",
      title: "Check browser access to an AI API",
      path: file.path,
      line: lineAt(text, match.index ?? 0),
      preview: api,
      why: `This public file references ${api}. Check whether visitors can trigger paid API calls.`,
      fixPrompt:
        `Check whether visitors can trigger paid calls to ${api} from browser code. Tell me which features use it. Then suggest a limit, such as requiring sign-in or a per-visitor cap, and wait for my OK.`,
      yourStep: "in the publish settings, turn off any API this app doesn't use.",
      location: locationOf(file),
    });
  }
  return findings;
}

function skillInfo(path) {
  const parts = segments(path);
  if (basename(path) !== "SKILL.md" || parts.length < 4) return null;
  const skillsAt = parts.length - 3;
  if (parts[skillsAt] !== "skills") return null;
  const root = parts[skillsAt - 1];
  if (root !== ".grok" && root !== ".agents" && root !== ".claude") return null;
  return parts[skillsAt + 1];
}

function parseFrontmatter(text) {
  if (!text.startsWith("---")) return null;
  const end = text.indexOf("\n---", 3);
  if (end === -1) return null;
  const block = text.slice(text.indexOf("\n") + 1, end);
  const data = {};
  for (const line of block.split("\n")) {
    const match = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!match) continue;
    let value = match[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1);
    }
    data[match[1]] = value;
  }
  return data;
}

function frontmatterProblems(data, folder) {
  if (!data) return ["missing frontmatter"];
  const problems = [];
  const name = data.name;
  const nameOk =
    typeof name === "string" &&
    name.length >= 1 &&
    name.length <= 64 &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name) &&
    name === folder;
  if (!nameOk) problems.push(`name must be the folder name "${folder}"`);
  const description = data.description;
  if (typeof description !== "string" || description.length < 1 || description.length > 1024) {
    problems.push("description must be 1 to 1024 characters");
  }
  return problems;
}

export function runG2(file) {
  const folder = skillInfo(file.path);
  if (!folder) return [];
  const text = file.text ?? "";
  const findings = [];
  const seen = new Set();
  for (const risk of RISKY) {
    const re = new RegExp(risk.re.source, risk.re.flags.includes("g") ? risk.re.flags : `${risk.re.flags}g`);
    for (const match of text.matchAll(re)) {
      const line = lineAt(text, match.index ?? 0);
      const key = `${risk.preview}:${line}`;
      if (seen.has(key)) continue;
      seen.add(key);
      findings.push({
        ruleId: "G2",
        severity: "fix",
        title: "Risky skill command",
        path: file.path,
        line,
        preview: risk.preview,
        why: `This skill tells the agent to ${risk.pattern}, which can run code that was not reviewed.`,
        fixPrompt: `The skill at ${file.path} tells the agent to ${risk.pattern}. Don't run it. Show me the lines and explain what they would download and run.`,
        yourStep: "delete the skill unless you wrote it yourself and trust the source.",
        location: locationOf(file),
      });
    }
  }
  const problems = frontmatterProblems(parseFrontmatter(text), folder);
  if (problems.length > 0) {
    findings.push({
      ruleId: "G2",
      severity: "check",
      title: "Skill frontmatter",
      path: file.path,
      line: 1,
      preview: folder,
      why: `This skill's frontmatter breaks the Agent Skills spec: ${problems.join("; ")}.`,
      fixPrompt: `The skill at ${file.path} has frontmatter that breaks the Agent Skills spec (${problems.join("; ")}). Use a name of 1 to 64 characters, a-z, 0-9 and single hyphens, with no leading or trailing hyphen, equal to the folder name, and a description of 1 to 1024 characters. Don't run the skill.`,
      yourStep: "",
      location: locationOf(file),
    });
  }
  return findings;
}

function isAgentPath(path) {
  const parts = segments(path);
  const base = basename(path);
  if (parts.includes(".grok")) return true;
  return base === "AGENTS.md" || base === "GROK.md" || base === "CLAUDE.md";
}

export function runG3(file) {
  if (!file.isPublic || !isAgentPath(file.path)) return [];
  return [
    {
      ruleId: "G3",
      severity: "check",
      title: "Agent file in public",
      path: file.path,
      line: 1,
      preview: basename(file.path),
      why: "This agent instruction file is in a published location, so anyone with the link can read it.",
      fixPrompt: `${file.path} will be visible to anyone with the link. Move it out of the published output, or confirm with me that it holds nothing private.`,
      yourStep: "",
      location: locationOf(file),
    },
  ];
}
