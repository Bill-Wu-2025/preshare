// rule registry: id, title, severity, run(file, ctx)

import { runF1, runF2, runF3, runF4 } from "./files.js";
import { runP1 } from "./personal.js";
import { runS1, runS2 } from "./secrets.js";
import { runD1, runD2, runD3 } from "./database.js";
import { runG1, runG2, runG3 } from "./grok.js";

export const rules = [
  {
    id: "S1",
    title: "Known key or credential",
    severity: "fix",
    run: runS1,
  },
  {
    id: "S2",
    title: "Possible secret",
    severity: "check",
    run: runS2,
  },
  {
    id: "F1",
    title: "Env file",
    severity: "fix",
    run: runF1,
  },
  {
    id: "F2",
    title: "Credential file",
    severity: "fix",
    run: runF2,
  },
  {
    id: "F3",
    title: "Source map",
    severity: "check",
    run: runF3,
  },
  {
    id: "F4",
    title: "Git folder or data file",
    severity: "fix",
    run: runF4,
  },
  {
    id: "P1",
    title: "Personal data",
    severity: "fix",
    run: runP1,
  },
  {
    id: "D1",
    title: "Database without sign-in",
    severity: "check",
    run: runD1,
  },
  {
    id: "D2",
    title: "Open Firebase rules",
    severity: "fix",
    run: runD2,
  },
  {
    id: "D3",
    title: "Supabase row level security",
    severity: "check",
    run: runD3,
  },
  {
    id: "G1",
    title: "AI API called from the browser",
    severity: "check",
    run: runG1,
  },
  {
    id: "G2",
    title: "Skill file",
    severity: "fix",
    run: runG2,
  },
  {
    id: "G3",
    title: "Agent file in public",
    severity: "check",
    run: runG3,
  },
];
