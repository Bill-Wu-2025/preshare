// Masking for secrets and personal data. Never returns a full secret.

const ELLIPSIS = "\u2026";

export function maskSecret(value) {
  const text = String(value ?? "");
  if (text.length === 0) return "";
  if (text.length < 12) return text.slice(0, 2);
  return `${text.slice(0, 6)}${ELLIPSIS}${text.slice(-4)} (${text.length} chars)`;
}

export function maskEmail(value) {
  const text = String(value ?? "");
  const at = text.lastIndexOf("@");
  if (at <= 0) return maskSecret(text);
  const local = text.slice(0, at);
  const domain = text.slice(at + 1);
  const dot = domain.lastIndexOf(".");
  const host = dot === -1 ? domain : domain.slice(0, dot);
  const tld = dot === -1 ? "" : domain.slice(dot + 1);
  return `${local[0] ?? ""}***@${host[0] ?? ""}******.${tld}`;
}

export function maskPhone(value) {
  let digits = String(value ?? "").replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("1")) digits = digits.slice(1);
  const national = digits.length >= 10 ? digits.slice(-10) : digits;
  return `(${national.slice(0, 3)}) ***-**${national.slice(-2)}`;
}

export function maskSsn(value) {
  const digits = String(value ?? "").replace(/\D/g, "");
  return `***-**-${digits.slice(-4)}`;
}

export function maskCard(value) {
  const digits = String(value ?? "").replace(/\D/g, "");
  return `**** **** **** ${digits.slice(-4)}`;
}

export function maskStreet(value) {
  const suffix =
    String(value ?? "").match(
      /\b(Street|Avenue|Boulevard|Road|Drive|Lane|Court|Place|St|Ave|Blvd|Rd|Dr|Ln|Ct|Way|Pl)\b/,
    )?.[1] ?? "St";
  return `*** ${suffix}`;
}
