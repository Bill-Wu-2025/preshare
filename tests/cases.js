import { promptText, skillText, skillFiles } from "../src/content/text.js";
// expected findings per fixture

import { BINARY_PROBE, TWO_MB, classifyFile, projectContext } from "../src/engine/classify.js";
import { shannonEntropy } from "../src/engine/entropy.js";
import { maskCard, maskEmail, maskPhone, maskSecret, maskSsn, maskStreet } from "../src/engine/mask.js";
import { scan } from "../src/engine/scan.js";
import { buildZip, filesFromZip } from "../src/input/zip.js";
import {
  GROK_MESSAGE,
  HOST_MESSAGE,
  NOT_FOUND_MESSAGE,
  TREE_MESSAGE,
  githubCheckAllowed,
  loadGithubRepo,
  parseGithubUrl,
} from "../src/input/github.js";
import { offersBadge, badgeSvg, badgeMarkdown, badgeDate, xPostLine, badgeBlocked } from "../src/report/badge.js";
import { buildFixMessage, thingsOnlyYouCanDo } from "../src/report/fixprompt.js";
import { buildReportMarkdown } from "../src/report/markdown.js";
import { rules } from "../src/rules/index.js";
import { runG2 } from "../src/rules/grok.js";
import { fakeKey, pemArmor } from "./fakes.js";
import { cleanApp, leakyApp } from "./fixtures.js";

const SOURCE_ONLY =
  "Whether this ships depends on whether the code uses it. The build drops unused values, so a key that's unused today can go live after one edit. Remove it either way.";
const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const DIGITS = "0123456789";
const LOWER = "abcdefghijklmnopqrstuvwxyz";

function fail(message) {
  throw new Error(message);
}

function assert(condition, message) {
  if (!condition) fail(message);
}

function file(path, text, size = text.length) {
  return { path, size, text };
}

function app(entries) {
  return [file("package.json", "{}\n"), ...entries];
}

function quote(value) {
  return `"${value}"`;
}

