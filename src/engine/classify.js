// public vs source, text vs binary, skip lists, limits

export const TWO_MB = 2 * 1024 * 1024;
export const BINARY_PROBE = 8 * 1024;

const LOCKFILES = new Set([
  "package-lock.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "bun.lockb",
]);

const APP_CONFIGS = new Set([
  "package.json",
  "vite.config.js",
  "vite.config.ts",
  "vite.config.mjs",
  "vite.config.cjs",
  "vite.config.mts",
  "next.config.js",
  "next.config.ts",
  "next.config.mjs",
  "next.config.cjs",
  "next.config.mts",
  "astro.config.js",
  "astro.config.ts",
  "astro.config.mjs",
  "astro.config.cjs",
  "astro.config.mts",
]);

const PUBLIC_DIRS = new Set(["public", "static", "dist", "build", "out"]);

export function basename(path) {
  const parts = String(path).replaceAll("\\", "/").split("/");
  return parts[parts.length - 1] ?? "";
}

export function segments(path) {
  return String(path)
    .replaceAll("\\", "/")
    .split("/")
    .filter((part) => part && part !== ".");
}

// Only for inferring app behavior. Always scan these files for secrets,
// personal data, sensitive files and unsafe skill commands.
export function isTestSource(path) {
  return segments(path.toLowerCase()).some(part => /^(?:tests?|__tests__|__mocks__|fixtures?|__fixtures__|specs?)$/.test(part))
    || /(?:^|[.-])(?:test|spec|fixtures?)\.[cm]?[jt]sx?$/i.test(basename(path));
}

export function isReferenceText(path) {
  return /(?:\.(?:md|markdown|mdown|txt|rst|adoc|map)|^(?:readme|changelog|notice|license))$/i.test(basename(path))
    || /\.(?:example|sample|template)$/i.test(path);
}

export function projectContext(files) {
  const hasAppConfig = files.some((file) => {
    if (segments(file.path ?? "").includes("node_modules")) return false;
    return APP_CONFIGS.has(basename(file.path ?? ""));
  });
  return { hasAppConfig, files };
}

export function isPublicPath(path) {
  const parts = segments(path);
  for (let i = 0; i < parts.length - 1; i += 1) {
    if (PUBLIC_DIRS.has(parts[i])) return true;
    if (parts[i] === ".output" && parts[i + 1] === "public") return true;
  }
  return false;
}

export function skipReason(file) {
  const parts = segments(file.path ?? "");
  if (parts.includes("node_modules")) return "node_modules";
  if (LOCKFILES.has(basename(file.path ?? ""))) return "lockfile";
  const text = typeof file.text === "string" ? file.text : "";
  const size = typeof file.size === "number" ? file.size : text.length;
  if (size > TWO_MB) return "over 2 MB";
  if (text.slice(0, BINARY_PROBE).includes("\0")) return "binary";
  return null;
}

export function classifyFile(file, ctx) {
  const reason = skipReason(file);
  const text = typeof file.text === "string" ? file.text : "";
  if (reason) {
    return { path: file.path, size: file.size, text, skip: true, reason, isPublic: false };
  }
  const isPublic = ctx.hasAppConfig ? isPublicPath(file.path) : true;
  return { path: file.path, size: file.size, text, skip: false, reason: null, isPublic };
}
