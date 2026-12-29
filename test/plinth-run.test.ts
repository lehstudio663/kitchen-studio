import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { migrateProject } from '../src/model/project';
import { plinthPart, plinthSpans, takesPlinth, PLINTH_SETBACK } from '../src/core/baseDetails';
import { setPlinthEverywhere, removePlinthEverywhere } from '../src/model/commands';

const load = () => migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8')));

/**
 * The plinth is ONE strip under a run, not a box under each cabinet. A plinth per unit leaves a seam at every joint,
 * and the seams are what he sees on the screen.
 */
test('the base units on a wall share one plinth strip, with no seam between them', () => {
  const p = load();
  let runs = 0;
  for (const wall of [0, 1, 2, 3]) {
    const spans = plinthSpans(p, wall);
    for (const span of spans) {
      runs += 1;
      assert.ok(span.to > span.from, 'a span has a length');
      // every unit in the span is drawn by exactly this one part
      for (const id of span.unitIds) {
        const u = p.units.find((x) => x.id === id)!;
        assert.ok(takesPlinth(u));
        if (id !== span.unitIds[0]) assert.equal(plinthPart(p, u), null, 'no second plinth under the same run');
      }
      const first = p.units.find((x) => x.id === span.unitIds[0])!;
      const part = plinthPart(p, first)!;
      assert.ok(part, 'the run is drawn once');
      assert.equal(part.cue, 'plinth');
    }
  }
  assert.ok(runs > 0, 'his kitchen has base runs');
  // No two spans on one wall overlap or leave a joint-sized gap between them.
  for (const wall of [0, 1, 2, 3]) {
    const spans = plinthSpans(p, wall);
    for (let i = 1; i < spans.length; i++) {
      assert.ok(spans[i]!.from - spans[i - 1]!.to > 30, 'two spans are separated by a real space, not a joint');
    }
  }
});

test('the strip is set back from the door face by the trade number, not 26 mm', () => {
  assert.equal(PLINTH_SETBACK, 50);
  const p = load();
  for (const wall of [0, 1, 2, 3]) {
    for (const span of plinthSpans(p, wall)) {
      const u = p.units.find((x) => x.id === span.unitIds[0])!;
      const part = plinthPart(p, u)!;
      assert.equal(part.points.length, 4, 'a straight strip');
    }
  }
});

test('one button gives every base cabinet a plinth and leaves the appliances alone', () => {
  const p = load();
  const withPlinth = setPlinthEverywhere(80, '#433C34')(p);
  for (const u of withPlinth.units) {
    if (takesPlinth(u)) assert.ok(u.plinth, `${u.name} takes a plinth`);
    else assert.equal(u.plinth, undefined, `${u.name} stands on its own feet`);
  }
  const off = removePlinthEverywhere(withPlinth);
  assert.ok(off.units.every((u) => !u.plinth), 'and one button takes it away again');
});
