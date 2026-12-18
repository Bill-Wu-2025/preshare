// D1-D3

import { basename, segments, skipReason, isReferenceText, isTestSource } from "../engine/classify.js";

const DATABASE_SIGNALS = [
  { re: /@supabase\/supabase-js/, name: "Supabase" },
  { re: /firebase\/firestore/, name: "Cloud Firestore" },
  { re: /firebase\/database/, name: "Firebase Realtime Database" },
  { re: /@neondatabase\/serverless/, name: "Neon" },
  { re: /@vercel\/postgres/, name: "Vercel Postgres" },
  { re: /drizzle-orm/, name: "Drizzle" },
  { re: /@prisma\/client/, name: "Prisma" },
  { re: /better-sqlite3/, name: "SQLite" },
  { re: /(?:from|require\()\s*["']sqlite3["']/, name: "SQLite" },
  { re: /(?:from|require\()\s*["']mongoose["']/, name: "MongoDB" },
  { re: /(?:from|require\()\s*["']mongodb["']/, name: "MongoDB" },
  { re: /(?:from|require\()\s*["']postgres["']/, name: "Postgres" },
  { re: /(?:from|require\()\s*["']pg["']/, name: "Postgres" },
  { re: /\.POSTGRES_URL\b|["']POSTGRES_URL["']|\bPOSTGRES_URL\b(?=\s*(?:[:=,;})\]]|$))/m, name: "Postgres" },
  { re: /\.DATABASE_URL\b|["']DATABASE_URL["']|\bDATABASE_URL\b(?=\s*(?:[:=,;})\]]|$))/m, name: "a database" },
];

const SIGN_IN = [
  /supabase\.auth/,
  /firebase\/auth/,
  /getAuth\s*\(/,
  /signInWith/,
  /onAuthStateChanged/,
  /\bgetSession\b/,
  /getServerSession/,
  /next-auth/,
  /@auth\//,
  /@clerk\//,
  /\blucia\b/,
  /\bpassport\b/,
  /jwt\.verify/,
  /jwtVerify/,
  /requireAuth/,
  /isAuthenticated/,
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

function runtimeFiles(file, ctx) {
  const files = Array.isArray(ctx?.files) && ctx.files.length > 0 ? ctx.files : [file];
  return files.filter(entry => !skipReason(entry) && !isReferenceText(entry.path) && !isTestSource(entry.path));
}

function databaseHit(text) {
  for (const signal of DATABASE_SIGNALS) {
    const match = text.match(signal.re);
    if (match && match.index !== undefined) return { ...signal, index: match.index, preview: match[0] };
  }
  return null;
}

function hasSignIn(text) {
  return SIGN_IN.some((re) => re.test(text));
}

// A project context lives for one scan. Mock sign-in and docs must not suppress
// a real finding. Avoid rescanning every file for each call to the rule.
const databaseSources = new WeakMap();
export function runD1(file, ctx) {
  const key = ctx ?? file;
  if (!databaseSources.has(key)) {
    const files = runtimeFiles(file, ctx);
    const first = files.some(entry => hasSignIn(entry.text ?? ""))
      ? null : files.find(entry => databaseHit(entry.text ?? ""));
    databaseSources.set(key, first?.path);
  }
  if (databaseSources.get(key) !== file.path) return [];
  const hit = databaseHit(file.text ?? "");
  if (!hit) return [];
  return [
    {
      ruleId: "D1",
      severity: "check",
      title: "Check database access",
      path: file.path,
      line: lineAt(file.text ?? "", hit.index),
      preview: hit.preview,
      why: `The project references ${hit.name}. No sign-in code was found. Check access settings if this database is in use.`,
      fixPrompt:
        `Check whether this app uses ${hit.name}. I can't find sign-in code. Don't change anything yet. Tell me: what data the app stores, who can read it and who can write it when someone opens the link while signed out, and whether this app's access setting is only me, anyone with the link, or public.`,
      yourStep: "open the link in a private window while signed out and check access with your own test records.",
      location: locationOf(file),
    },
  ];
}

function ruleFileKind(path) {
  const base = basename(path).toLowerCase();
  if (base === "firestore.rules" || base === "storage.rules") return "firebase";
  if (base === "database.rules.json") return "rtdb";
  return "";
}

export function runD2(file) {
  const kind = ruleFileKind(file.path);
  if (!kind) return [];
  const text = file.text ?? "";
  const patterns =
    kind === "rtdb"
      ? [/"\.(?:read|write)"\s*:\s*true/g]
      : [/allow\s+[a-z, ]+:\s*if\s+true\s*;/g, /allow\s+[a-z, ]+\s*;/g];
  const findings = [];
  const seen = new Set();
  for (const re of patterns) {
    for (const match of text.matchAll(re)) {
      const line = lineAt(text, match.index ?? 0);
      if (seen.has(line)) continue;
      seen.add(line);
      findings.push({
        ruleId: "D2",
        severity: "fix",
        title: "Open Firebase rules",
        path: file.path,
        line,
        preview: match[0].trim(),
        why: "These rules let anyone read or write the database, so a visitor can see or change the data.",
        fixPrompt: `${file.path} lets anyone read or write the database. Change the rules so only signed-in users can read and write their own data, show me the new rules, and don't deploy them until I say so.`,
        yourStep: "",
        location: locationOf(file),
      });
    }
  }
  return findings;
}

function tableName(raw) {
  const cleaned = raw.replaceAll('"', "").replace(/\s+/g, "");
  const parts = cleaned.split(".");
  return (parts[parts.length - 1] ?? cleaned).toLowerCase();
}

function jwtRole(token) {
  try {
    const part = token.split(".")[1] ?? "";
    const pad = part.length % 4 === 0 ? "" : "=".repeat(4 - (part.length % 4));
    const json = atob(part.replaceAll("-", "+").replaceAll("_", "/") + pad);
    return JSON.parse(json).role ?? "";
  } catch {
    return "";
  }
}

export function runD3(file) {
  const parts = segments(file.path);
  const text = file.text ?? "";
  const findings = [];
  const inMigrations = parts.includes("supabase") && parts.includes("migrations") && basename(file.path).toLowerCase().endsWith(".sql");

  if (inMigrations) {
    const created = [];
    const createRe =
      /\bcreate\s+table\s+(?:if\s+not\s+exists\s+)?((?:"[^"]+"|[a-zA-Z_][\w$]*)(?:\s*\.\s*(?:"[^"]+"|[a-zA-Z_][\w$]*))?)/gi;
    for (const match of text.matchAll(createRe)) {
      created.push({ name: tableName(match[1]), index: match.index ?? 0 });
    }
    const protectedNames = new Set();
    const enableRe =
      /\balter\s+table\s+(?:if\s+exists\s+|only\s+)?((?:"[^"]+"|[a-zA-Z_][\w$]*)(?:\s*\.\s*(?:"[^"]+"|[a-zA-Z_][\w$]*))?)\s+enable\s+row\s+level\s+security/gi;
    for (const match of text.matchAll(enableRe)) protectedNames.add(tableName(match[1]));
    const seenTables = new Set();
    for (const table of created) {
      if (protectedNames.has(table.name) || seenTables.has(table.name)) continue;
      seenTables.add(table.name);
      findings.push({
        ruleId: "D3",
        severity: "check",
        title: "Supabase table without row level security",
        path: file.path,
        line: lineAt(text, table.index),
        preview: table.name,
        why: `The table ${table.name} is created without enable row level security, so its policies may not be protecting rows.`,
        fixPrompt:
          "List every Supabase table this app uses. For each one, tell me whether Row Level Security is on and what the policies let signed-out users do. Don't change anything yet.",
        yourStep: "",
        location: locationOf(file),
      });
    }
    const policyRe = /\b(?:using\s*\(\s*true\s*\)|with\s+check\s*\(\s*true\s*\))/gi;
    const seenLines = new Set();
    for (const match of text.matchAll(policyRe)) {
      const line = lineAt(text, match.index ?? 0);
      if (seenLines.has(line)) continue;
      seenLines.add(line);
      findings.push({
        ruleId: "D3",
        severity: "check",
        title: "Supabase policy is open",
        path: file.path,
        line,
        preview: match[0].replace(/\s+/g, " ").trim(),
        why: "This policy uses true, so it grants that action to everyone, including signed-out visitors.",
        fixPrompt:
          "List every Supabase table this app uses. For each one, tell me whether Row Level Security is on and what the policies let signed-out users do. Don't change anything yet.",
        yourStep: "",
        location: locationOf(file),
      });
    }
  }

  if (parts.includes("supabase")) {
    const jwtRe = /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g;
    const seen = new Set();
    for (const match of text.matchAll(jwtRe)) {
      if (jwtRole(match[0]) !== "anon") continue;
      const line = lineAt(text, match.index ?? 0);
      if (seen.has(line)) continue;
      seen.add(line);
      findings.push({
        ruleId: "D3",
        severity: "check",
        title: "Supabase anon token",
        path: file.path,
        line,
        preview: "anon JWT",
        why: "This Supabase JSON Web Token has the anon role, which can read whatever Row Level Security allows signed-out users to read.",
        fixPrompt:
          "List every Supabase table this app uses. For each one, tell me whether Row Level Security is on and what the policies let signed-out users do. Don't change anything yet.",
        yourStep: "",
        location: locationOf(file),
      });
    }
  }

  return findings;
}
