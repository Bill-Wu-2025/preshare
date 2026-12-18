// F1-F4

import { basename, segments } from "../engine/classify.js";
import { runS1 } from "./secrets.js";

const KEY_EXT = new Set(["pem", "key", "p12", "pfx", "jks", "keystore", "ppk"]);
const PRIVATE_KEY_NAMES = new Set(["id_rsa", "id_dsa", "id_ecdsa", "id_ed25519"]);
const DATA_EXT = [".sql", ".sqlite", ".db", ".bak", ".dump"];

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

function baseFinding(file, extra) {
  return {
    path: file.path,
    location: locationOf(file),
    yourStep: "",
    ...extra,
  };
}

export function runF1(file) {
  const base = basename(file.path).toLowerCase();
  if (base === ".env.example" || base === ".env.sample" || base === ".env.template") return [];
  if (base !== ".env" && !base.startsWith(".env.")) return [];
  const severity = file.isPublic ? "fix" : "check";
  return [
    baseFinding(file, {
      ruleId: "F1",
      severity,
      title: "Env file",
      line: 1,
      preview: base,
      why: file.isPublic
        ? "This env file is in a place that gets published, so its values can ship with the app."
        : "This env file is in the project, and a publish or export can still include it if it is not ignored.",
      fixPrompt:
        `Make sure ${file.path} is never published or exported. Add .env and .env.* to .gitignore, but keep .env.example. ` +
        "Move any value the app needs into this app's Secrets. Don't print the file's contents. Then list what you changed.",
      yourStep: "if this file was ever published or pushed to GitHub, revoke every key in it.",
    }),
  ];
}

function extensionOf(name) {
  const lower = name.toLowerCase();
  const dot = lower.lastIndexOf(".");
  return dot === -1 ? "" : lower.slice(dot + 1);
}

function looksLikeServiceAccount(text) {
  return /"type"\s*:\s*"service_account"/.test(text) && /"private_key"\s*:/.test(text);
}

export function runF2(file) {
  const base = basename(file.path);
  const lower = base.toLowerCase();
  const ext = extensionOf(base);
  const text = file.text ?? "";
  let kind = "";
  if (KEY_EXT.has(ext) && !lower.endsWith(".pub")) kind = "credential file";
  else if (PRIVATE_KEY_NAMES.has(lower)) kind = "private key";
  else if (lower === ".netrc" || lower === ".git-credentials" || lower === ".pgpass") kind = "credential file";
  else if (lower === ".npmrc" && text.includes("_authToken")) kind = "npm token";
  else if (lower === "credentials.json") kind = "credentials file";
  else if (/^client_secret.*\.json$/i.test(base)) kind = "client secret";
  else if (/service-account.*\.json$/i.test(base)) kind = "service account";
  else if (/firebase-adminsdk.*\.json$/i.test(base)) kind = "Firebase admin SDK";
  else if ((lower.endsWith(".json") || text.trimStart().startsWith("{")) && looksLikeServiceAccount(text)) {
    kind = "service account";
  }
  if (!kind) return [];
  const marker = text.search(/"private_key"\s*:/);
  return [
    baseFinding(file, {
      ruleId: "F2",
      severity: "fix",
      title: "Credential file",
      line: marker >= 0 ? lineAt(text, marker) : 1,
      preview: lower,
      why: `This ${kind} can authenticate someone, so it should not be in the project or the published output.`,
      fixPrompt:
        `Delete ${file.path} from the project and from the published output. Don't copy its contents anywhere or print them. ` +
        "If the app needs it, tell me what it's used for first and wait.",
      yourStep: "revoke this credential with whoever issued it.",
    }),
  ];
}

function sourcesHaveSecret(text) {
  try {
    const data = JSON.parse(text);
    const parts = Array.isArray(data.sourcesContent) ? data.sourcesContent : [];
    for (const part of parts) {
      if (typeof part !== "string" || !part) continue;
      const hits = runS1({ path: "sourcesContent", text: part, isPublic: true });
      if (hits.length > 0) return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function runF3(file) {
  if (!file.isPublic) return [];
  const base = basename(file.path).toLowerCase();
  const text = file.text ?? "";
  if (base.endsWith(".map")) {
    const leaked = sourcesHaveSecret(text);
    return [
      baseFinding(file, {
        ruleId: "F3",
        severity: leaked ? "fix" : "check",
        title: leaked ? "Source map with a secret" : "Source map",
        line: 1,
        preview: base,
        why: leaked
          ? "This published source map includes a hard-coded key in sourcesContent, so the secret ships with the app."
          : "This source map is in a published file, so visitors can read the original source.",
        fixPrompt:
          "Turn off source maps for production builds (for Vite, set build.sourcemap to false), delete any .map files from the published output, remove sourceMappingURL comments from published files, and rebuild. List what you changed.",
      }),
    ];
  }
  if (!base.endsWith(".js") && !base.endsWith(".css")) return [];
  const comment = text.match(/(?<!["'\x60])(?:\/\/[#@]|\/\*[#@])\s*sourceMappingURL\s*=\s*(\S+)/);
  if (!comment || comment.index === undefined) return [];
  return [
    baseFinding(file, {
      ruleId: "F3",
      severity: "check",
      title: "Source map",
      line: lineAt(text, comment.index),
      preview: "sourceMappingURL",
      why: "This published file points at a source map, so visitors can read the original source.",
      fixPrompt:
        "Turn off source maps for production builds (for Vite, set build.sourcemap to false), delete any .map files from the published output, remove sourceMappingURL comments from published files, and rebuild. List what you changed.",
    }),
  ];
}

export function runF4(file) {
  if (!file.isPublic) return [];
  const base = basename(file.path).toLowerCase();
  const git = segments(file.path).includes(".git");
  const dump = DATA_EXT.some((ext) => base.endsWith(ext));
  if (!git && !dump) return [];
  if (git) {
    return [
      baseFinding(file, {
        ruleId: "F4",
        severity: "fix",
        title: "Published git folder",
        line: 1,
        preview: ".git",
        why: "A .git folder in the published output lets visitors download the repository history.",
        fixPrompt: `Remove ${file.path} from what gets published. Visitors must not be able to download it. List what you changed.`,
      }),
    ];
  }
  return [
    baseFinding(file, {
      ruleId: "F4",
      severity: "check",
      title: "Published data file",
      line: 1,
      preview: base,
      why: "This database or dump file is in the published output, so visitors may be able to download it.",
      fixPrompt: `Remove ${file.path} from what gets published. Visitors must not be able to download it. List what you changed.`,
    }),
  ];
}
