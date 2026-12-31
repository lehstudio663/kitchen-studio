import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { cornerLeaves } from '../src/core/corner';
import { cornerFronts } from '../src/core/fronts';
import { frontOpening } from '../src/core/fronts2';
import type { CornerUnit, Project, Unit } from '../src/core/types';

const corner = (over: Partial<CornerUnit> = {}): CornerUnit => ({
  shape: 'corner', id: 'c', name: 'c', category: 'base', vertex: 0, legA: 900, legB: 900,
  depthA: 600, depthB: 600, height: 900, elevation: 0, ...over,
} as CornerUnit);
const r = (n: number) => Math.round(n * 100) / 100;

test('every corner path reads the same leaf: the sheet cannot print two heights for one door', () => {
  const cases: CornerUnit[] = [
    corner({ cornerKind: 'lFold' }),
    corner({ cornerKind: 'chamfer135' }),
    corner({ doorSide: 'A' }),
    corner({ height: 820, elevation: 80 }),
    corner({ category: 'wall', height: 800, elevation: 1500, legA: 600, legB: 600, depthA: 380, depthB: 380 }),
  ];
  for (const c of cases) {
    const fromMechanism = cornerLeaves(c);
    const fromSheet = cornerFronts(c);
    assert.equal(fromSheet.length, fromMechanism.length, `${c.cornerKind ?? 'two door'} count`);
    fromMechanism.forEach((l, i) => {
      assert.equal(fromSheet[i]!.side, l.side);
      assert.equal(r(fromSheet[i]!.height), r(l.height), `${c.cornerKind ?? 'two door'} leaf ${i} height`);
      assert.equal(r(fromSheet[i]!.width), r(l.width));
      assert.equal(r(fromSheet[i]!.along), r(l.along));
    });
    for (const l of fromSheet) assert.equal(r(l.height), r(frontOpening(c)), 'the opening, on every path');
  }
});

test('a corner and a straight unit still agree, through every path that returns a leaf', () => {
  const c = corner({ cornerKind: 'lFold' });
  const straight: Unit = { shape: 'straight', id: 's', name: 's', category: 'base', wall: 0, along: 0, width: 900, depth: 600, height: 900, elevation: 0, doors: 2 };
  assert.equal(r(frontOpening(c)), r(frontOpening(straight)));
  for (const l of cornerFronts(c)) assert.equal(r(l.height), 815);
});

test('no file works out a leaf height on its own any more', () => {
  // The rule from here on: a function that returns a leaf returns it from the one source. This test is the guard, so
  // the duplicate arithmetic cannot come back the next time someone needs a height.
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.ts') || p.endsWith('.tsx') ? [p] : [];
  });
  const offenders: string[] = [];
  for (const file of walk('src')) {
    const text = readFileSync(file, 'utf8');
    text.split('\n').forEach((line, i) => {
      // the mechanism module owns the corner's opening; nothing else may subtract two reveals from a unit's height
      if (file === join('src', 'core', 'corner.ts')) return;
      const code = line.trim();
      // a comment that explains the old arithmetic is not the old arithmetic
      if (code.startsWith('//') || code.startsWith('*') || code.startsWith('/*')) return;
      if (/u\.height\s*-\s*2\s*\*\s*gap/.test(code)) offenders.push(`${file}:${i + 1} ${code}`);
    });
  }
  assert.deepEqual(offenders, [], 'a leaf height is worked out somewhere other than the corner module');
});

test('every corner in every stored kitchen has one height on every path', () => {
  const files = readdirSync('test/fixtures').filter((f) => f.endsWith('.kcad.json'));
  for (const f of files) {
    const p = JSON.parse(readFileSync(join('test/fixtures', f), 'utf8')) as Project;
    for (const u of p.units.filter((x) => x.shape === 'corner') as CornerUnit[]) {
      for (const l of cornerFronts(u)) {
        assert.equal(r(l.height), r(frontOpening(u)), `${f} ${u.id}`);
      }
    }
  }
});
