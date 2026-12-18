// P1

import { basename, segments, isTestSource } from "../engine/classify.js";
import { maskCard, maskEmail, maskPhone, maskSsn, maskStreet } from "../engine/mask.js";

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE = /(?:\+1[\s.-]?)?\(?\b[2-9]\d{2}\)?[\s.-]\d{3}[\s.-]\d{4}\b/g;
const STREET =
  /\b\d{1,6}\s+(?:[A-Z][a-z]+\s){1,4}(?:Street|Avenue|Boulevard|Road|Drive|Lane|Court|Place|St|Ave|Blvd|Rd|Dr|Ln|Ct|Way|Pl)\b/g;
const SSN = /\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g;
const CARD = /(?<!\d)\d(?:[ -]?\d){12,18}(?!\d)/g;
const IMAGE_TLD = /^(png|jpe?g|gif|webp|svg|ico|avif|bmp)$/i;
const LOCKFILES = new Set(["package-lock.json", "yarn.lock", "pnpm-lock.yaml", "bun.lockb"]);

function matchAll(re, text) {
  return [...text.matchAll(new RegExp(re.source, re.flags))];
}

function lineAt(text, index) {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

function skipFile(path) {
  const base = basename(path);
  if (/^(readme|changelog|license)/i.test(base)) return true;
  if (LOCKFILES.has(base)) return true;
  if (segments(path).includes("node_modules")) return true;
  return false;
}

function isImageName(email) {
  const domain = email.split("@")[1] ?? "";
  const tld = domain.split(".").pop() ?? "";
  return IMAGE_TLD.test(tld) || /@\d+x\.[a-z0-9]+$/i.test(email);
}

function isNoreply(email) {
  return (email.split("@")[0] ?? "").toLowerCase().startsWith("noreply");
}

function isSampleEmail(email) {
  const domain = (email.split("@")[1] ?? "").toLowerCase();
  if (
    domain === "example.com" ||
    domain === "example.org" ||
    domain === "example.net" ||
    domain.endsWith(".example.com") ||
    domain.endsWith(".example.org") ||
    domain.endsWith(".example.net")
  ) {
    return true;
  }
  return domain.endsWith(".test") || domain.endsWith(".example") || domain.endsWith(".invalid");
}

function nationalDigits(raw) {
  let digits = String(raw).replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("1")) digits = digits.slice(1);
  return digits;
}

function isSamplePhone(raw) {
  const digits = nationalDigits(raw);
  return digits.length === 10 && /55501\d{2}$/.test(digits.slice(-7));
}

function luhn(digits) {
  let sum = 0;
  let alternate = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let n = digits.charCodeAt(i) - 48;
    if (n < 0 || n > 9) return false;
    if (alternate) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alternate = !alternate;
  }
  return sum % 10 === 0;
}

function emailsIn(text) {
  const found = [];
  const seen = new Set();
  for (const match of matchAll(EMAIL, text)) {
    const raw = match[0];
    if (isImageName(raw) || isNoreply(raw)) continue;
    const key = raw.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    found.push({ raw, index: match.index ?? 0 });
  }
  return found;
}

function phonesIn(text) {
  const found = [];
  const seen = new Set();
  for (const match of matchAll(PHONE, text)) {
    const digits = nationalDigits(match[0]);
    if (digits.length < 10 || seen.has(digits)) continue;
    seen.add(digits);
    found.push({ raw: match[0], index: match.index ?? 0, digits });
  }
  return found;
}

function streetsIn(text) {
  const found = [];
  const seen = new Set();
  for (const match of matchAll(STREET, text)) {
    const key = match[0].toLowerCase().replace(/\s+/g, " ");
    if (seen.has(key)) continue;
    seen.add(key);
    found.push({ raw: match[0], index: match.index ?? 0 });
  }
  return found;
}

function ssnsIn(text) {
  const found = [];
  const seen = new Set();
  for (const match of matchAll(SSN, text)) {
    if (seen.has(match[0])) continue;
    seen.add(match[0]);
    found.push({ raw: match[0], index: match.index ?? 0 });
  }
  return found;
}

