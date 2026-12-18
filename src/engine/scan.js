// scan(files) -> Report

import { checklist } from "../content/checklist.js";
import { rules } from "../rules/index.js";
import { classifyFile, projectContext } from "./classify.js";

export function scan(files) {
  const createdAt = new Date().toISOString();
  const ctx = projectContext(files);
  const filesSkipped = [];
  const findings = [];
  let filesChecked = 0;

  for (const file of files) {
    const classified = classifyFile(file, ctx);
    if (classified.skip) {
      filesSkipped.push({ path: classified.path, reason: classified.reason });
      continue;
    }
    filesChecked += 1;
    for (const rule of rules) {
      const found = rule.run(classified, ctx) ?? [];
      for (const finding of found) findings.push(finding);
    }
  }

  return { createdAt, filesChecked, filesSkipped, findings, checklist };
}
