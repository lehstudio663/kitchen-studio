import { mkdirSync, writeFileSync } from 'node:fs';
import { checkProject, runReports } from '../src/core/checks';
import { formatIssue } from '../src/i18n/messages';
import { sampleKitchen } from '../src/model/sample';
import { planSvg } from '../src/render2d/planSvg';

const p = sampleKitchen();
mkdirSync('out', { recursive: true });
writeFileSync('out/plan.svg', planSvg(p));

console.log('Run reports:');
for (const r of runReports(p)) {
  console.log(`  wall ${r.wall + 1} ${r.layer}: used ${r.used} / available ${r.available} (free ${r.free}, overrun ${r.overrun})`);
}
const issues = checkProject(p);
console.log(issues.length ? 'Issues:' : 'No issues.');
for (const i of issues) console.log(`  [${i.severity}] ${formatIssue(i, 'en')}`);
console.log('Wrote out/plan.svg');
