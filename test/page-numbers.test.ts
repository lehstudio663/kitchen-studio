import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { migrateProject } from '../src/model/project';
import { wallFrames } from '../src/core/room';
import { preflight } from '../src/core/preflight';
import { westernDigits } from '../src/core/format';
import { planSvg } from '../src/render2d/planSvg';
import { unitRefs } from '../src/core/unitRef';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { detailPageTitle, unitDetailNumbers, unitDetailSvg } from '../src/render2d/unitDetailSvg';
import { freeUnitsSvg } from '../src/render2d/freeUnitsSvg';
import { doorScheduleSvg } from '../src/render2d/doorScheduleSvg';
import { unitPositionsSvg } from '../src/render2d/unitPositionsSvg';
import { separatorsSvg } from '../src/render2d/separatorsSvg';
import { pointsScheduleSvg } from '../src/render2d/pointsScheduleSvg';
import { cutListPages } from '../src/render2d/cutListSvg';
import { preflightSvg } from '../src/export/preflightSheet';
import { indexSvg } from '../src/export/sheet';

/**
 * Every number on the sheet reads the way it was written.
 *
 * A page title printed «٤٣٠١:٤» where the model says 2026-12-29, and the detail page printed «20:1» where it was
 * drawn at 1:20: the bidi algorithm re-orders a Latin run inside an Arabic line, and a number that has been re-ordered
 * is a dimension a workshop can build wrong. This walks every text of every page the export makes and fails on a
 * number that is not pinned, so the next page added cannot bring the fault back.
 */
const fixture = () => migrateProject(JSON.parse(readFileSync('test/fixtures/grey-matt.kcad.json', 'utf8')));

