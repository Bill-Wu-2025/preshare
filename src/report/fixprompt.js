// one combined fix prompt for Grok Build

const INTRO =
  "Fix these issues in this project before I share it. Don't print any secret's full value. After each fix, tell me what changed.";
const OUTRO = "When you're done, run the Preshare self-check again and show me the new summary.";

export function buildFixMessage(findings) {
  const fixes = findings.filter((item) => item.severity === "fix");
  const lines = [INTRO, ""];
  fixes.forEach((finding, index) => {
    lines.push(`${index + 1}. [${finding.ruleId}] ${finding.path}:${finding.line}`);
    lines.push(finding.fixPrompt);
    lines.push("");
  });
  lines.push(OUTRO);
  return lines.join("\n");
}

export function thingsOnlyYouCanDo(findings) {
  const seen = new Set();
  const steps = [];
  for (const finding of findings) {
    if (finding.severity !== "fix" || !finding.yourStep) continue;
    const text = `${finding.path}:${finding.line} — ${finding.yourStep}`;
    if (seen.has(text)) continue;
    seen.add(text);
    steps.push(text);
  }
  return steps;
}
