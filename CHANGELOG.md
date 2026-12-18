# Changelog

## 0.1.3

- Clear reports, badges, actions and checklist state before reading a new input. Ignore superseded work. Show the source and UTC time in reports.
- Separate documentation and test examples from runtime indicators. Keep credential checks active. Withhold badges when no files were checked.
- Run interaction regressions during builds, verify the shipped files and exercise the built application. Preserve the existing license and notices.

## 0.1.2

- Adopt PolyForm Noncommercial 1.0.0 for covered project material. Document prior rights and third-party terms.
- Include license information with the static site, portable prompt and skill. Check it before building.

## 0.1.1

- Serve and deploy the same static site from `dist/`. Include a standalone Node build, Grok preview startup and Vercel configuration.
- Bundle the prompt and skill with the app. Remove hidden frames that could leave the skill empty and the test page waiting for Markdown.
- Check the skill ZIP and text parity. Run the full suite before building.

- Update the bundled fflate browser module from 0.8.2 to 0.8.4 and include its license.
- Document local HTTP startup, skill installation, and network use.

## 0.1.0

- Self-check prompt, skill file, and in-browser checks for keys, files, personal data, databases, and agent skills.
- Folder, zip, and public GitHub repo input. Reports stay in the browser.
- Nothing is uploaded. No cookies, storage, or analytics.
