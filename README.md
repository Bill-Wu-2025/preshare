# Preshare

**Source available for noncommercial use.** The [PolyForm Noncommercial License 1.0.0](LICENSE)
applies to the project materials covered by this release. See [scope and prior rights](LICENSE_SCOPE.md).

**Version 0.1.3** · [Deployment guide](DEPLOY.md) · [Changes](CHANGELOG.md)

Check your Grok Build app before you share the link.

Preshare looks for the things that should never ship in a public app:
API keys, credential files, source maps, personal data, and databases
anyone can open. It tells you what it found, why it matters, and the
exact fix. Then it walks you through the publish settings it can't see.

The web app checks local folders and ZIPs in your browser.
If you choose the GitHub option, your browser requests the public repository
and its files from GitHub. The separate prompt and skill run in the agent
you choose, under that service’s data policies.

## Three ways to use it

### 1. Paste one prompt (fastest)

Open your app's chat in Grok Build, on any device, and paste the
prompt in [self-check.txt](src/content/self-check.txt). Grok reads your project and answers with
a FIX / CHECK / FYI report. No export needed.

### 2. Add the skill

If you use Grok Build in the terminal or desktop app, copy
[the skill folder](.grok/skills/preshare/) into `.grok/skills/` in your project. The web download also includes the applicable notices. Ask:

> Is this safe to share?

It follows the open Agent Skills format, so it also works in other
agents that read SKILL.md.

### 3. Use the page

[Start the local page](#run-it-locally) and select your project folder,
a ZIP you exported from Grok Build, or your own public GitHub repository.
Only open archives you trust. ZIP files are unpacked in memory before scanning.

Each new check clears the previous report, badge and checklist before reading files.
Editing a repository URL also clears its ownership confirmation. A report includes
the selected name and UTC time. Review names and paths before sharing a report.
A badge records a scan with no FIX findings. It is not a safety certification.

## What it checks

FIX    Remove this before you share. Example: an xai- key in app.js.
CHECK  Look at this yourself. Example: a table of emails with no sign-in.
FYI    Worth knowing, not urgent.

Keys: xAI, OpenAI, Anthropic, Stripe, AWS, Google, GitHub,
Supabase service keys, Firebase admin files, and long random strings
that look like secrets. Files: .env, private keys, service account
JSON, source maps. Data: emails, phone numbers and other personal
information in seed files. Databases: tables or rules that let anyone
read or write without signing in.

Every key Preshare shows is masked (first 6 and last 4 characters).

Database and AI-service checks distinguish documentation and test material
from runtime clues. These are heuristics. Credential checks still run on text
in documentation and tests. Check deployment settings and access separately.

## What it does not do

- It does not visit live apps. Check your own project files only.
- It does not prove an app is safe. It catches common mistakes.
- It does not send your files, keys or results to any server.

If you found a key in an app that has already been shared, take the
app down and rotate the key first. Removing it from the code is not
enough once it has been public.

## Run it locally

Use Node.js 20 or later and npm in the directory containing `package.json`.
All runtime code is included. No API keys, database or downloaded packages are required.

```sh
npm run dev
```

Open [Preshare](http://127.0.0.1:8080/) or the
[test runner](http://127.0.0.1:8080/test.html). Stop with Ctrl+C.
The dev command tests and builds the site before serving it. Restart it after editing.

For a fresh production build and local check:

```sh
npm test
npm run build
npm run preview
```

Preview listens on [127.0.0.1:8081](http://127.0.0.1:8081/).
Deploy only the contents of `dist/` over HTTPS. See [DEPLOY.md](DEPLOY.md).
The web app reads its prompt and skill from a bundled module, so it does not
rely on the host serving hidden directories or rendering Markdown.

The sample project and tests contain simulated findings. The two copies of
`SKILL.md` are included intentionally for installation and for the web page.

## Contributing

After changing the prompt, the skill, or the bundled notices,
run `npm run sync:content` to refresh the embedded text and the installable skill.
Run `npm test` and commit the synced files together.

New rules are welcome. Each rule needs a fake example in tests/fixtures.js
and a test. Never commit a real key, even a revoked one.

## License

Use, modification and redistribution are allowed for the purposes listed in
[PolyForm Noncommercial 1.0.0](LICENSE). General commercial use of covered
material requires separate permission. Include the terms or their URL and
the [required notices](NOTICE) when distributing copies.
The [scope](LICENSE_SCOPE.md) explains organizational permissions and earlier
MIT grants. Keep [prior notices](NOTICES.txt) with earlier material.

The ZIP reader uses the unmodified browser module from
[fflate 0.8.4](https://www.npmjs.com/package/fflate/v/0.8.4)
(`esm/browser.js`, bundled as `vendor/fflate.min.js`).
See [its MIT license](vendor/fflate-LICENSE.txt).

Built with Grok Build. Not affiliated with xAI.