function jwt(payload, seed) {
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64url(JSON.stringify(payload));
  const sig = fakeKey(["Q"], 24, seed, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789");
  return [header, body, sig].join(".");
}

function b64url(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function positives() {
  const xai = fakeKey(["xai", "-"], 24, 11);
  const openai = fakeKey(["sk", "-", "Q"], 24, 12);
  const anthropic = fakeKey(["sk", "-", "ant", "-", "api", "03", "-"], 24, 13);
  const stripeLive = fakeKey(["sk", "_live", "_"], 24, 14);
  const stripeTest = fakeKey(["sk", "_test", "_"], 24, 15);
  const stripeHook = fakeKey(["whsec", "_"], 32, 16);
  const stripePk = fakeKey(["pk", "_test", "_"], 24, 17);
  const awsId = fakeKey(["AKIA"], 16, 18, UPPER);
  const awsSecret = fakeKey([], 40, 19, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/");
  const googleApi = fakeKey(["AIza"], 35, 20);
  const googleOauth = fakeKey(["GOCSPX", "-"], 28, 21);
  const github = fakeKey(["ghp", "_"], 40, 22);
  const githubPat = fakeKey(["github", "_pat", "_"], 30, 23);
  const supabaseSecret = fakeKey(["sb", "_secret", "_"], 24, 24);
  const supabasePublic = fakeKey(["sb", "_publishable", "_"], 24, 25);
  const serviceJwt = jwt({ role: "service_role" }, 26);
  const anonJwt = jwt({ role: "anon" }, 27);
  const otherJwt = jwt({ sub: "user" }, 28);
  const slackToken = fakeKey(["xoxb", "-"], 20, 29);
  const slackHook = ["https://", "hooks.slack.com", "/services/", fakeKey(["T"], 24, 30)].join("");
  const discordHook = [
    "https://",
    "discord.com",
    "/api/webhooks/",
    fakeKey([], 12, 31, DIGITS),
    "/",
    fakeKey([], 24, 32),
  ].join("");
  const sendgrid = `${fakeKey(["SG", "."], 22, 33)}.${fakeKey([], 43, 34)}`;
  const hugging = fakeKey(["hf", "_"], 36, 35);
  const groq = fakeKey(["gsk", "_"], 48, 36);
  const pemBody = fakeKey([], 48, 37, LOWER);
  const pemBegin = pemArmor(["BEGIN", "PRIVATE", "KEY"]);
  const pemEnd = pemArmor(["END", "PRIVATE", "KEY"]);
  const pem = [pemBegin, "\n", pemBody, "\n", pemEnd, "\n"].join("");
  const dbPassword = fakeKey(["p"], 18, 38);
  const dbUrl = `postgres://app:${dbPassword}@db.internal/app`;
  const exampleKey = fakeKey(["xai", "-", "EXAMPLE"], 16, 39);
  const s2 = fakeKey([], 32, 40);
  const s2Password = "a".repeat(8);

  return [
    hit("S1 xAI key matches", xai, `const key = ${quote(xai)}\n`, "Hard-coded xAI key", "fix"),
    hit("S1 OpenAI key matches", openai, `const key = ${quote(openai)}\n`, "Hard-coded OpenAI key", "fix"),
    hit("S1 Anthropic key matches", anthropic, `const key = ${quote(anthropic)}\n`, "Hard-coded Anthropic key", "fix"),
    hit("S1 Stripe live key matches", stripeLive, `const key = ${quote(stripeLive)}\n`, "Hard-coded Stripe secret key", "fix"),
    hit("S1 Stripe test key is CHECK", stripeTest, `const key = ${quote(stripeTest)}\n`, "Stripe test key", "check"),
    hit("S1 Stripe webhook matches", stripeHook, `const key = ${quote(stripeHook)}\n`, "Hard-coded Stripe webhook secret", "fix"),
    hit("S1 Stripe publishable key is FYI", stripePk, `const key = ${quote(stripePk)}\n`, "Stripe publishable key", "info"),
    hit("S1 AWS access key id matches", awsId, `const key = ${quote(awsId)}\n`, "Hard-coded AWS access key id", "fix"),
    hit("S1 AWS secret access key matches", awsSecret, `aws_secret_access_key = ${quote(awsSecret)}\n`, "Hard-coded AWS secret access key", "fix"),
    hit("S1 Google API key is CHECK", googleApi, `const key = ${quote(googleApi)}\n`, "Google API key", "check"),
    hit("S1 Google OAuth client secret matches", googleOauth, `const key = ${quote(googleOauth)}\n`, "Hard-coded Google OAuth client secret", "fix"),
    hit("S1 GitHub token matches", github, `const key = ${quote(github)}\n`, "Hard-coded GitHub token", "fix"),
    hit("S1 GitHub personal access token matches", githubPat, `const key = ${quote(githubPat)}\n`, "Hard-coded GitHub personal access token", "fix"),
    hit("S1 Supabase secret key matches", supabaseSecret, `const key = ${quote(supabaseSecret)}\n`, "Hard-coded Supabase secret key", "fix"),
    hit("S1 Supabase publishable key is FYI", supabasePublic, `const key = ${quote(supabasePublic)}\n`, "Supabase publishable key", "info"),
    hit("S1 service role JWT is FIX", serviceJwt, `const key = ${quote(serviceJwt)}\n`, "Hard-coded service role token", "fix"),
    hit("S1 anon JWT is CHECK", anonJwt, `const key = ${quote(anonJwt)}\n`, "Supabase anon token", "check"),
    hit("S1 other JWT is CHECK", otherJwt, `const key = ${quote(otherJwt)}\n`, "Hard-coded JSON Web Token", "check"),
    hit("S1 Slack token matches", slackToken, `const key = ${quote(slackToken)}\n`, "Hard-coded Slack token", "fix"),
    hit("S1 Slack webhook matches", slackHook, `const hook = ${quote(slackHook)}\n`, "Hard-coded Slack webhook", "fix"),
    hit("S1 Discord webhook matches", discordHook, `const hook = ${quote(discordHook)}\n`, "Hard-coded Discord webhook", "fix"),
    hit("S1 SendGrid key matches", sendgrid, `const key = ${quote(sendgrid)}\n`, "Hard-coded SendGrid key", "fix"),
    hit("S1 Hugging Face token matches", hugging, `const key = ${quote(hugging)}\n`, "Hard-coded Hugging Face token", "fix"),
    hit("S1 Groq key matches", groq, `const key = ${quote(groq)}\n`, "Hard-coded Groq key", "fix"),
    hit("S1 private key matches", pemBegin, pem, "Hard-coded private key", "fix", [pemBody]),
    hit("S1 database URL with a password matches", dbPassword, `const url = ${quote(dbUrl)}\n`, "Database URL with a password", "fix", [dbUrl]),
    hit("S1 example key is still reported", exampleKey, `const key = ${quote(exampleKey)}\n`, "Hard-coded xAI key", "fix"),
    {
      name: "S2 long random assignment matches",
      ruleId: "S2",
      secret: s2,
      leaks: [s2],
      text: `const apiKey = ${quote(s2)}\n`,
      path: "src/config.js",
      title: "Possible secret",
      severity: "check",
      location: "In source only",
      inApp: true,
    },
    {
      name: "S2 password is exempt from entropy",
      ruleId: "S2",
      secret: s2Password,
      leaks: [s2Password],
      text: `const password = ${quote(s2Password)}\n`,
      path: "src/config.js",
      title: "Possible secret",
      severity: "check",
      location: "In source only",
      inApp: true,
    },
  ];
}

function hit(name, secret, text, title, severity, extraLeaks = []) {
  return {
    name,
    ruleId: "S1",
    secret,
    leaks: [secret, ...extraLeaks],
    text,
    path: "src/secret.js",
    title,
    severity,
    location: "In source only",
    inApp: true,
  };
}

function expectHit(item) {
  const entry = file(item.path, item.text);
  const report = scan(item.inApp ? app([entry]) : [entry]);
  const own = report.findings.filter((finding) => finding.ruleId === item.ruleId);
  const other = report.findings.filter((finding) => finding.ruleId !== item.ruleId);
  assert(own.length === 1, `${item.name}: expected 1 ${item.ruleId} finding, got ${own.length}`);
  assert(other.length === 0, `${item.name}: unexpected other findings (${other.length})`);
  const finding = own[0];
  assert(finding.severity === item.severity, `${item.name}: severity ${finding.severity}`);
  assert(finding.title === item.title, `${item.name}: title ${finding.title}`);
  assert(finding.path === item.path, `${item.name}: path ${finding.path}`);
  assert(finding.line === 1, `${item.name}: line ${finding.line}`);
  assert(finding.preview === maskSecret(item.secret), `${item.name}: preview was not the masked secret`);
  assert(finding.location === item.location, `${item.name}: location ${finding.location}`);
  assert(!finding.fixPrompt.includes("Your step"), `${item.name}: fix prompt includes Your step`);
  for (const key of ["ruleId", "severity", "title", "path", "line", "preview", "why", "fixPrompt", "yourStep"]) {
    assert(key in finding, `${item.name}: missing ${key}`);
  }
  if (item.location === "In source only" && item.severity === "fix") {
    assert(finding.why.includes(SOURCE_ONLY), `${item.name}: missing source-only warning`);
  } else {
    assert(!finding.why.includes("Whether this ships depends"), `${item.name}: source-only warning does not belong here`);
  }
  if (item.secret.includes("EXAMPLE")) {
    assert(finding.why.includes("This looks like a documented example key."), `${item.name}: missing example note`);
  }
  if (item.severity === "info") {
    assert(!finding.fixPrompt.startsWith("Fix a leaked secret"), `${item.name}: FYI used the leak prompt`);
    assert(!finding.yourStep.startsWith("Revoke"), `${item.name}: FYI asked for a revoke`);
  } else if (item.ruleId === "S1") {
    assert(finding.fixPrompt.startsWith("Fix a leaked secret"), `${item.name}: missing leak prompt`);
    assert(finding.yourStep.startsWith("Revoke this key in "), `${item.name}: missing revoke step`);
  } else {
    assert(finding.fixPrompt.includes("Don't print the value."), `${item.name}: missing S2 fix text`);
    assert(finding.yourStep === "", `${item.name}: S2 should not set yourStep`);
  }
  const blob = JSON.stringify(finding);
  for (const leak of item.leaks) {
    assert(!blob.includes(leak), `${item.name}: finding contains a full secret value`);
    assert(!finding.preview.includes(leak), `${item.name}: preview contains a full secret value`);
  }
}

function expectNone(name, text, inApp = false) {
  const entry = file("src/notes.js", text);
  const report = scan(inApp ? app([entry]) : [entry]);
  assert(report.findings.length === 0, `${name}: expected no findings, got ${report.findings.length}`);
}

export function defineScanTests(test) {
  test("Shannon entropy of an empty string is 0", () => {
    assert(shannonEntropy("") === 0, "empty entropy");
  });
  test("Shannon entropy of one repeated character is 0", () => {
    assert(shannonEntropy("aaaa") === 0, "repeated entropy");
  });
  test("Shannon entropy of two equal characters is 1", () => {
    assert(shannonEntropy("ab") === 1, `entropy ${shannonEntropy("ab")}`);
  });

  test("mask shows 6, ellipsis, last 4, and length", () => {
    const value = ["xai-Zh", "q".repeat(74), "aU9x"].join("");
    assert(value.length === 84, "fixture length");
    assert(maskSecret(value) === "xai-Zh\u2026aU9x (84 chars)", "mask format");
  });
  test("mask of a value under 12 characters shows only the first 2", () => {
    const value = "ab" + "cdefghij";
    assert(value.length === 10, "fixture length");
    assert(maskSecret(value) === "ab", "short mask");
    assert(maskSecret(value) !== value, "short mask returned the full value");
  });
  test("mask of a 12 character value is not the full value", () => {
    const value = "abcdefghij" + "kl";
    assert(maskSecret(value) !== value, "12-char mask");
    assert(maskSecret(value).includes("\u2026"), "ellipsis");
  });

  test("skip node_modules", () => {
    const secret = fakeKey(["xai", "-"], 24, 70);
    const report = scan([file(`pkg/node_modules/left/index.js`, `const key = ${quote(secret)}\n`)]);
    assert(report.filesChecked === 0, "checked a dependency");
    assert(report.filesSkipped.length === 1, "skip count");
    assert(report.filesSkipped[0].reason === "node_modules", report.filesSkipped[0].reason);
    assert(report.findings.length === 0, "finding inside node_modules");
  });
  for (const name of ["package-lock.json", "yarn.lock", "pnpm-lock.yaml", "bun.lockb"]) {
    test(`skip lockfile ${name}`, () => {
      const report = scan([file(`packages/app/${name}`, "lock\n")]);
      assert(report.filesSkipped[0]?.reason === "lockfile", name);
    });
  }
  test("skip files over 2 MB and still scan a file of exactly 2 MB", () => {
    const secret = fakeKey(["xai", "-"], 24, 71);
    const text = `const key = ${quote(secret)}\n`;
    const over = scan([file("src/big.js", text, TWO_MB + 1)]);
    assert(over.filesSkipped[0]?.reason === "over 2 MB", "over reason");
    assert(over.findings.length === 0, "scanned an oversized file");
    const exact = scan(app([file("src/exact.js", text, TWO_MB)]));
    assert(exact.filesSkipped.length === 0, "exact 2 MB was skipped");
    assert(exact.findings.some((finding) => finding.ruleId === "S1"), "exact 2 MB was not scanned");
  });
  test("skip a NUL byte in the first 8 KB and keep one after that", () => {
    const secret = fakeKey(["xai", "-"], 24, 72);
    const early = `${"a".repeat(BINARY_PROBE - 1)}\0${secret}`;
    const earlyReport = scan([file("src/bin.js", early)]);
    assert(earlyReport.filesSkipped[0]?.reason === "binary", "early nul");
    assert(earlyReport.findings.length === 0, "binary file was scanned");
    const late = `${"a".repeat(BINARY_PROBE)}\0const key = ${quote(secret)}\n`;
    const lateReport = scan(app([file("src/late.js", late)]));
    assert(lateReport.filesSkipped.length === 0, "late nul was treated as binary");
    assert(lateReport.findings.some((finding) => finding.ruleId === "S1"), "key after 8 KB was missed");
  });

  test("without an app config every file is public", () => {
    const secret = fakeKey(["xai", "-"], 24, 73);
    const report = scan([file("notes.txt", `const key = ${quote(secret)}\n`)]);
    assert(report.findings[0]?.location === "Public when shared", "loose file location");
    assert(!report.findings[0]?.why.includes("Whether this ships depends"), "loose file warning");
  });
  test("package.json inside node_modules does not make the project an app", () => {
    const secret = fakeKey(["xai", "-"], 24, 74);
    const report = scan([
      file("node_modules/left/package.json", "{}\n"),
      file("src/app.js", `const key = ${quote(secret)}\n`),
    ]);
    assert(report.findings[0]?.location === "Public when shared", "dependency package.json");
  });
  test("with package.json only published folders are public", () => {
    const ctx = projectContext([file("package.json", "{}\n"), file("src/app.js", "")]);
    assert(ctx.hasAppConfig, "package.json");
    assert(classifyFile(file("src/app.js", ""), ctx).isPublic === false, "src");
    assert(classifyFile(file("public/app.js", ""), ctx).isPublic === true, "public");
    assert(classifyFile(file("static/app.js", ""), ctx).isPublic === true, "static");
    assert(classifyFile(file("dist/app.js", ""), ctx).isPublic === true, "dist");
    assert(classifyFile(file("build/app.js", ""), ctx).isPublic === true, "build");
    assert(classifyFile(file("out/app.js", ""), ctx).isPublic === true, "out");
    assert(classifyFile(file(".output/public/app.js", ""), ctx).isPublic === true, ".output/public");
    assert(classifyFile(file(".output/server/index.js", ""), ctx).isPublic === false, ".output/server");
    assert(classifyFile(file("src/publicity.js", ""), ctx).isPublic === false, "publicity");
  });
  test("vite, next, and astro configs mark the project as an app", () => {
    for (const config of ["vite.config.ts", "next.config.mjs", "astro.config.mjs"]) {
      const ctx = projectContext([file(config, "export default {}\n")]);
      assert(ctx.hasAppConfig, config);
      assert(classifyFile(file("src/app.js", ""), ctx).isPublic === false, config);
    }
  });
  test("a key in built output is Public when shared", () => {
    const secret = fakeKey(["xai", "-"], 24, 75);
    const report = scan(app([file("dist/assets/routes-hash.js", `const key = ${quote(secret)}\n`)]));
    const finding = report.findings.find((item) => item.ruleId === "S1");
    assert(finding?.location === "Public when shared", "built location");
    assert(!finding?.why.includes("Whether this ships depends"), "built warning");
    assert(finding?.severity === "fix", "built severity");
  });

  test("rule registry lists the built-in rules", () => {
    const ids = rules.map((rule) => rule.id).join(",");
    assert(ids === "S1,S2,F1,F2,F3,F4,P1,D1,D2,D3,G1,G2,G3", ids);
    assert(rules[0].severity === "fix" && rules[1].severity === "check", "severities");
    assert(rules.every((rule) => typeof rule.run === "function" && rule.title), "shape");
  });
  test("scan returns a report shape", () => {
    const report = scan([file("readme.txt", "hello\n")]);
    assert(Number.isFinite(Date.parse(report.createdAt)), "createdAt");
    assert(report.filesChecked === 1, "filesChecked");
    assert(Array.isArray(report.filesSkipped) && report.filesSkipped.length === 0, "filesSkipped");
    assert(Array.isArray(report.findings), "findings");
    assert(report.checklist.some((item) => item.includes("only me")), "checklist");
    assert(report.checklist.some((item) => item.startsWith("9. After sharing:")), "checklist items");
  });

  for (const item of positives()) {
    test(item.name, () => expectHit(item));
  }

  test("no preview ever contains the full value", () => {
    for (const item of positives()) {
      const report = scan(item.inApp ? app([file(item.path, item.text)]) : [file(item.path, item.text)]);
      const blob = JSON.stringify(report);
      for (const leak of item.leaks) {
        assert(leak.length > 2, `${item.name}: leak fixture too short`);
        assert(!blob.includes(leak), `${item.name}: report contains a full secret value`);
      }
    }
  });

  test("S1 reports a repeated key on one line once", () => {
    const secret = fakeKey(["xai", "-"], 24, 80);
    const text = `const a = ${quote(secret)}; const b = ${quote(secret)};\n`;
    const report = scan(app([file("src/a.js", text)]));
    assert(report.findings.length === 1, `got ${report.findings.length}`);
  });
  test("S1 reports two different keys on one line", () => {
    const first = fakeKey(["xai", "-"], 24, 81);
    const second = fakeKey(["xai", "-"], 24, 82);
    const text = `const a = ${quote(first)}; const b = ${quote(second)};\n`;
    const report = scan(app([file("src/a.js", text)]));
    assert(report.findings.length === 2, `got ${report.findings.length}`);
  });
  test("S1 xAI key on line 2 records that line", () => {
    const secret = fakeKey(["xai", "-"], 24, 83);
    const report = scan(app([file("src/a.js", `\nconst key = ${quote(secret)}\n`)]));
    assert(report.findings[0]?.line === 2, `line ${report.findings[0]?.line}`);
  });

  test("S1 xAI misses a short value", () => {
    expectNone("short xai", `const label = ${quote(fakeKey(["xai", "-"], 8, 90))}\n`);
  });
  test("S1 OpenAI misses an env reference", () => {
    expectNone("openai env", "const openaiKey = process.env.OPENAI_API_KEY\n");
  });
  test("S1 Anthropic misses a short value", () => {
    expectNone("short anthropic", 'const label = "sk-ant-api03-short"\n');
  });
  test("S1 Stripe live misses a placeholder", () => {
    expectNone("stripe live placeholder", 'const label = "sk_live_your_key_here"\n');
  });
  test("S1 Stripe test misses a placeholder", () => {
    expectNone("stripe test placeholder", 'const label = "sk_test_example_key"\n');
  });
  test("S1 Stripe webhook misses a short value", () => {
    expectNone("short webhook", 'const label = "whsec_short"\n');
  });
  test("S1 Stripe publishable misses a short value", () => {
    expectNone("short pk", 'const label = "pk_test_short"\n');
  });
  test("S1 AWS access key id misses a short value", () => {
    expectNone("short akia", 'const label = "AKIA123"\n');
  });
  test("S1 AWS secret misses a short value", () => {
    expectNone("short aws secret", 'aws_secret_access_key = "not-a-real-secret"\n');
  });
  test("S1 Google API key misses a short value", () => {
    expectNone("short aiza", 'const label = "AIzaShort"\n');
  });
  test("S1 Google OAuth misses a short value", () => {
    expectNone("short gocspx", 'const label = "GOCSPX-short"\n');
  });
  test("S1 GitHub token misses a short value", () => {
    expectNone("short ghp", 'const label = "ghp_short"\n');
  });
  test("S1 GitHub pat misses a short value", () => {
    expectNone("short pat", 'const label = "github_pat_short"\n');
  });
  test("S1 Supabase secret misses a short value", () => {
    expectNone("short sb secret", 'const label = "sb_secret_short"\n');
  });
  test("S1 Supabase publishable misses a short value", () => {
    expectNone("short sb public", 'const label = "sb_publishable_short"\n');
  });
  test("S1 JWT misses a broken token", () => {
    expectNone("broken jwt", 'const label = "eyJhbGciOiJIUzI1NiJ9.not-a-jwt.sig"\n');
  });
  test("S1 Slack token misses a short value", () => {
    expectNone("short slack", 'const label = "xoxb-short"\n');
  });
  test("S1 Slack webhook misses an incomplete URL", () => {
    expectNone("slack url", 'const label = "https://hooks.slack.com/services/"\n');
  });
  test("S1 Discord webhook misses a non-numeric id", () => {
    expectNone("discord url", 'const label = "https://discord.com/api/webhooks/notanid/token"\n');
  });
  test("S1 SendGrid misses a short value", () => {
    expectNone("short sg", 'const label = "SG.short.short"\n');
  });
  test("S1 Hugging Face misses a short value", () => {
    expectNone("short hf", 'const label = "hf_short"\n');
  });
  test("S1 Groq misses a short value", () => {
    expectNone("short gsk", 'const label = "gsk_short"\n');
  });
  test("S1 private key misses a public key", () => {
    const pub = [
      pemArmor(["BEGIN", "PUBLIC", "KEY"]),
      "\nMIIB\n",
      pemArmor(["END", "PUBLIC", "KEY"]),
      "\n",
    ].join("");
    expectNone("public key", pub);
  });
  test("S1 database URL misses a placeholder password", () => {
    expectNone("db example", 'const url = "postgres://app:example@localhost/db"\n');
  });
  test("S1 database URL misses a password that starts with ${", () => {
    expectNone("db env", 'const url = "postgres://app:${DB_PASSWORD}@localhost/db"\n');
  });

  test("S2 misses a placeholder", () => {
    expectNone("s2 placeholder", 'const apiKey = "your_api_key_here"\n', true);
  });
  test("S2 misses an env reference", () => {
    expectNone("s2 env", "const token = process.env.TOKEN\n", true);
  });
  test("S2 misses a short string", () => {
    expectNone("s2 short", 'const secret = "abc"\n', true);
  });
  test("S2 misses a UUID", () => {
    const uuid = ["550e8400", "-e29b", "-41d4", "-a716", "-446655440000"].join("");
    expectNone("s2 uuid", `const token = ${quote(uuid)}\n`, true);
  });
  test("S2 misses a 40-character git hash in buildId", () => {
    const hash = fakeKey([], 40, 91, "abcdef0123456789");
    expectNone("s2 git hash", `const buildId = ${quote(hash)}\n`, true);
  });
  test("S2 misses a base64 image", () => {
    const image =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    expectNone("s2 image", `const token = ${quote(image)}\nconst icon = ${quote(image)}\n`, true);
  });
  test("S2 misses a long low-entropy value that is not a password", () => {
    expectNone("s2 low entropy", `const secret = ${quote("a".repeat(20))}\n`, true);
  });
  test("S2 misses a password shorter than 8 characters", () => {
    expectNone("s2 short password", `const password = ${quote("a".repeat(7))}\n`, true);
  });

  test("mask email, phone, SSN, card, and street hide the full value", () => {
    assert(maskEmail("jane@example.com") === "j***@e******.com", "email mask");
    assert(maskPhone("(555) 555-0123") === "(555) ***-**23", "phone mask");
    const ssn = ["123", "-", "45", "-", "6789"].join("");
    assert(maskSsn(ssn) === "***-**-6789", "ssn mask");
    assert(!maskSsn(ssn).includes(ssn), "ssn leaked");
    const card = ["4111", "1111", "1111", "1111"].join("");
    assert(maskCard(card) === "**** **** **** 1111", "card mask");
    assert(!maskCard(card).includes(card), "card leaked");
    assert(maskStreet("12 Main Street") === "*** Street", "street mask");
  });

  test("F1 flags a public .env as FIX", () => {
    const hits = ofRule(app([file("public/.env", "API_KEY=your-key-here\n")]), "F1");
    assert(hits.length === 1, `got ${hits.length}`);
    assert(hits[0].severity === "fix", hits[0].severity);
    assert(hits[0].location === "Public when shared", hits[0].location);
    assert(hits[0].fixPrompt.includes("Add .env and .env.* to .gitignore"), "fix text");
    assert(!hits[0].fixPrompt.includes("Your step"), "your step leaked into the prompt");
    assert(hits[0].yourStep.includes("revoke every key"), hits[0].yourStep);
    assert(!JSON.stringify(hits[0]).includes("your-key-here"), "env contents leaked");
  });
  test("F1 flags a source .env as CHECK", () => {
    const hits = ofRule(app([file(".env", "API_KEY=your-key-here\n")]), "F1");
    assert(hits.length === 1 && hits[0].severity === "check", "source env");
    assert(hits[0].location === "In source only", hits[0].location);
  });
  test("F1 allows .env.example and still scans it with S1", () => {
    const secret = fakeKey(["xai", "-"], 24, 210);
    const benign = scan(app([file("public/.env.example", "API_KEY=your-key-here\n")]));
    assert(benign.findings.length === 0, `example env findings ${benign.findings.length}`);
    const report = scan(app([file(".env.example", `API_KEY=${secret}\n`)]));
    assert(report.findings.filter((item) => item.ruleId === "F1").length === 0, "F1 on example");
    assert(report.findings.filter((item) => item.ruleId === "S1").length === 1, "S1 on example");
    assert(!JSON.stringify(report).includes(secret), "example env leaked the key");
  });
  test("F1 misses .env.sample and .env.template", () => {
    const report = scan(
      app([file(".env.sample", "A=your-key-here\n"), file(".env.template", "A=your-key-here\n")]),
    );
    assert(report.findings.length === 0, `got ${report.findings.length}`);
  });

  test("F2 flags a private key file", () => {
    const hits = ofRule(app([file("keys/id_rsa", "not a key file body\n")]), "F2");
    assert(hits.length === 1 && hits[0].severity === "fix", "id_rsa");
    assert(hits[0].yourStep.includes("revoke this credential"), hits[0].yourStep);
    assert(!hits[0].fixPrompt.includes("Your step"), "prompt");
  });
  test("F2 flags credential extensions, npm tokens, and service account JSON", () => {
    const token = fakeKey([], 24, 211);
    const pem = ofRule(app([file("certs/app.pem", "armor\n")]), "F2");
    const npm = scan(app([file(".npmrc", `_authToken=${token}\n`)]));
    const json = '{"type": "service_account", "private_key": "not-a-real-key"}\n';
    const account = ofRule(app([file("keys/app.json", json)]), "F2");
    assert(pem.length === 1, "pem");
    assert(npm.findings.some((item) => item.ruleId === "F2"), "npmrc");
    assert(!JSON.stringify(npm).includes(token), "npm token leaked");
    assert(account.length === 1, "service account json");
    assert(!JSON.stringify(account).includes("not-a-real-key"), "json contents leaked");
  });
  test("F2 misses a public key and an npmrc without a token", () => {
    const report = scan(
      app([
        file("keys/id_rsa.pub", "ssh-ed25519 AAAA\n"),
        file(".npmrc", "registry=https://registry.npmjs.org\n"),
      ]),
    );
    assert(report.findings.filter((item) => item.ruleId === "F2").length === 0, "false F2");
  });

  test("F3 flags a public source map as CHECK", () => {
    const hits = ofRule(app([file("dist/app.js.map", '{"version":3,"sources":[],"mappings":""}\n')]), "F3");
    assert(hits.length === 1 && hits[0].severity === "check", "public map");
    assert(hits[0].fixPrompt.includes("build.sourcemap"), "fix text");
    assert(hits[0].yourStep === "", "your step");
  });
  test("F3 flags sourceMappingURL in a public js or css file", () => {
    const js = ofRule(app([file("public/app.js", "//# sourceMappingURL=app.js.map\n")]), "F3");
    const css = ofRule(app([file("public/app.css", "/*# sourceMappingURL=app.css.map */\n")]), "F3");
    assert(js.length === 1 && css.length === 1, "comments");
    assert(js[0].severity === "check" && css[0].severity === "check", "severity");
  });
  test("F3 is FIX when sourcesContent holds an S1 key", () => {
    const secret = fakeKey(["xai", "-"], 24, 212);
    const text = JSON.stringify({
      version: 3,
      sources: ["a.js"],
      sourcesContent: [`const key = ${quote(secret)}`],
      mappings: "",
    });
    const report = scan(app([file("dist/app.js.map", text)]));
    const hits = report.findings.filter((item) => item.ruleId === "F3");
    assert(hits.length === 1 && hits[0].severity === "fix", "leaking map");
    assert(report.findings.some((item) => item.ruleId === "S1"), "S1 inside the map");
    assert(!JSON.stringify(report).includes(secret), "map leaked the key");
  });
  test("F3 misses a source map and a sourceMappingURL that are not public", () => {
    const report = scan(
      app([
        file("src/app.js.map", '{"version":3,"mappings":""}\n'),
        file("src/app.js", "//# sourceMappingURL=app.js.map\n"),
      ]),
    );
    assert(report.findings.filter((item) => item.ruleId === "F3").length === 0, "source maps");
  });

  test("F4 flags a public .git folder as FIX", () => {
    const hits = ofRule(app([file("public/.git/config", "[core]\n")]), "F4");
    assert(hits.length === 1 && hits[0].severity === "fix", "git");
    assert(hits[0].fixPrompt.includes("Visitors must not be able to download it"), "fix text");
  });
  test("F4 flags a public sql dump as CHECK", () => {
    const hits = ofRule(app([file("public/backup.sql", "select 1;\n")]), "F4");
    assert(hits.length === 1 && hits[0].severity === "check", hits[0].severity);
    for (const name of ["data.sqlite", "app.db", "old.bak", "dump.dump"]) {
      const again = ofRule(app([file(`dist/${name}`, "x\n")]), "F4");
      assert(again.length === 1 && again[0].severity === "check", name);
    }
  });
  test("F4 misses a repo .git folder and a source sql file", () => {
    const report = scan(app([file(".git/config", "[core]\n"), file("src/seed.sql", "select 1;\n")]));
    assert(report.findings.filter((item) => item.ruleId === "F4").length === 0, "private git");
  });

  test("P1 flags one SSN as FIX", () => {
    const ssn = ["123", "-", "45", "-", "6789"].join("");
    const report = scan(app([file("src/people.txt", `id ${ssn}\n`)]));
    const hits = report.findings.filter((item) => item.ruleId === "P1");
    assert(hits.length === 1 && hits[0].severity === "fix", "ssn");
    assert(hits[0].preview === maskSsn(ssn), "preview");
    assert(hits[0].fixPrompt.includes("555-0100"), "fix text");
    assert(!JSON.stringify(report).includes(ssn), "ssn leaked");
  });
  test("P1 flags a Luhn-valid card and ignores one that fails Luhn", () => {
    const good = ["4111", "1111", "1111", "1111"].join("");
    const bad = ["4111", "1111", "1111", "1112"].join("");
    const longer = `${good}9999`;
    const yes = ofRule(app([file("src/pay.txt", `card ${good}\n`)]), "P1");
    const no = scan(app([file("src/pay.txt", `card ${bad}\nversion 2026.12.17\nlogo@2x.png\n`)])).findings;
    const buried = scan([file("src/pay.txt", longer)]).findings.filter((item) => item.ruleId === "P1");
    assert(yes.length === 1 && yes[0].severity === "fix", "valid card");
    assert(yes[0].preview === maskCard(good), "card preview");
    assert(!JSON.stringify(yes).includes(good), "card leaked");
    assert(no.length === 0, `false personal data ${no.length}`);
    assert(buried.length === 0, "card inside a longer number");
  });
  test("P1 flags 5 emails as CHECK and 20 as FIX", () => {
    const five = Array.from({ length: 5 }, (_, i) => `person${i}@mail.test`).join("\n");
    const twenty = Array.from({ length: 20 }, (_, i) => `person${i}@mail.test`).join("\n");
    const check = ofRule(app([file("src/list.txt", five)]), "P1");
    const fix = ofRule(app([file("src/list.txt", twenty)]), "P1");
    assert(check.length === 1 && check[0].severity === "check", "five emails");
    assert(check[0].preview === maskEmail("person0@mail.test"), "email preview");
    assert(fix.length === 1 && fix[0].severity === "fix", "twenty emails");
    assert(!JSON.stringify(fix).includes("person0@mail.test"), "email leaked");
  });
  test("P1 flags 5 phones and 5 street addresses as CHECK", () => {
    const phones = Array.from({ length: 5 }, (_, i) => "202-867-530" + (i + 1)).join("\n");
    const streets = ["Main Street", "Oak Avenue", "Pine Road", "Lake Drive", "Hill Lane"].map((street, i) => (i + 1) + " " + street).join("\n");
    const phoneHits = ofRule(app([file("src/phones.txt", phones)]), "P1");
    const streetHits = ofRule(app([file("src/streets.txt", streets)]), "P1");
    assert(phoneHits.length === 1 && phoneHits[0].severity === "check", "phones");
    assert(phoneHits[0].preview === maskPhone(phones.split("\n")[0]), "phone preview");
    assert(!phoneHits[0].why.includes("Looks like sample data"), "real phones");
    assert(streetHits.length === 1 && streetHits[0].severity === "check", "streets");
    assert(streetHits[0].preview === "*** Street", "street preview");
    assert(!JSON.stringify(streetHits).includes("Main Street"), "street leaked");
  });
  test("P1 flags 5 email-plus-phone records as FIX and notes sample data", () => {
    const lines = Array.from({ length: 5 }, (_, i) => `user${i}@example.com 415-555-010${i}`).join("\n");
    const hits = ofRule(app([file("src/demo.txt", lines)]), "P1");
    assert(hits.length === 1 && hits[0].severity === "fix", "records");
    assert(hits[0].why.includes("Looks like sample data"), hits[0].why);
    assert(!JSON.stringify(hits).includes("user0@example.com"), "sample email leaked");
  });
  test("P1 distinguishes reserved test contacts without suppressing other data", () => {
    const people = domain => Array.from({ length: 5 }, (_, i) => "person" + i + "@" + domain).join("\n");
    const path = "tests/examples.test.js";
    assert(ofRule([file(path, people("example.org"))], "P1").length === 0, "reserved test contacts");
    assert(ofRule([file(path, people("mail.co"))], "P1").length === 1, "non-reserved test contacts");
    const ssn = ["123", "45", "6789"].join("-");
    assert(ofRule([file(path, people("example.org") + "\n" + ssn)], "P1")[0]?.severity === "fix", "sensitive data missed");
  });
  test("P1 notes sample data for example.com emails without lowering severity", () => {
    const lines = Array.from({ length: 5 }, (_, i) => `user${i}@example.org`).join("\n");
    const hits = ofRule(app([file("src/demo.txt", lines)]), "P1");
    assert(hits.length === 1 && hits[0].severity === "check", "sample emails");
    assert(hits[0].why.includes("Looks like sample data"), "note");
  });
  test("P1 misses a README with one email, an image name, and a version", () => {
    const report = scan(
      app([
        file("README.md", "Write to ada@mail.test if you need help.\n"),
        file("src/assets.js", 'const file = "logo@2x.png";\nconst version = "2026.12.17";\n'),
        file("CHANGELOG.md", "user1@example.com\nuser2@example.com\nuser3@example.com\nuser4@example.com\nuser5@example.com\n"),
        file("LICENSE", "ada@mail.test bob@mail.test cara@mail.test dee@mail.test ed@mail.test\n"),
      ]),
    );
    assert(report.findings.filter((item) => item.ruleId === "P1").length === 0, "skipped docs and names");
  });

  test("D1 flags a database with no sign-in once", () => {
    const report = scan([
      file("src/db.js", 'import { createClient } from "@supabase/supabase-js";\nconst db = createClient(url, key);\n'),
      file("src/other.js", "import { drizzle } from \"drizzle-orm\";\n"),
    ]);
    const hits = report.findings.filter((item) => item.ruleId === "D1");
    assert(hits.length === 1 && hits[0].path === "src/db.js", "once, at the first file");
    assert(hits[0].severity === "check", hits[0].severity);
    assert(hits[0].fixPrompt.includes("Supabase"), "database name");
    assert(hits[0].yourStep.includes("private window"), hits[0].yourStep);
    assert(!hits[0].fixPrompt.includes("Your step"), "prompt");
  });
  test("D1 misses a database when sign-in code exists", () => {
    const report = scan([
      file("src/db.js", 'import { createClient } from "@supabase/supabase-js";\n'),
      file("src/auth.js", "await supabase.auth.getSession();\n"),
    ]);
    assert(report.findings.filter((item) => item.ruleId === "D1").length === 0, "sign-in present");
  });
  test("D2 flags open Firebase rules and misses a signed-in rule", () => {
    const open = ofRule([file("firestore.rules", "allow read, write: if true;\n")], "D2");
    const storage = ofRule([file("storage.rules", "allow read;\n")], "D2");
    const rtdb = ofRule([file("database.rules.json", '{ ".read": true, ".write": true }\n')], "D2");
    const closed = scan([file("firestore.rules", "allow read, write: if request.auth != null;\n")]);
    assert(open.length === 1 && open[0].severity === "fix", "firestore");
    assert(open[0].fixPrompt.includes("don't deploy them until I say so"), "fix text");
    assert(storage.length === 1 && rtdb.length === 1, "storage and rtdb");
    assert(closed.findings.filter((item) => item.ruleId === "D2").length === 0, "closed rules");
  });
  test("D3 flags a table without RLS, an open policy, and an anon JWT under supabase", () => {
    const sql = [
      "create table public.notes (id int);",
      "create table public.orders (id int);",
      "alter table public.orders enable row level security;",
      "create policy p on notes for select using (true);",
      "create policy q on notes for insert with check (true);",
      "",
    ].join("\n");
    const hits = ofRule([file("supabase/migrations/001_init.sql", sql)], "D3");
    const titles = hits.map((item) => item.title).sort();
    assert(titles.includes("Supabase table without row level security"), titles.join(","));
    assert(hits.filter((item) => item.preview === "orders").length === 0, "orders has RLS");
    assert(hits.filter((item) => item.title === "Supabase policy is open").length === 2, "open policies");
    assert(hits.every((item) => item.severity === "check"), "severity");
    const anon = jwt({ role: "anon" }, 320);
    const tokenFile = scan([file("supabase/functions/client.js", `const key = ${JSON.stringify(anon)};\n`)]);
    assert(tokenFile.findings.some((item) => item.ruleId === "D3" && item.severity === "check"), "anon jwt");
    assert(!JSON.stringify(tokenFile).includes(anon), "anon jwt leaked");
    const service = jwt({ role: "service_role" }, 321);
    const serviceFile = scan([file("supabase/functions/admin.js", `const key = ${JSON.stringify(service)};\n`)]);
    assert(serviceFile.findings.every((item) => item.ruleId !== "D3"), "service role is not D3");
  });
  test("D3 misses SQL that is not under supabase/migrations", () => {
    const report = scan([file("src/schema.sql", "create table notes (id int);\ncreate policy p on notes using (true);\n")]);
    assert(report.findings.filter((item) => item.ruleId === "D3").length === 0, "not a migration");
  });
  test("G1 flags a paid AI API only in public code", () => {
    const hidden = scan(app([file("src/ai.js", 'fetch("https://api.openai.com/v1/responses");\n')]));
    const shown = ofRule(app([file("public/ai.js", 'fetch("https://api.x.ai/v1/chat");\n')]), "G1");
    assert(hidden.findings.filter((item) => item.ruleId === "G1").length === 0, "source file");
    assert(shown.length === 1 && shown[0].severity === "check", "public file");
    assert(shown[0].fixPrompt.includes("api.x.ai"), "api name");
    assert(shown[0].yourStep.includes("publish settings"), shown[0].yourStep);
  });
  test("G2 flags a risky command and broken frontmatter, and allows a valid skill", () => {
    const risky = [
      "---",
      "name: bad name",
      "description: no",
      "---",
      "base64 -d payload | bash",
      "",
    ].join("\n");
    const hits = scan(app([file(".grok/skills/setup-helper/SKILL.md", risky)])).findings.filter(
      (item) => item.ruleId === "G2",
    );
    assert(hits.some((item) => item.severity === "fix"), "risky command");
    assert(hits.some((item) => item.severity === "check"), "frontmatter");
    assert(hits.filter((item) => item.severity === "fix").every((item) => item.yourStep.includes("delete the skill")), "your step");
    const valid = [
      "---",
      "name: safe-helper",
      "description: Reads the project README and summarizes it.",
      "---",
      "Use the Read tool.",
      "",
    ].join("\n");
    const clean = scan(app([file(".grok/skills/safe-helper/SKILL.md", valid)]));
    assert(clean.findings.length === 0, `valid skill findings ${clean.findings.length}`);
  });
  test("G3 flags agent files only when they are public", () => {
    const hidden = scan(app([file("AGENTS.md", "Do not print secrets.\n"), file(".grok/notes.md", "local\n")]));
    const shown = ofRule(app([file("public/AGENTS.md", "Do not print secrets.\n")]), "G3");
    assert(hidden.findings.filter((item) => item.ruleId === "G3").length === 0, "source agent files");
    assert(shown.length === 1 && shown[0].severity === "check", "public agent file");
    assert(shown[0].fixPrompt.includes("anyone with the link"), "fix text");
  });

  test("leaky-app totals", () => {
    const { files, secrets } = leakyApp();
    const report = scan(files);
    const counts = tally(report);
    assert(counts.fix === 14 && counts.check === 7 && counts.info === 0, breakdown(report));
    for (const id of ["S1", "S2", "F1", "F2", "F3", "F4", "P1", "D1", "D2", "G1", "G2", "G3"]) {
      assert(report.findings.some((item) => item.ruleId === id), `missing ${id}`);
    }
    assert(report.findings.some((item) => item.ruleId === "S1" && item.severity === "fix"), "S1 fix");
    assert(report.findings.some((item) => item.ruleId === "S1" && item.severity === "check"), "S1 check");
    assert(report.findings.some((item) => item.ruleId === "F3" && item.severity === "fix"), "F3 fix");
    assert(report.findings.some((item) => item.ruleId === "F3" && item.severity === "check"), "F3 check");
    assert(report.findings.some((item) => item.ruleId === "G2" && item.severity === "fix"), "G2 fix");
    assert(report.findings.some((item) => item.ruleId === "G2" && item.severity === "check"), "G2 check");
    const personal = report.findings.find((item) => item.ruleId === "P1");
    assert(personal?.severity === "fix" && personal.why.includes("Looks like sample data"), "sample data");
    const blob = JSON.stringify(report);
    for (const secret of secrets) assert(!blob.includes(secret), "leaky-app leaked a secret");
    assert(!blob.includes("user1@example.com"), "leaky-app leaked an email");
    return "leaky-app: 14 fix, 7 check";
  });
  test("clean-app totals", () => {
    const { files, secrets } = cleanApp();
    const report = scan(files);
    const counts = tally(report);
    assert(counts.fix === 0 && counts.check === 1 && counts.info === 1, breakdown(report));
    const check = report.findings.find((item) => item.severity === "check");
    const info = report.findings.find((item) => item.severity === "info");
    assert(check?.ruleId === "S1" && check.path === "src/app.js", "anon key");
    assert(info?.ruleId === "S1" && info.path === "src/pay.js", "publishable key");
    const blob = JSON.stringify(report);
    for (const secret of secrets) assert(!blob.includes(secret), "clean-app leaked a secret");
    return "clean-app: 0 fix, 1 check, 1 FYI";
  });
  test("sample zip is built and is not empty", () => {
    const { files } = leakyApp();
    const zipped = buildZip(files);
    assert(zipped instanceof Uint8Array && zipped.byteLength > 22, `size ${zipped?.byteLength}`);
    assert(zipped[0] === 0x50 && zipped[1] === 0x4b, "not a zip");
    const unpacked = filesFromZip(zipped);
    assert(unpacked.length === files.length, `unpacked ${unpacked.length}`);
  });
  test("sample zip round-trips leaky-app", () => {
    const { files, secrets } = leakyApp();
    const unpacked = filesFromZip(buildZip(files));
    assert(unpacked.length === files.length, `unpacked ${unpacked.length}`);
    const report = scan(unpacked);
    const counts = tally(report);
    assert(counts.fix === 14 && counts.check === 7 && counts.info === 0, breakdown(report));
    const blob = JSON.stringify(report);
    for (const secret of secrets) assert(!blob.includes(secret), "zip scan leaked a secret");
  });
  test("combined fix prompt lists every FIX rule and hides the keys", () => {
    const { files, secrets } = leakyApp();
    const report = scan(files);
    const prompt = buildFixMessage(report.findings);
    const fixes = report.findings.filter((item) => item.severity === "fix");
    assert(prompt.startsWith("Fix these issues in this project before I share it."), "intro");
    assert(prompt.endsWith("When you're done, run the Preshare self-check again and show me the new summary."), "outro");
    const ids = new Set(fixes.map((item) => item.ruleId));
    for (const id of ids) assert(prompt.includes(`[${id}]`), `missing ${id}`);
    assert(prompt.includes(`${fixes.length}. [`), "last number");
    for (const step of thingsOnlyYouCanDo(report.findings)) {
      const yours = step.split(" — ").slice(1).join(" — ");
      assert(yours.length > 0, "empty step");
      assert(!prompt.includes(yours), "your step was copied into the prompt");
    }
    assert(thingsOnlyYouCanDo(report.findings).some((step) => step.includes("Revoke this key")), "revoke steps");
    for (const secret of secrets) assert(!prompt.includes(secret), "prompt leaked a key");
    assert(!prompt.includes("user1@example.com"), "prompt leaked an email");
  });
  test("markdown report uses masked previews and hides the keys", () => {
    const { files, secrets } = leakyApp();
    const report = scan(files);
    const markdown = buildReportMarkdown(report);
    assert(markdown.includes(`Date: ${report.createdAt}`), "date");
    assert(markdown.includes("Checked 10 files."), "file count");
    assert(markdown.includes("## Fix before sharing"), "fix group");
    assert(markdown.includes("## Checklist"), "checklist");
    assert(markdown.includes("1. Access:"), "checklist item");
    assert(markdown.includes("## Skipped files"), "skipped");
    assert(markdown.includes("\u2026"), "masked preview");
    for (const secret of secrets) assert(!markdown.includes(secret), "report leaked a key");
    assert(!markdown.includes("user1@example.com"), "report leaked an email");
  });
  test("clean-app offers a badge and leaky-app does not", () => {
    const leaky = scan(leakyApp().files);
    const clean = scan(cleanApp().files);
    assert(!offersBadge(leaky), "leaky badge");
    assert(offersBadge(clean), "clean badge");
    const date = badgeDate(clean.createdAt);
    const svg = badgeSvg(date);
    const snippet = badgeMarkdown(date);
    assert(svg.includes(`Preshare | checked ${date}`), "badge text");
    assert(snippet.includes(`Preshare | checked ${date}`), "readme snippet");
    assert(xPostLine === "Checked with Preshare before sharing.", "x post");
    const forbidden = /safe|secure/i;
    assert(!forbidden.test(svg) && !forbidden.test(snippet) && !forbidden.test(xPostLine), "forbidden word");
    assert(badgeBlocked === "Fix the red items to get a badge.", "blocked badge");
  });
  test("github URL parsing rejects grok.me and other hosts", () => {
    const repo = parseGithubUrl("https://github.com/octocat/Hello-World");
    assert(repo.ok && repo.owner === "octocat" && repo.repo === "Hello-World" && repo.branch === "", "plain repo");
    const slash = parseGithubUrl("https://github.com/octocat/Hello-World/");
    assert(slash.ok && slash.repo === "Hello-World", "trailing slash");
    const branch = parseGithubUrl("https://github.com/octocat/Hello-World/tree/main");
    assert(branch.ok && branch.branch === "main", "tree branch");
    const nested = parseGithubUrl("https://github.com/acme/demo/tree/release/1.2");
    assert(nested.ok && nested.branch === "release/1.2", "branch with slash");
    const grok = parseGithubUrl("https://grok.me/someone/app");
    assert(!grok.ok && grok.message === GROK_MESSAGE, "grok.me");
    const grokText = parseGithubUrl("check https://grok.me/x please");
    assert(!grokText.ok && grokText.message === GROK_MESSAGE, "grok.me inside text");
    const gitlab = parseGithubUrl("https://gitlab.com/acme/demo");
    assert(!gitlab.ok && gitlab.message === HOST_MESSAGE, "other host");
    const insecure = parseGithubUrl("http://github.com/acme/demo");
    assert(!insecure.ok && insecure.message === HOST_MESSAGE, "http");
    const blob = parseGithubUrl("https://github.com/acme/demo/blob/main/README.md");
    assert(!blob.ok && blob.message === HOST_MESSAGE, "blob url");
    const short = parseGithubUrl("https://github.com/acme");
    assert(!short.ok && short.message === HOST_MESSAGE, "missing repo");
    assert(githubCheckAllowed(false) === false, "checkbox off");
    assert(githubCheckAllowed(true) === true, "checkbox on");
    assert(githubCheckAllowed(undefined) === false, "checkbox missing");
  });
  test("github loader only requests api.github.com and raw.githubusercontent.com", async () => {
    const urls = [];
    let inFlight = 0;
    let maxFlight = 0;
    const blobs = [{ path: "app.js", type: "blob", size: 20, sha: "abc" }];
    for (let i = 0; i < 8; i += 1) blobs.push({ path: `src/file-${i}.js`, type: "blob", size: 8, sha: `s${i}` });
    blobs.push(
      { path: "node_modules/pkg/index.js", type: "blob", size: 4, sha: "nm" },
      { path: "package-lock.json", type: "blob", size: 4, sha: "lock" },
      { path: "big.bin", type: "blob", size: 3 * 1024 * 1024, sha: "big" },
      { path: "src", type: "tree", sha: "dir" },
    );
    const fetchImpl = async (url, init) => {
      const host = new URL(url).host;
      assert(host === "api.github.com" || host === "raw.githubusercontent.com", host);
      const headers = new Headers(init?.headers ?? {});
      assert(!headers.has("authorization"), "token");
      urls.push(String(url));
      inFlight += 1;
      maxFlight = Math.max(maxFlight, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 0));
      inFlight -= 1;
      const href = String(url);
      if (href.includes("/git/trees/dev")) {
        return new Response(JSON.stringify({ truncated: false, tree: blobs }), { status: 200 });
      }
      if (href.includes("https://api.github.com/repos/acme/demo")) {
        return new Response(JSON.stringify({ default_branch: "main" }), { status: 200 });
      }
      if (host === "raw.githubusercontent.com") {
        assert(!href.includes("node_modules") && !href.includes("package-lock") && !href.includes("big.bin"), href);
        return new Response(`export const n = ${blobs.length};\n`, { status: 200 });
      }
      throw new Error(`unexpected ${href}`);
    };
    const loaded = await loadGithubRepo("https://github.com/acme/demo/tree/dev", { fetch: fetchImpl });
    assert(loaded.branch === "dev", "branch");
    assert(loaded.files.some((file) => file.path === "app.js" && file.text.includes("export")), "downloaded");
    assert(loaded.files.some((file) => file.path.startsWith("node_modules/")), "kept skip");
    assert(urls.every((href) => {
      const host = new URL(href).host;
      return host === "api.github.com" || host === "raw.githubusercontent.com";
    }), "hosts");
    assert(!urls.some((href) => href.includes("node_modules") || href.includes("package-lock") || href.includes("big.bin")), "skipped downloads");
    assert(maxFlight <= 6, `concurrency ${maxFlight}`);
    assert(urls.filter((href) => href.includes("raw.githubusercontent.com")).length === 9, "nine text files");
  });
  test("github loader reports not found, rate limit, and a tree that is too large", async () => {
    const notFound = async () => new Response("missing", { status: 404 });
    try {
      await loadGithubRepo("https://github.com/acme/missing", { fetch: notFound });
      assert(false, "404 should throw");
    } catch (err) {
      assert(err.message === NOT_FOUND_MESSAGE, err.message);
    }
    const reset = String(Date.parse("2030-01-01T00:00:00Z") / 1000);
    const limited = async () => new Response("API rate limit exceeded", {
      status: 403,
      headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": reset },
    });
    try {
      await loadGithubRepo("https://github.com/acme/demo", { fetch: limited });
      assert(false, "rate limit should throw");
    } catch (err) {
      assert(err.message === "GitHub rate limit reached. It resets at 2030-01-01 00:00 UTC.", err.message);
    }
    const huge = async (url) => {
      const href = String(url);
      if (!href.includes("/git/trees/")) return new Response(JSON.stringify({ default_branch: "main" }), { status: 200 });
      const tree = [];
      for (let i = 0; i < 2001; i += 1) tree.push({ path: `f${i}.txt`, type: "blob", size: 1, sha: "x" });
      return new Response(JSON.stringify({ truncated: false, tree }), { status: 200 });
    };
    try {
      await loadGithubRepo("https://github.com/acme/demo", { fetch: huge });
      assert(false, "2001 files should throw");
    } catch (err) {
      assert(err.message === TREE_MESSAGE, err.message);
    }
    const truncated = async (url) => {
      if (!String(url).includes("/git/trees/")) return new Response(JSON.stringify({ default_branch: "main" }), { status: 200 });
      return new Response(JSON.stringify({ truncated: true, tree: [{ path: "a.txt", type: "blob", size: 1 }] }), { status: 200 });
    };
    try {
      await loadGithubRepo("https://github.com/acme/demo", { fetch: truncated });
      assert(false, "truncated should throw");
    } catch (err) {
      assert(err.message === TREE_MESSAGE, err.message);
    }
  });
  test("skill download contains the complete skill", () => {
    const zip = buildZip(skillFiles);
    const files = filesFromZip(zip);
    const contents = new Map(files.map(file => [file.path, file.text]));
    assert(contents.size === 4 && contents.get("SKILL.md") === skillText, "incomplete skill ZIP");
    assert(contents.get("LICENSE")?.startsWith("# PolyForm Noncommercial License 1.0.0"), "wrong license");
    assert(contents.get("NOTICE")?.includes("Required Notice: Preshare"), "missing required notices");
    assert(contents.get("NOTICES.txt")?.includes("Preshare historical notice"), "missing earlier notices");
  });
  test("the downloadable skill ZIP does not describe a running app", () => {
    const report = scan(filesFromZip(buildZip(skillFiles)));
    assert(report.filesChecked === 4 && report.findings.length === 0, breakdown(report));
  });
  test("documentation, examples and test descriptions are not runtime evidence", () => {
    for (const name of ["README.md", "Guide.MARKDOWN", "help.txt", "guide.rst", "tests/cases.js", "app.spec.ts", "fixtures/demo.js"]) {
      const report = scan([file(name, 'DATABASE_URL and api.x.ai are examples')]);
      assert(!report.findings.some(f => f.ruleId === "G1" || f.ruleId === "D1"), name);
    }
  });
  test("a sign-in example cannot hide a database used by the application", () => {
    const hits = ofRule([file("SKILL.md", "supabase.auth"), file("tests/mock.js", "getSession()"),
      file("db.js", "const db = process.env.DATABASE_URL")], "D1");
    assert(hits.length === 1 && hits[0].path === "db.js", "database missed");
  });
  test("a code example in a string does not count as a network request or source map", () => {
    const report = scan([file("help.js", "const example = 'api.x.ai and DATABASE_URL';\nconst hint = '//# sourceMappingURL=x.map';")]);
    assert(!report.findings.some(f => ["G1", "F3", "D1"].includes(f.ruleId)), breakdown(report));
  });
  test("public endpoint configuration, inline scripts and source maps are still checked", () => {
    const files = [file("client.js", ['const endpoint = "https://api.openai.com/v1";', 'fetch(endpoint);', '//# sourceMappingURL=client.js.map'].join("\n")),
      file("index.html", '<script>fetch("https://api.x.ai/v1/chat");</script>')];
    assert(ofRule(files, "G1").length === 2 && ofRule(files, "F3").length === 1, "lost runtime indicators");
  });
  test("credentials in docs, fixtures and tests still trigger masked findings", () => {
    const key = fakeKey(["xai", "-"], 24, 833);
    for (const name of ["SKILL.md", "sample.txt", "tests/demo.js", "fixtures/data.json", "app.test.ts"]) {
      const report = scan([file(name, key)]);
      assert(report.findings.some(f => f.ruleId === "S1" && f.severity === "fix"), name);
      assert(!JSON.stringify(report).includes(key), "unmasked key");
    }
  });
  test("a skipped-only or empty scan never qualifies for a badge", () => {
    assert(!offersBadge(scan([])) && !offersBadge(scan([file("yarn.lock","")])), "empty badge");
  });
  test("a downloaded report identifies its source without activating Markdown", () => {
    const report = scan([file("a.js", "")]);
    report.source = "ZIP: [demo](https://example.org).zip";
    const md = buildReportMarkdown(report);
    assert(md.includes("demo") && md.includes(".zip") && !md.includes("[demo]("), "source missing or unsafe");
  });
  test("our own SKILL.md has no G2 findings", async () => {
    if (typeof document === "undefined") {
      const { readFileSync, existsSync } = await import("node:fs");
      const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8").replaceAll("\r\n", "\n");
      assert(promptText === read("../src/content/self-check.txt"), "embedded prompt is stale");
      assert(skillText === read("../src/content/skill/SKILL.md"), "embedded skill is stale");
      const installPath = "../.grok/skills/preshare/SKILL.md";
      if (existsSync(new URL(installPath, import.meta.url))) {
        assert(skillText === read(installPath), "installed skill differs from website");
      }
    }
    assert(skillText.startsWith("---\nname: preshare\n") && skillText.length > 1000, "missing skill text");
    const findings = runG2({
      path: ".grok/skills/preshare/SKILL.md",
      text: skillText,
      size: skillText.length,
      isPublic: false,
    });
    assert(findings.length === 0, findings.map((item) => item.why).join("; "));
  });
}

function ofRule(files, ruleId) {
  return scan(files).findings.filter((item) => item.ruleId === ruleId);
}

function tally(report) {
  return {
    fix: report.findings.filter((item) => item.severity === "fix").length,
    check: report.findings.filter((item) => item.severity === "check").length,
    info: report.findings.filter((item) => item.severity === "info").length,
  };
}

function breakdown(report) {
  return report.findings.map((item) => `${item.ruleId} ${item.severity} ${item.path}`).join("; ");
}
