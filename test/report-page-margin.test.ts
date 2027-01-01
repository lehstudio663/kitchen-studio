import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { migrateProject } from '../src/model/project';
import { preflight } from '../src/core/preflight';
import { preflightPages } from '../src/export/preflightSheet';

/**
 * The report page's paper margin, held as a number.
 *
 * CI failed the sheet on `preflight__user-kitchen-3000x2400 | content ink 4.00 mm from the edge (needs 8)`: the list of
 * rules was drawn past the foot of a fixed-height page, so the last rows printed on the edge and the rules after them
 * were not printed at all. The page is now paginated and its pad is 10 mm, and this test is what keeps both: every row
 * box inside the pad, and every rule on some page.
 */
const W = 5480, H = 3160, PAD = 200;

const fixtures = ['user-kitchen-4100x3600.kcad.json', 'user-kitchen-3000x2400.kcad.json'];

for (const name of fixtures) {
  test(`report page keeps 10 mm of paper on every side and prints every rule · ${name}`, () => {
    const raw = JSON.parse(readFileSync(`test/fixtures/${name}`, 'utf8'));
    const p = migrateProject(raw.project ?? raw);
    const results = preflight(p);
    const pages = preflightPages(p, results);
    assert.ok(pages.length >= 1);
    const seen = new Set<number>();
    let rowBoxes = 0;
    for (const svg of pages) {
      const box = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg)!;
      assert.equal(Number(box[1]), W);
      assert.equal(Number(box[2]), H, 'every page of the report is the same sheet');
      // The page's own white sheet is a rect at 0,0 the size of the paper: it is the paper, not ink on it.
      const rows = [...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)]
        .filter((m) => Number(m[1]) > 0);
      assert.ok(rows.length > 0, 'a page with no row is a page that carries nothing');
      for (const m of rows) {
        const x = Number(m[1]), y = Number(m[2]), w = Number(m[3]), h = Number(m[4]);
        assert.ok(x >= PAD, `row starts ${x} units in, the pad is ${PAD}`);
        assert.ok(x + w <= W - PAD, `row ends ${W - (x + w)} units from the edge, the pad is ${PAD}`);
        assert.ok(y >= PAD, `row starts ${y} units down, the pad is ${PAD}`);
        assert.ok(y + h <= H - PAD, `row ends ${H - (y + h)} units from the foot, the pad is ${PAD}`);
      }
      rowBoxes += rows.length;
      for (const m of svg.matchAll(/(\d+)\. (?:تمام|تحذير|محتاج اختيار|يمنع|مش متاح|غير معروف)/g)) seen.add(Number(m[1]));
    }
    // The count, not only the membership: a report that prints 21 of 24 rules is a check list that lies about what it
    // checked, and the sheet is the only place the workshop reads it. The boxes and the rules are the same number.
    assert.equal(rowBoxes, results.length, `the report prints ${rowBoxes} rules of the ${results.length} it computed`);
    for (const r of results) {
      assert.ok(seen.has(r.rule), `rule ${r.rule} is on no page - a rule that does not fit is a rule nobody reads`);
    }
  });
}
