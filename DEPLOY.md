# Deploy Preshare 0.1.2

Use this standalone project as the application root. The root contains
`package.json`, `vercel.json`, `startup.sh`, `index.html`, `src/`, `tests/`,
`scripts/` and `vendor/`. Keep the paths and filenames intact.

## Grok Build

Use a clean project or select this extracted folder as the build root.
Do not nest this app under an old starter that builds a different website.
Keep the platform's own workspace settings separate. This app does not need
the old Vite starter, a database migration or `preshare-server.mjs`.

1. Use Node 20 or newer. Run `npm install --omit=dev --no-audit --no-fund`
   and `npm run build` at the project root. There are no package dependencies.
   The build runs 129 checks, then writes 33 static files to `dist/`.
2. For the Grok workspace preview, run `sh startup.sh` from the root. It
   starts the site on port 8080. For a foreground local preview of the
   production build use `npm run preview` on loopback port 8081.
3. Use the static site preset with build command `npm run build`, output
   directory `dist`, entry point `index.html`. The included Vercel
   configuration specifies this. If the host only accepts a prebuilt site,
   use **the contents of dist** as the web root. Source checkouts must be built first.
4. Open the served site over HTTP locally or HTTPS publicly. Confirm the prompt,
   Skill tab, skill ZIP, file picker and sample project work. The Test runner
   link opens `test.html` and should finish with 129 passed and 0 failed.
   Keep JS files served as JavaScript. Missing paths must return 404, not a
   fallback copy of index.html. A preview frame may restrict downloads.
   Check downloads in a full browser tab.

Include the complete site with LICENSE, NOTICE, LICENSE_SCOPE.md, NOTICES.txt
and vendor/fflate-LICENSE.txt. Confirm the footer and skill identify PolyForm
Noncommercial 1.0.0. The build checks the license files before copying.

## Production boundary

Only serve `dist/`. Never expose the project root, workspace settings,
Git metadata or uploaded archives. Use no server-side credentials, no database
and no build-time environment secrets. The app's optional repository check
contacts GitHub from the browser. Local scans need no remote service.
