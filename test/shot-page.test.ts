import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { shotPageDecision, SHOT_MISSING, SHOT_BLANK_TWICE } from '../src/export/sheet';

/**
 * The perspective page, dropped in silence.
 *
 * The same project exported 45, 44, 44, 44 pages: the engineering frame came back blank from a live WebGL canvas, the
 * sheet pushed the page into `droppedPages` and carried on, and the client was handed a set with a page missing and
 * nothing said. The rule now: a caller that promises the page gets a FAILED export that names it.
 *
 * What is held here is the decision and the words. The capture itself is a WebGL readback and cannot be exercised in
 * Node - that is what the office's PDF run and the picture are for - so the parts that CAN be held are held: the
 * decision, the message, and the fact that the app asks for the strict behaviour.
 */

test('a promised page is a failed export, not a dropped page', () => {
  assert.equal(shotPageDecision(true), 'fail', 'the app promised the page and the sheet drops it anyway');
  assert.equal(shotPageDecision(false), 'drop', 'a caller that never wanted a picture now fails its export');
});

test('both failures name the page in Arabic, and they are different failures', () => {
  for (const [message, other] of [[SHOT_MISSING, SHOT_BLANK_TWICE], [SHOT_BLANK_TWICE, SHOT_MISSING]] as const) {
    assert.ok(message.includes('المنظور'), `a failure that does not name the page: ${message}`);
    assert.ok(message.includes('اتوقف'), `a failure that does not say the export stopped: ${message}`);
    assert.notEqual(message, other, 'a missing frame and a blank frame are the same failure to the reader');
  }
});

test('the app asks for the strict export and offers a second capture', () => {
  // A source assertion, and it is the only way to hold this in Node: `sheetPdf` is called by the export button with
  // `requireShot`, and with a `recapture` the sheet can ask the live view for one more frame before it gives up. Drop
  // either and the app is back to shipping a set with a page missing.
  const app = readFileSync(new URL('../src/ui/App.tsx', import.meta.url), 'utf8');
  // `forExport`, not `p`: the export reads the project that carries his answer to the blocking-rule question. The
  // assertion follows the call by name so a rename cannot quietly drop the check.
  const call = /sheetPdf\(forExport, shot,[\s\S]{0,1200}?\n      \}\);/.exec(app);
  assert.ok(call, 'the export no longer calls sheetPdf with the shot');
  assert.match(call[0], /requireShot:\s*true/, 'the export does not promise the page');
  assert.match(call[0], /recapture:\s*\(\)\s*=>\s*onShot\(\)/, 'the export cannot ask for a second frame');
});
