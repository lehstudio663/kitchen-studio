import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkProject } from '../src/core/checks';
import { migrateProject } from '../src/model/project';
import { fillWall, LABELS_AR, freeIntervals } from '../src/model/templates';
import { planSvg } from '../src/render2d/planSvg';
import { dimLabelBoxes } from './dim-labels.test';

const load = () => migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-3000x2400.kcad.json', import.meta.url), 'utf8')));

test('his own kitchen loads and opens without errors', () => {
  const p = load();
  assert.equal(p.name, 'Kitchen');
  assert.equal(p.room.length, 4);
  console.log('ISSUES ON HIS FILE', JSON.stringify(checkProject(p).map((i) => [i.code, i.data])));
});

test('fill upper on his kitchen adds no doorway or swing fault at the corner', () => {
  const p = load();
  const filled = fillWall(0, 'wall', LABELS_AR)(p);
  const before = checkProject(p).filter((i) => i.code === 'DOOR_BLOCKED' || i.code === 'DOOR_SWING').length;
  const after = checkProject(filled).filter((i) => i.code === 'DOOR_BLOCKED' || i.code === 'DOOR_SWING').length;
  assert.equal(after, before, 'filling must not block the door on the neighbouring wall');
  const issues = checkProject(filled).filter((i) => i.severity === 'error');
  console.log('AFTER FILL UPPER', JSON.stringify(issues.map((i) => [i.code, i.data])));
  console.log('FREE WALL0 WALL', JSON.stringify(freeIntervals(p, 0, 'wall')));
  console.log('FREE WALL0 FLOOR', JSON.stringify(freeIntervals(p, 0, 'floor')));
  console.log('FREE WALL1 FLOOR', JSON.stringify(freeIntervals(p, 1, 'floor')));
});

test('fill this wall on his kitchen adds no doorway fault at the corner', () => {
  const p = load();
  const filled = fillWall(0, 'floor', LABELS_AR)(p);
  const before = checkProject(p).filter((i) => i.code === 'DOOR_BLOCKED' || i.code === 'DOOR_SWING').length;
  const after = checkProject(filled).filter((i) => i.code === 'DOOR_BLOCKED' || i.code === 'DOOR_SWING').length;
  assert.equal(after, before);
  const issues = checkProject(filled).filter((i) => i.severity === 'error');
  console.log('AFTER FILL FLOOR WALL0', JSON.stringify(issues.map((i) => [i.code, i.data])));
});

test('his kitchen plan has no overlapping dimension labels', () => {
  const boxes = dimLabelBoxes(planSvg(load()));
  const bad: string[] = [];
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i]!, b = boxes[j]!;
    if (a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1) bad.push(`${a.text} x ${b.text}`);
  }
  assert.deepEqual(bad, []);
});
