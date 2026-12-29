import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { migrateProject } from '../src/model/project';
import { unitDetailSvg } from '../src/render2d/unitDetailSvg';

/**
 * Nothing on a detail page may sit outside its own viewBox.
 *
 * A 300 x 400 unit was scaled off its height alone, which ran the section to x = 3300 on a 3000-wide page: five
 * elements were drawn off the sheet and the workshop got a section with its right-hand side missing. The rule is the
 * one the desk asked for: any element outside the viewBox is a failed build.
 */
const fixture = () => migrateProject(JSON.parse(readFileSync('test/fixtures/grey-matt.kcad.json', 'utf8')));

const nums = (svg: string, attr: string): number[] => {
  const re = new RegExp(`\\s${attr}="(-?[0-9.]+)"`, 'g');
  const out: number[] = [];
  for (let m = re.exec(svg); m; m = re.exec(svg)) out.push(Number(m[1]));
  return out;
};

test('every detail page keeps its drawing inside its viewBox', () => {
  const p = fixture();
  let pages = 0;
  for (const u of p.units) {
    const svg = unitDetailSvg(p, u.id);
    if (!svg) continue;
    pages++;
    const vb = /viewBox="0 0 ([0-9.]+) ([0-9.]+)"/.exec(svg);
    assert.ok(vb, 'the page declares a viewBox');
    const W = Number(vb[1]), H = Number(vb[2]);
    for (const attr of ['x', 'x1', 'x2', 'cx']) {
      for (const v of nums(svg, attr)) {
        assert.ok(v <= W, `${u.id}: ${attr}=${v} is past the page width ${W}`);
        assert.ok(v >= 0, `${u.id}: ${attr}=${v} is off the left edge`);
      }
    }
    for (const attr of ['y', 'y1', 'y2', 'cy']) {
      for (const v of nums(svg, attr)) {
        assert.ok(v <= H, `${u.id}: ${attr}=${v} is past the page height ${H}`);
        assert.ok(v >= 0, `${u.id}: ${attr}=${v} is off the top edge`);
      }
    }
  }
  assert.ok(pages > 0, 'the fixture has detail pages');
});
