// public GitHub repo

import { TWO_MB, skipReason } from "../engine/classify.js";

export const GITHUB_FILE_LIMIT = 2000;
export const GITHUB_DOWNLOADS = 6;

export const GROK_MESSAGE = "Preshare doesn't open live apps. Check your own project files instead.";
export const HOST_MESSAGE = "Only github.com repos are supported.";
export const NOT_FOUND_MESSAGE = "That repo was not found, or it is private.";
export const TREE_MESSAGE = "That repo's file tree is too large.";

const NAME = /^[A-Za-z0-9_.-]+$/;
const ALLOWED_HOSTS = new Set(["api.github.com", "raw.githubusercontent.com"]);

export class GithubError extends Error {
  constructor(message) {
    super(message);
    this.name = "GithubError";
  }
}

export function githubCheckAllowed(ownProject) {
  return ownProject === true;
}

export function parseGithubUrl(input) {
  const text = String(input ?? "").trim();
  if (text.toLowerCase().includes("grok.me")) return { ok: false, message: GROK_MESSAGE };
  let url;
  try {
    url = new URL(text);
  } catch {
    return { ok: false, message: HOST_MESSAGE };
  }
  if (url.protocol !== "https:" || url.username || url.password || url.hostname !== "github.com") {
    return { ok: false, message: HOST_MESSAGE };
  }
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length < 2) return { ok: false, message: HOST_MESSAGE };
  const owner = decodeURIComponent(parts[0]);
  const repo = decodeURIComponent(parts[1]).replace(/\.git$/, "");
  if (!NAME.test(owner) || !NAME.test(repo) || owner.startsWith(".") || repo.startsWith(".")) {
    return { ok: false, message: HOST_MESSAGE };
  }
  let branch = "";
  if (parts.length > 2) {
    if (parts[2] !== "tree" || parts.length < 4) return { ok: false, message: HOST_MESSAGE };
    branch = parts.slice(3).map(decodeURIComponent).join("/");
    if (!branch || branch.split("/").some((part) => !part || part === "." || part === "..")) {
      return { ok: false, message: HOST_MESSAGE };
    }
  }
  return { ok: true, owner, repo, branch };
}

function rateLimitMessage(resetHeader) {
  const seconds = Number(resetHeader);
  if (!Number.isFinite(seconds) || seconds <= 0) return "GitHub rate limit reached. It resets later.";
  const when = new Date(seconds * 1000).toISOString().slice(0, 16).replace("T", " ");
  return `GitHub rate limit reached. It resets at ${when} UTC.`;
}

function assertGithubHost(url) {
  const host = new URL(url).host;
  if (!ALLOWED_HOSTS.has(host)) throw new GithubError(HOST_MESSAGE);
  return host;
}

async function fail(response) {
  let body = "";
  try {
    body = await response.text();
  } catch {
    body = "";
  }
  const remaining = response.headers.get("x-ratelimit-remaining");
  if (response.status === 429 || remaining === "0" || /rate limit/i.test(body)) {
    throw new GithubError(rateLimitMessage(response.headers.get("x-ratelimit-reset")));
  }
  if (response.status === 404 || response.status === 401 || response.status === 403) {
    throw new GithubError(NOT_FOUND_MESSAGE);
  }
  throw new GithubError("Could not read that GitHub repo.");
}

async function githubFetch(fetchImpl, url) {
  assertGithubHost(url);
  let response;
  try {
    response = await fetchImpl(url);
  } catch (err) {
    if (err instanceof GithubError) throw err;
    throw new GithubError("Could not reach GitHub.");
  }
  if (response.url) assertGithubHost(response.url);
  if (!response.ok) await fail(response);
  return response;
}

async function pool(items, limit, worker) {
  const out = new Array(items.length);
  let cursor = 0;
  async function run() {
    for (;;) {
      const index = cursor;
      cursor += 1;
      if (index >= items.length) return;
      out[index] = await worker(items[index], index);
    }
  }
  const count = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: count }, () => run()));
  return out;
}

function rawUrl(owner, repo, ref, path) {
  const encodedRef = encodeURIComponent(ref).replaceAll("%2F", "/");
  const encodedPath = path.split("/").map((part) => encodeURIComponent(part)).join("/");
  return `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodedRef}/${encodedPath}`;
}

export async function loadGithubRepo(input, options = {}) {
  const parsed = parseGithubUrl(input);
  if (!parsed.ok) throw new GithubError(parsed.message);
  const request = options.fetch ?? globalThis.fetch;
  const fetchImpl = url => request(url, { signal: options.signal });
  const onProgress = options.onProgress ?? (() => {});
  const repoUrl = `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`;
  const repoResponse = await githubFetch(fetchImpl, repoUrl);
  const repo = await repoResponse.json();
  const branch = parsed.branch || repo.default_branch;
  if (!branch || typeof branch !== "string") throw new GithubError("Could not read that GitHub repo.");
  const treeUrl = `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`;
  const treeResponse = await githubFetch(fetchImpl, treeUrl);
  const tree = await treeResponse.json();
  const entries = Array.isArray(tree.tree) ? tree.tree : [];
  const blobs = entries.filter((entry) => entry && entry.type === "blob" && entry.path);
  if (tree.truncated || blobs.length > GITHUB_FILE_LIMIT) throw new GithubError(TREE_MESSAGE);

  const skipped = [];
  const download = [];
  for (const entry of blobs) {
    const size = typeof entry.size === "number" ? entry.size : 0;
    const reason = skipReason({ path: entry.path, size, text: "" });
    if (reason === "node_modules" || reason === "lockfile" || (size > TWO_MB && reason === "over 2 MB")) {
      skipped.push({ path: entry.path, size, text: "" });
      continue;
    }
    download.push(entry);
  }

  let done = 0;
  onProgress({ done, total: download.length });
  const downloaded = await pool(download, GITHUB_DOWNLOADS, async (entry) => {
    const response = await githubFetch(fetchImpl, rawUrl(parsed.owner, parsed.repo, branch, entry.path));
    const bytes = new Uint8Array(await response.arrayBuffer());
    done += 1;
    onProgress({ done, total: download.length });
    return {
      path: entry.path,
      size: bytes.byteLength,
      text: new TextDecoder("utf-8", { fatal: false }).decode(bytes),
    };
  });
  return { owner: parsed.owner, repo: parsed.repo, branch, files: [...downloaded, ...skipped] };
}
