import fs from "node:fs";

const pdfPath = process.argv[2];
if (!pdfPath) {
  console.error("Usage: node scripts/extract-pdf-report.mjs <path-to-assessment.pdf>");
  process.exit(1);
}

const raw = fs.readFileSync(pdfPath, "latin1");
const match = /% ---BEGIN_EMBEDDED_REPORT_JSON---\r?\n([\s\S]*?)\r?\n% ---END_EMBEDDED_REPORT_JSON---/.exec(raw);
if (!match) {
  console.error("No embedded assessment JSON report found in:", pdfPath);
  process.exit(2);
}

const jsonStr = match[1]
  .split(/\r?\n/)
  .map((line) => line.replace(/^% /, ""))
  .join("\n");

const parsed = JSON.parse(jsonStr);
console.log(JSON.stringify(parsed, null, 2));