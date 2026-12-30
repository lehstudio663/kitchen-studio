import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createProject } from '../src/model/project';
import { sceneSig } from '../src/export/sceneSig';
import { paperFrameFor } from '../src/export/paperFrame';

const shot = { dataUrl: 'data:image/jpeg;base64,AA', width: 3200, height: 2400 };
const kitchen = () => createProject({ name: 'مطبخ', width: 4100, length: 3600 });

test('a frame already held for THIS kitchen is not rendered a second time', async () => {
  const p = kitchen();
  let renders = 0;
  const r = await paperFrameFor(p, async () => { renders += 1; return shot; }, () => shot, () => sceneSig(p));
  assert.equal(renders, 0, 'the scene is built once per session, not once per export');
  assert.equal(r.source, 'stored');
  assert.equal(r.stale, false);
  assert.equal(r.shot, shot);
});

test('with no frame held, the frame is rendered', async () => {
  const p = kitchen();
  const r = await paperFrameFor(p, async () => shot, () => null, () => null);
  assert.equal(r.source, 'rendered');
  assert.equal(r.stale, false);
});

test('a held frame of a changed kitchen is re-rendered, not reused', async () => {
  const before = kitchen();
  const sig = sceneSig(before);
  const after: typeof before = { ...before, room: [...before.room, { x: 100, y: 100 }] };
  let renders = 0;
  const r = await paperFrameFor(after, async () => { renders += 1; return null; }, () => shot, () => sig);
  assert.equal(renders, 1, 'the picture is out of date, so the scene has to be drawn again');
  assert.equal(r.stale, true);
  assert.equal(r.shot, null, 'and a failed re-render must not fall back to the old picture');
});

test('a stored frame of the SAME kitchen is used: an old frame is not a wrong frame', async () => {
  const p = kitchen();
  const sig = sceneSig(p);
  const r = await paperFrameFor(p, async () => null, () => shot, () => sig);
  assert.equal(r.source, 'stored');
  assert.equal(r.stale, false);
  assert.equal(r.shot, shot);
});

test('a stored frame of a DIFFERENT kitchen is refused, not printed', async () => {
  const before = kitchen();
  const sig = sceneSig(before);
  // The kitchen changes after the picture was taken: the room gets a new corner.
  const after: typeof before = { ...before, room: [...before.room, { x: 100, y: 100 }] };
  assert.notEqual(sceneSig(after), sig, 'a different model is a different signature');
  const r = await paperFrameFor(after, async () => null, () => shot, () => sig);
  assert.equal(r.stale, true, 'the sheet must know the picture is of another kitchen');
  assert.equal(r.shot, null, 'and must not print it');
  assert.equal(r.source, 'none');
});

test('a rename is not a reason to throw the picture away', () => {
  const p = kitchen();
  const renamed = { ...p, name: 'مطبخ العميل أحمد', client: 'أحمد' };
  assert.equal(sceneSig(renamed), sceneSig(p), 'the name is not in the picture');
});
