/**
 * Measures the machine against modern astronomy and writes docs/accuracy.json,
 * which feeds the README and the chart on the page. Run: npm run audit:sky
 */
import { writeFileSync } from 'node:fs';
import { measure } from './measure.ts';

const report = measure();
writeFileSync(new URL('../docs/accuracy.json', import.meta.url), `${JSON.stringify(report, null, 1)}\n`);
console.log(JSON.stringify(report.eclipses, null, 1));
console.table(report.decades.filter((d) => d.from % 50 === 0));