function cardsIn(text) {
  const found = [];
  const seen = new Set();
  for (const match of matchAll(CARD, text)) {
    const digits = match[0].replace(/\D/g, "");
    if (digits.length < 13 || digits.length > 19 || seen.has(digits) || !luhn(digits)) continue;
    seen.add(digits);
    found.push({ raw: match[0], index: match.index ?? 0, digits });
  }
  return found;
}

function recordCount(text) {
  let count = 0;
  let offset = 0;
  for (const line of text.split("\n")) {
    if (emailsIn(line).length > 0 && (phonesIn(line).length > 0 || streetsIn(line).length > 0)) count += 1;
    offset += line.length + 1;
  }
  return { count, offset };
}

function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many}`;
}

export function runP1(file) {
  if (skipFile(file.path)) return [];
  const text = file.text ?? "";
  const emails = emailsIn(text);
  const phones = phonesIn(text);
  const streets = streetsIn(text);
  const ssns = ssnsIn(text);
  const cards = cardsIn(text);
  const records = recordCount(text).count;

  let severity = null;
  let count = 0;
  let types = "";
  let preview = "";
  let line = 1;
  if (ssns.length > 0) {
    severity = "fix";
    count = ssns.length;
    types = plural(count, "SSN", "SSNs").replace(/^\d+\s/, "");
    preview = maskSsn(ssns[0].raw);
    line = lineAt(text, ssns[0].index);
  } else if (cards.length > 0) {
    severity = "fix";
    count = cards.length;
    types = plural(count, "card number", "card numbers").replace(/^\d+\s/, "");
    preview = maskCard(cards[0].raw);
    line = lineAt(text, cards[0].index);
  } else if (emails.length >= 20) {
    severity = "fix";
    count = emails.length;
    types = "email addresses";
    preview = maskEmail(emails[0].raw);
    line = lineAt(text, emails[0].index);
  } else if (records >= 5) {
    severity = "fix";
    count = records;
    types = plural(count, "record with an email and a phone or street address", "records with an email and a phone or street address").replace(
      /^\d+\s/,
      "",
    );
    preview = maskEmail(emails[0].raw);
    line = lineAt(text, emails[0].index);
  } else if (emails.length >= 5) {
    severity = "check";
    count = emails.length;
    types = "email addresses";
    preview = maskEmail(emails[0].raw);
    line = lineAt(text, emails[0].index);
  } else if (phones.length >= 5) {
    severity = "check";
    count = phones.length;
    types = "phone numbers";
    preview = maskPhone(phones[0].raw);
    line = lineAt(text, phones[0].index);
  } else if (streets.length >= 5) {
    severity = "check";
    count = streets.length;
    types = "street addresses";
    preview = maskStreet(streets[0].raw);
    line = lineAt(text, streets[0].index);
  }
  if (!severity) return [];

  const sample =
    (emails.length > 0 || phones.length > 0) &&
    emails.every((item) => isSampleEmail(item.raw)) &&
    phones.every((item) => isSamplePhone(item.raw));
  // Only reserved example contacts in test source qualify. Never mute a FIX,
  // non-reserved contact, or a finding based on street addresses.
  if (isTestSource(file.path) && severity === "check" && sample && streets.length < 5 && records === 0) return [];
  const why = sample
    ? "This file contains personal data that should not be published with the app. Looks like sample data."
    : "This file contains personal data that should not be published with the app.";

  return [
    {
      ruleId: "P1",
      severity,
      title: "Personal data",
      path: file.path,
      line,
      preview,
      why,
      fixPrompt:
        `${file.path} contains ${count} ${types} that look like real personal data. ` +
        "If this is real data, it should not be in the app's files. Move it into a database that requires sign-in, or remove it. " +
        "If it's demo data, replace it with clearly fake data: names like Test User 1, emails at example.com, phones from 555-0100 to 555-0199. " +
        "Don't print the data back to me. Tell me which option you used and which files changed.",
      yourStep: "",
      location: file.isPublic ? "Public when shared" : "In source only",
    },
  ];
}