// The words the page prints, not its markup. A label that carries its second line in a `<tspan>` is ONE label (a leader
// ends on a label, and a second `<text>` under the first is a callout with no line near it), so the extraction drops
// the tags: reading the attributes as text made «y=\"1601.3\"» a loose number in an Arabic line.
const texts = (svg: string): string[] => [...svg.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g)]
  .map((m) => m[1]!
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'));

function allPages(): Array<{ label: string; texts: string[] }> {
  const p = fixture();
  const pages: Array<{ label: string; texts: string[] }> = [];
  pages.push({ label: 'plan', texts: texts(planSvg(p as never, { fontScale: 2, legend: true })) });
  const free = freeUnitsSvg(p as never);
  if (free) pages.push({ label: 'free units', texts: texts(free) });
  for (const f of wallFrames(p.room)) pages.push({ label: `wall ${f.index}`, texts: texts(elevationSvg(p as never, f.index, { fontScale: 2 })) });
  for (const u of p.units) {
    const s = unitDetailSvg(p as never, u.id);
    if (s) pages.push({ label: `detail ${u.name}`, texts: texts(s) });
  }
  const doors = doorScheduleSvg(p as never); if (doors) pages.push({ label: 'doors', texts: texts(doors) });
  const pos = unitPositionsSvg(p as never); if (pos) pages.push({ label: 'positions', texts: texts(pos) });
  const seps = separatorsSvg(p as never); if (seps) pages.push({ label: 'separators', texts: texts(seps) });
  const pts = pointsScheduleSvg(p as never); if (pts) pages.push({ label: 'points', texts: texts(pts) });
  for (const c of cutListPages(p as never)) pages.push({ label: 'cut list', texts: texts(c) });
  pages.push({ label: 'index', texts: texts(indexSvg(p as never, ['المسقط العام', 'قايمة القص'])) });
  pages.push({ label: 'preflight', texts: texts(preflightSvg(p as never, preflight(p as never))) });
  return pages;
}

const ARABIC = /[\u0600-\u06FF]/;
const ISOLATED = /\u2066[\s\S]*?\u2069/g;
const bare = (s: string): string => s.replace(ISOLATED, (m) => m.replace(/[0-9\u0660-\u0669]/g, '#'));
/** A number with a separator in it: one bare run of digits cannot be re-ordered, a run split by : / × . cannot not. */
const NUMERIC = /[0-9\u0660-\u0669](?:[.,:/×x*+\-]+[0-9\u0660-\u0669])+/g;
const SEPARATORS_ONLY = /^[\s.,:/×x*+\-–—()]+$/;

test('no Arabic line leaves a number loose for the bidi algorithm to re-order', () => {
  const bad: string[] = [];
  for (const page of allPages()) {
    for (const t of page.texts) {
      if (!ARABIC.test(t)) continue;
      const loose = bare(t).match(NUMERIC);
      if (loose) bad.push(`${page.label}: ${loose.join(', ')} in ${JSON.stringify(t)}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('two pinned numbers are never left with only a separator between them', () => {
  // «⁦1⁩:⁦20⁩» pins each number and leaves the colon outside both: the isolates themselves are neutral, so on an RTL
  // line the pair swaps and the sheet reads «20:1». The whole token has to be one isolate.
  const bad: string[] = [];
  const pair = /\u2066([^\u2069]*[0-9\u0660-\u0669][^\u2069]*)\u2069((?:[^\u2066\u2069]|\u2069\u2066)*?)\u2066([^\u2069]*[0-9\u0660-\u0669][^\u2069]*)\u2069/g;
  for (const page of allPages()) {
    for (const t of page.texts) {
      for (const m of t.matchAll(pair)) {
        const between = m[2]!.replace(/[\u2066\u2069]/g, '');
        if (between.trim() && SEPARATORS_ONLY.test(between)) bad.push(`${page.label}: ${JSON.stringify(t)}`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

test('a page has one title, and a detail page keeps it in the page heading', () => {
  const p = fixture();
  for (const u of p.units) {
    const svg = unitDetailSvg(p as never, u.id);
    if (!svg) continue;
    const titles = texts(svg).filter((t) => t.replace(/[\u2066-\u2069]/g, '').trim().startsWith('تفصيل'));
    assert.deepEqual(titles, [], `${u.name} draws a title of its own as well as the page heading`);
    const n = unitDetailNumbers(p as never, u);
    const title = detailPageTitle(p as never, u.id)!;
    const size = `(${n.widthMm}×${n.heightMm})`;
    // A corner's title names the mechanism the page draws, from the model: the stored name is a claim that can go stale
    // («ركنة L بضلفتين» over three drawer fronts). Every other unit keeps its own name.
    if (u.shape === 'corner') {
      assert.ok(title.startsWith('تفصيل وحدة — '), title);
      assert.ok(title.endsWith(size), `${title} should end with ${size}`);
      assert.match(title, /بضلفتين|بأدراج|قطرية|باب مخفي|١٣٥/, title);
    } else {
      // The page names the cabinet by its code as well as its name: four units in this kitchen are called
      // «قاعدة (650×820)», and a title that is only a name belongs to all four of them.
      const ref = unitRefs(p as never).get(u.id);
      assert.equal(title, `تفصيل وحدة — ${ref ? `${ref} · ` : ''}${u.name} ${size}`);
    }
  }
});

test('the paper prints one numeral system: Western digits, on every page', () => {
  const arabicIndic = /[\u0660-\u0669]/;
  // The model keeps whatever it was named — a corner is «ركنة ١٣٥°» — and the sheet prints it in the same digits as
  // the dimension next to it. Two systems on one line is a sheet a workshop reads twice.
  for (const page of allPages()) {
    const fitted = westernDigits(page.texts.join(' '));
    assert.ok(!arabicIndic.test(fitted), `${page.label} still prints Arabic-Indic digits`);
  }
  assert.equal(westernDigits('ركنة ١٣٥° · ٩٠٠×٨٢٠ مم'), 'ركنة 135° · 900×820 مم');
});

test('the printed scale never loses more than 15% of the size the paper allows', async () => {
  const { pickPrintedScale, STANDARD_SCALES } = await import('../src/export/sheet');
  // The rule, over the whole range a sheet can ask for: the chosen scale holds the drawing, and it is never more than
  // 15% above the scale the drawing actually needs. The plan needed 1:32 and the ladder jumped 30 → 40, so it printed
  // a fifth smaller than the paper allowed on every copy; the detail pages needed 1:7.5 and got 1:10 the same way.
  for (let r = 1; r <= 120; r += 0.25) {
    const s = pickPrintedScale(r);
    assert.ok(s >= r - 1e-9, `1:${s} holds a drawing that needs 1:${r.toFixed(2)}`);
    assert.ok(s <= r * 1.15 + 1e-9, `1:${s} is within 15% of 1:${r.toFixed(2)}`);
  }
  // A ladder step is used whenever one is close enough, so the sheet keeps printing numbers a workshop knows.
  assert.equal(pickPrintedScale(4.2), 4.25);
  assert.equal(pickPrintedScale(7.5), 7.5);
  assert.equal(pickPrintedScale(10), 10);
  assert.equal(pickPrintedScale(24), 25);
  assert.equal(pickPrintedScale(26), 26);
  assert.equal(pickPrintedScale(32), 35);
  assert.equal(pickPrintedScale(39.4), 40);
  assert.equal(pickPrintedScale(50), 50);
  // Nothing on the ladder is close enough: the page prints the scale it needs, not one it would have to lie about.
  assert.equal(pickPrintedScale(10.1), 10.5);
  assert.equal(pickPrintedScale(51), 51);
  assert.equal(pickPrintedScale(80.2), 81);
  for (const s of STANDARD_SCALES) assert.equal(pickPrintedScale(s), s);
});

test('a page that carries two scales prints both, and claims no single page scale over them', async () => {
  const { elevationSvg } = await import('../src/render2d/elevationSvg');
  const svg = elevationSvg(fixture() as never, 0, { fontScale: 2 });
  // The aluminium section is drawn at 1:2 on a sheet that prints at 1:60: two scales on one page is normal, but the
  // sheet has to say so. The number used to be written into the drawing as text and the frame rewrote it to the page's
  // own scale, so a 1:2 section was labelled 1:60.
  assert.match(svg, /data-kind="alu-section"[^>]*data-view-scale="2"/);
  assert.match(svg, /data-view-name="قطاع الضلفة"/);
  assert.ok(!/قطاع الضلفة — 1:2/.test(svg), 'the label is printed by the frame from the view property, not written into the drawing');
});
