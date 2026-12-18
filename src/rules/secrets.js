// S1, S2

import { shannonEntropy } from "../engine/entropy.js";
import { maskSecret } from "../engine/mask.js";

const PLACEHOLDER =
  /(?:your|example|sample|dummy|placeholder|changeme|xxxx|\*{4}|<[^>]*>|\$\{|process\.env|import\.meta\.env)/i;
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SECRET_NAME =
  /(?:api[_-]?key|apikey|secret|token|passw(?:or)?d|auth|bearer|private[_-]?key|access[_-]?key|client[_-]?secret)/i;
const SOURCE_ONLY_WHY =
  "Whether this ships depends on whether the code uses it. The build drops unused values, so a key that's unused today can go live after one edit. Remove it either way.";

const CONSOLES = {
  xai: "xAI Console > API Keys",
  openai: "OpenAI Platform > API keys",
  anthropic: "Anthropic Console",
  stripe: "Stripe Dashboard > Developers > API keys",
  aws: "AWS IAM",
  google: "Google Cloud Console > Credentials",
  github: "GitHub Settings > Developer settings",
  supabase: "Supabase project > Settings > API",
  slack: "Slack app settings",
  discord: "Discord channel settings > Integrations",
  sendgrid: "SendGrid > API Keys",
  huggingface: "Hugging Face > Access Tokens",
  groq: "Groq Console",
  privateKey: "the provider that issued this key",
  database: "the database provider",
};

function lineAt(text, index) {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

function matchAll(re, text) {
  const flags = re.flags.includes("g") ? re.flags : `${re.flags}g`;
  return [...text.matchAll(new RegExp(re.source, flags))];
}

function imageSpans(text) {
  const spans = [];
  const re = /data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+/g;
  for (const match of text.matchAll(re)) {
    spans.push([match.index, match.index + match[0].length]);
  }
  return spans;
}

function insideSpan(index, spans) {
  return spans.some(([start, end]) => index >= start && index < end);
}

function prefixOf(value) {
  return value.length < 12 ? value.slice(0, 2) : value.slice(0, 6);
}

function locationOf(file) {
  return file.isPublic ? "Public when shared" : "In source only";
}

function leakedPrompt({ path, line, provider, kind, prefix }) {
  return (
    `Fix a leaked secret in this project. In ${path} at line ${line} there is a hard-coded ${provider} ${kind} that starts with ${prefix}. Do these steps and nothing else:\n` +
    "1. Remove the value from every file in the project, including config, test and built files.\n" +
    "2. If the app needs it, store it in this app's Secrets and use it only in server-side code. If this app has no server-side code, stop and tell me instead of moving the key somewhere else in browser code.\n" +
    "3. Never print the value in chat.\n" +
    `4. When you're done, list the files you changed and confirm that a search for "${prefix}" finds nothing.`
  );
}

function revokeStep(consoleName) {
  return `Revoke this key in ${consoleName} and create a new one. Deleting it from the code isn't enough, because anyone who opened the link may already have it.`;
}

function infoPrompt({ path, line, provider, kind, prefix }) {
  return `In ${path} at line ${line} there is a ${provider} ${kind} that starts with ${prefix}. This kind of key is public by design. Confirm it is the publishable key and not a secret. If it is a secret, remove it from the project. Don't print the value.`;
}

function decodeB64Url(part) {
  const pad = part.length % 4 === 0 ? "" : "=".repeat(4 - (part.length % 4));
  const b64 = part.replaceAll("-", "+").replaceAll("_", "/") + pad;
  return atob(b64);
}

function jwtInfo(token) {
  const fallback = {
    severity: "check",
    title: "Hard-coded JSON Web Token",
    provider: "Supabase",
    kind: "token",
    console: CONSOLES.supabase,
    why: "This JSON Web Token is hard-coded, and code alone cannot tell whether it grants privileged access.",
  };
  try {
    const payload = JSON.parse(decodeB64Url(token.split(".")[1] ?? ""));
    if (payload.role === "service_role") {
      return {
        severity: "fix",
        title: "Hard-coded service role token",
        provider: "Supabase",
        kind: "token",
        console: CONSOLES.supabase,
        why: "This JSON Web Token has the service_role role, which bypasses Row Level Security.",
      };
    }
    if (payload.role === "anon") {
      return {
        severity: "check",
        title: "Supabase anon token",
        provider: "Supabase",
        kind: "token",
        console: CONSOLES.supabase,
        why: "This JSON Web Token has the anon role, which is meant for browsers only when Row Level Security is on.",
      };
    }
    return fallback;
  } catch {
    return fallback;
  }
}

const PATTERNS = [
  {
    re: /\bxai-[A-Za-z0-9]{20,}/,
    severity: "fix",
    title: "Hard-coded xAI key",
    provider: "xAI",
    kind: "key",
    console: CONSOLES.xai,
    why: "This is a hard-coded xAI API key, so anyone who can read this file can call the API as you.",
  },
  {
    re: /\bsk-(?!ant-)(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{20,}/,
    severity: "fix",
    title: "Hard-coded OpenAI key",
    provider: "OpenAI",
    kind: "key",
    console: CONSOLES.openai,
    why: "This is a hard-coded OpenAI API key, so anyone who can read this file can spend your OpenAI account.",
  },
  {
    re: /\bsk-ant-(?:api|admin)\d{2}-[A-Za-z0-9_-]{20,}/,
    severity: "fix",
    title: "Hard-coded Anthropic key",
    provider: "Anthropic",
    kind: "key",
    console: CONSOLES.anthropic,
    why: "This is a hard-coded Anthropic API key, so anyone who can read this file can spend your Anthropic account.",
  },
  {
    re: /\b[sr]k_live_[A-Za-z0-9]{16,}/,
    severity: "fix",
    title: "Hard-coded Stripe secret key",
    provider: "Stripe",
    kind: "key",
    console: CONSOLES.stripe,
    why: "This is a hard-coded Stripe live secret key, so anyone who can read this file can act on your Stripe account.",
  },
  {
    re: /\b[sr]k_test_[A-Za-z0-9]{16,}/,
    severity: "check",
    title: "Stripe test key",
    provider: "Stripe",
    kind: "key",
    console: CONSOLES.stripe,
    why: "This is a Stripe test key; it does not move live money, but it still opens your test data, so confirm it is not a secret you meant to keep out of the project.",
  },
  {
    re: /\bwhsec_[A-Za-z0-9]{24,}/,
    severity: "fix",
    title: "Hard-coded Stripe webhook secret",
    provider: "Stripe",
    kind: "webhook secret",
    console: CONSOLES.stripe,
    why: "This is a hard-coded Stripe webhook signing secret, so anyone who can read this file can forge webhook events.",
  },
  {
    re: /\bpk_(?:live|test)_[A-Za-z0-9]{16,}/,
    severity: "info",
    title: "Stripe publishable key",
    provider: "Stripe",
    kind: "publishable key",
    console: CONSOLES.stripe,
    why: "This is a Stripe publishable key, which is public by design, but you should confirm it is not a secret key.",
  },
  {
    re: /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/,
    severity: "fix",
    title: "Hard-coded AWS access key id",
    provider: "AWS",
    kind: "key",
    console: CONSOLES.aws,
    why: "This is a hard-coded AWS access key id, which is half of a credential pair.",
  },
  {
    re: /aws_?secret_?access_?key["'\s]*[:=]\s*["']?([A-Za-z0-9/+]{40})/i,
    severity: "fix",
    title: "Hard-coded AWS secret access key",
    provider: "AWS",
    kind: "key",
    console: CONSOLES.aws,
    why: "This is a hard-coded AWS secret access key, so anyone who can read this file can use that AWS account.",
    secret: (match) => match[1],
  },
  {
    re: /\bAIza[0-9A-Za-z_-]{35}/,
    severity: "check",
    title: "Google API key",
    provider: "Google",
    kind: "key",
    console: CONSOLES.google,
    why: "This is a Google API key; Firebase web keys are public by design, but an unrestricted key can still be abused.",
  },
  {
    re: /\bGOCSPX-[A-Za-z0-9_-]{28}/,
    severity: "fix",
    title: "Hard-coded Google OAuth client secret",
    provider: "Google",
    kind: "client secret",
    console: CONSOLES.google,
    why: "This is a hard-coded Google OAuth client secret, so anyone who can read this file can impersonate the OAuth client.",
  },
  {
    re: /\bgh[pousr]_[A-Za-z0-9]{36,}/,
    severity: "fix",
    title: "Hard-coded GitHub token",
    provider: "GitHub",
    kind: "token",
    console: CONSOLES.github,
    why: "This is a hard-coded GitHub token, so anyone who can read this file can act on that GitHub account.",
  },
  {
    re: /\bgithub_pat_[A-Za-z0-9_]{22,}/,
    severity: "fix",
    title: "Hard-coded GitHub personal access token",
    provider: "GitHub",
    kind: "token",
    console: CONSOLES.github,
    why: "This is a hard-coded GitHub personal access token, so anyone who can read this file can act on that GitHub account.",
  },
  {
    re: /\bsb_secret_[A-Za-z0-9_-]{20,}/,
    severity: "fix",
    title: "Hard-coded Supabase secret key",
    provider: "Supabase",
    kind: "key",
    console: CONSOLES.supabase,
    why: "This is a hard-coded Supabase secret key, so anyone who can read this file can bypass Row Level Security.",
  },
  {
    re: /\bsb_publishable_[A-Za-z0-9_-]{20,}/,
    severity: "info",
    title: "Supabase publishable key",
    provider: "Supabase",
    kind: "publishable key",
    console: CONSOLES.supabase,
    why: "This is a Supabase publishable key, which is public by design, but you should confirm it is not a secret key.",
  },
  {
    re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
    jwt: true,
  },
  {
    re: /\bxox[abprs]-[A-Za-z0-9-]{10,}/,
    severity: "fix",
    title: "Hard-coded Slack token",
    provider: "Slack",
    kind: "token",
    console: CONSOLES.slack,
    why: "This is a hard-coded Slack token, so anyone who can read this file can use that Slack app.",
  },
  {
    re: /https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9/]+/,
    severity: "fix",
    title: "Hard-coded Slack webhook",
    provider: "Slack",
    kind: "webhook",
    console: CONSOLES.slack,
    why: "This is a hard-coded Slack webhook URL, so anyone who can read this file can post into that channel.",
  },
  {
    re: /https:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[A-Za-z0-9_-]+/,
    severity: "fix",
    title: "Hard-coded Discord webhook",
    provider: "Discord",
    kind: "webhook",
    console: CONSOLES.discord,
    why: "This is a hard-coded Discord webhook URL, so anyone who can read this file can post into that channel.",
  },
  {
    re: /\bSG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}/,
    severity: "fix",
    title: "Hard-coded SendGrid key",
    provider: "SendGrid",
    kind: "key",
    console: CONSOLES.sendgrid,
    why: "This is a hard-coded SendGrid API key, so anyone who can read this file can send mail as you.",
  },
  {
    re: /\bhf_[A-Za-z0-9]{34,}/,
    severity: "fix",
    title: "Hard-coded Hugging Face token",
    provider: "Hugging Face",
    kind: "token",
    console: CONSOLES.huggingface,
    why: "This is a hard-coded Hugging Face access token, so anyone who can read this file can use that account.",
  },
  {
    re: /\bgsk_[A-Za-z0-9]{40,}/,
    severity: "fix",
    title: "Hard-coded Groq key",
    provider: "Groq",
    kind: "key",
    console: CONSOLES.groq,
    why: "This is a hard-coded Groq API key (Groq is a different company from Grok), so anyone who can read this file can spend that account.",
  },
  {
    re: /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/,
    severity: "fix",
    title: "Hard-coded private key",
    provider: "private key",
    kind: "private key",
    console: CONSOLES.privateKey,
    why: "This file contains a private key, so anyone who can read it can authenticate as the key's owner.",
  },
  {
    re: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|rediss?):\/\/([^\s:@/]+):([^\s@/]+)@[^\s/"']+/,
    severity: "fix",
    title: "Database URL with a password",
    provider: "database",
    kind: "database URL",
    console: CONSOLES.database,
    why: "This database URL includes a password, so anyone who can read this file can connect to the database.",
    secret: (match) => match[2],
    skip: (match) => match[2].startsWith("${") || PLACEHOLDER.test(match[2]),
  },
];

function buildWhy(base, value, file, severity) {
  const parts = [base];
  if (value.includes("EXAMPLE")) parts.push("This looks like a documented example key.");
  if (!file.isPublic && severity === "fix") parts.push(SOURCE_ONLY_WHY);
  return parts.join(" ");
}

function makeFinding(file, line, value, meta) {
  const prefix = prefixOf(value);
  const shared = {
    ruleId: "S1",
    severity: meta.severity,
    title: meta.title,
    path: file.path,
    line,
    preview: maskSecret(value),
    why: buildWhy(meta.why, value, file, meta.severity),
    location: locationOf(file),
  };
  if (meta.severity === "info") {
    return {
      ...shared,
      fixPrompt: infoPrompt({ path: file.path, line, provider: meta.provider, kind: meta.kind, prefix }),
      yourStep: "Nothing to revoke if this key is meant to be public.",
    };
  }
  return {
    ...shared,
    fixPrompt: leakedPrompt({ path: file.path, line, provider: meta.provider, kind: meta.kind, prefix }),
    yourStep: revokeStep(meta.console),
  };
}

export function runS1(file) {
  const text = file.text ?? "";
  const spans = imageSpans(text);
  const findings = [];
  const seen = new Set();

  for (const pattern of PATTERNS) {
    for (const match of matchAll(pattern.re, text)) {
      if (insideSpan(match.index, spans)) continue;
      if (pattern.skip?.(match)) continue;
      const value = pattern.secret ? pattern.secret(match) : match[0];
      if (!value) continue;
      const line = lineAt(text, match.index);
      const key = `${line}\0${value}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const meta = pattern.jwt ? { ...jwtInfo(value), jwt: true } : pattern;
      findings.push(makeFinding(file, line, value, meta));
    }
  }

  return findings;
}

function s1Values(file) {
  const values = new Set();
  const text = file.text ?? "";
  const spans = imageSpans(text);
  for (const pattern of PATTERNS) {
    for (const match of matchAll(pattern.re, text)) {
      if (insideSpan(match.index, spans)) continue;
      if (pattern.skip?.(match)) continue;
      const value = pattern.secret ? pattern.secret(match) : match[0];
      if (value) values.add(value);
      values.add(match[0]);
    }
  }
  return values;
}

export function runS2(file) {
  const text = file.text ?? "";
  const known = s1Values(file);
  const findings = [];
  const seen = new Set();
  const lines = text.split("\n");
  let offset = 0;

  for (const line of lines) {
    const lineNo = lineAt(text, offset);
    offset += line.length + 1;
    const assign = line.match(
      /(?:^|[^A-Za-z0-9_-])([A-Za-z0-9_-]+)\s*[:=]\s*["']([^"'\s]+)["']/,
    );
    if (!assign) continue;
    const name = assign[1];
    const value = assign[2];
    if (!SECRET_NAME.test(name)) continue;
    if (PLACEHOLDER.test(value)) continue;
    if (/^data:image\//i.test(value) || value.includes("base64,")) continue;
    if (UUID.test(value)) continue;
    if (known.has(value)) continue;
    const password = /passw(?:or)?d/i.test(name);
    if (password) {
      if (value.length < 8) continue;
    } else if (value.length < 20 || shannonEntropy(value) < 3.5) {
      continue;
    }
    const key = `${lineNo}\0${value}`;
    if (seen.has(key)) continue;
    seen.add(key);
    findings.push({
      ruleId: "S2",
      severity: "check",
      title: "Possible secret",
      path: file.path,
      line: lineNo,
      preview: maskSecret(value),
      why: `The name ${name} is set to a long random-looking value, and code alone cannot tell whether it is a real secret.`,
      fixPrompt:
        `In ${file.path} at line ${lineNo}, ${name} is set to a long random-looking value. Tell me what this value is for. ` +
        "If it's a key, token or password, remove it and follow the same steps as a leaked secret. If it's not secret, change nothing. Don't print the value.",
      yourStep: "",
      location: locationOf(file),
    });
  }

  return findings;
}
