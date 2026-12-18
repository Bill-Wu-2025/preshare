---
name: preshare
description: Checks a web app project before its link is shared, published or exported. Finds hard-coded API keys and tokens (xAI, OpenAI, Anthropic, Stripe, AWS, Google, GitHub, Supabase and more), .env and credential files, source maps, personal data in data files, open Firebase or Supabase rules, AI APIs called from browser code, and risky skill files, then lists the publish settings to confirm by hand. Use before publishing to grok.me, sharing an app link on X, or exporting to GitHub, or when the user says preshare, pre-share check, or asks whether an app is safe to share.
license: PolyForm-Noncommercial-1.0.0
compatibility: Grok Build and other agents that load SKILL.md from .grok/skills, .agents/skills or .claude/skills. Reads project files only. Needs no network access.
metadata:
  version: "0.1.3"
---

# Preshare: check an app before sharing its link

Only check the project you're working in. Never open, fetch or scan a live app URL, including grok.me links.

## License

Preshare 0.1.3 | PolyForm Noncommercial 1.0.0
https://polyformproject.org/licenses/noncommercial/1.0.0
Required Notice: Copyright (c) 2026 Bill-Wu-2025, for project-specific material the maintainer is entitled to license.
Required Notice: Preshare — https://github.com/Bill-Wu-2025/preshare
Scope and prior rights: https://github.com/Bill-Wu-2025/preshare/blob/main/LICENSE_SCOPE.md

## Steps

1. List every file in the project, including hidden files (.env, .git, .grok) and built output (dist, build, out, public, static). Skip node_modules and lockfiles.
2. Decide what is public. If the project has package.json or a vite, next or astro config, files under public/, static/, dist/, build/, out/ and .output/public/ are public. Otherwise every file is public.
3. Read each text file and apply the rules below. Don't change any file.
4. Report in the format below. Mask every secret: the first 6 characters, then …, then the last 4. Never print a full value, even if asked.
5. Ask the five settings questions and wait.
6. Write a numbered fix plan for every FIX item. Apply it only after the user replies "apply fixes". Then run the check again.

Distinguish documentation, examples, and test data from running code. A name in a guide does not prove a service is used. Keep checking documents and tests for actual exposed credentials. Do not treat sample sign-in code as access control.

## Rules

FIX before sharing:
- S1 Hard-coded keys: xai-, sk- and sk-proj- (OpenAI), sk-ant- (Anthropic), sk_live_ rk_live_ whsec_ (Stripe), AKIA ASIA and aws secret access keys, GOCSPX- (Google OAuth), ghp_ gho_ ghu_ ghs_ ghr_ github_pat_ (GitHub), Supabase service_role JWTs and sb_secret_, xox (Slack) and Slack webhooks, Discord webhooks, SG. (SendGrid), hf_ (Hugging Face), gsk_ (Groq), BEGIN ... PRIVATE KEY, database URLs with a password.
- F1 .env files that are public (CHECK if only in source). .env.example is fine without real values.
- F2 Credential files: .pem .key .p12 .pfx .jks .keystore .ppk, id_rsa and similar, service-account or firebase-adminsdk JSON, .npmrc with _authToken, .netrc, .git-credentials, .pgpass.
- F3 Public source maps whose sourcesContent holds an S1 secret.
- F4 A public .git folder.
- P1 Any SSN or Luhn-valid card number, 20+ distinct emails in one file, or 5+ records with an email plus a phone or street address. Note when it looks like sample data.
- D2 Firebase rules that allow anyone to read or write.
- G2 SKILL.md files that pipe a downloaded script straight into a shell, decode base64 straight into a shell, or delete the root or home folder.

CHECK by hand:
- S1 Stripe test keys, Google API keys (AIza), Supabase anon keys and sb_publishable_ keys (FYI).
- S2 Long random-looking values assigned to key, secret, token, password or auth names.
- F3 Other public source maps or sourceMappingURL comments.
- F4 Public .sql .sqlite .db .bak .dump files.
- P1 5+ emails, phones or street addresses in one file.
- D1 A database is used (Supabase, Firebase, Postgres, Prisma, Drizzle, MongoDB, SQLite, DATABASE_URL) and no sign-in code is found. Code can't prove access settings, so never call this FIX.
- D3 Supabase tables without Row Level Security, or policies using (true).
- G1 Public browser code calling api.x.ai or another paid AI API.
- G2 SKILL.md frontmatter that breaks the Agent Skills spec (name: 1-64 chars of a-z, 0-9 and single hyphens, same as its folder; description: 1-1024 chars).
- G3 Public .grok/ folders, AGENTS.md, GROK.md or CLAUDE.md.

## Report format

PRESHARE SELF-CHECK
Summary: X to fix, Y to check by hand, Z FYI. Files read: N.
FIX
- [rule] path:line | masked preview | why it matters
CHECK
- [rule] path:line | masked preview | why it matters
FYI
- ...
Files I couldn't read: ...

## Settings questions (ask, don't guess)

1. Access: only me, anyone with the link, or public?
2. APIs: is any API turned on that the app doesn't use?
3. Secrets: are third-party keys in the app's Secrets rather than in code?
4. Auto-Publish: on desktop, is Auto-Publish on?
5. GitHub: if exported, is the repo private and is .env in .gitignore?

## When fixing

- Never print a secret's full value.
- Keep secrets out of browser code. If the app has no server side for a secret, stop and tell the user.
- After fixing, run the check again and show the new summary.
- End every report with: "Any key that was ever published or pushed must be revoked and replaced in the provider's console. Removing it from the code isn't enough."
