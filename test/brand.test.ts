import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { APP_NAME } from '../src/brand';

/**
 * The app has one name and the phone shows it through four doors that a compiler never connects: the page title,
 * the PWA manifest, the launcher label the APK build writes, and the brand strip on the first screen. A rename that
 * reaches three of them leaves a phone whose launcher says one thing and whose screen says another, and the person
 * holding it has two apps as far as they know. These tests read the doors and the old name.
 */

const here = new URL('..', import.meta.url).pathname;

test('the page title, the manifest and the screen carry the same name', () => {
  const html = readFileSync(join(here, 'index.html'), 'utf8');
  const title = /<title>([^<]*)<\/title>/.exec(html);
  assert.ok(title, 'index.html has a title');
  assert.equal((title?.[1] ?? '').trim(), APP_NAME);

  const manifest = JSON.parse(readFileSync(join(here, 'public/manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.name, APP_NAME);
  assert.equal(manifest.short_name, APP_NAME);

  const app = readFileSync(join(here, 'src/ui/App.tsx'), 'utf8');
  assert.ok(app.includes('data-testid="brandbar"'), 'the first screen has the brand strip');
  assert.ok(app.includes('{APP_NAME}'), 'the brand strip reads the one constant');
  assert.ok(app.includes('data-testid="brand-version"'), 'the build number sits beside the name');
});

test('the launcher sizes and the maskable icon are all in the manifest', () => {
  const manifest = JSON.parse(readFileSync(join(here, 'public/manifest.webmanifest'), 'utf8'));
  const sizes = new Set<string>(manifest.icons.map((i: { sizes: string }) => i.sizes));
  for (const want of ['48x48', '72x72', '96x96', '144x144', '192x192', '512x512']) {
    assert.ok(sizes.has(want), `the manifest offers ${want}`);
  }
  const maskable = manifest.icons.filter((i: { purpose: string }) => i.purpose === 'maskable');
  assert.ok(maskable.length >= 2, 'there is a maskable icon to be cropped, not only a plain one');
  for (const icon of manifest.icons as Array<{ src: string }>) {
    assert.ok(statSync(join(here, 'public', icon.src)).size > 0, `${icon.src} exists`);
  }
});

test('the old name is gone from everything the app ships', () => {
  // The name the app carried before FORMA. A single surviving occurrence is a screen or a manifest that tells the
  // client he is holding a different app.
  const old = 'رسام المطبخ';
  const roots = ['index.html', 'public', 'src'];
  const hits: string[] = [];
  const walk = (path: string): void => {
    const full = join(here, path);
    if (statSync(full).isDirectory()) {
      for (const child of readdirSync(full)) walk(join(path, child));
      return;
    }
    if (!/\.(ts|tsx|css|html|json|webmanifest|js|mjs)$/.test(path)) return;
    if (readFileSync(full, 'utf8').includes(old)) hits.push(path);
  };
  for (const root of roots) walk(root);
  assert.deepEqual(hits, [], `the old name is still in: ${hits.join(', ')}`);
});

test('the android package id is the one that updates over the installed app', () => {
  // Changing it turns the update into a second install with the same name and none of his projects. The id lives in
  // the build workflow, so this reads the file that carries it and fails loudly if it ever moves.
  const workflow = readFileSync(join(here, '.github/workflows/build.yml'), 'utf8');
  assert.ok(workflow.includes('com.lehstudio.kitchen'), 'the package id is still com.lehstudio.kitchen');
});
