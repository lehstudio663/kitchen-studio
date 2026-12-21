#!/usr/bin/env node
/**
 * Fails a build that would ship the previous commit's code.
 *
 * The app is delivered by uploading `kitchen-cad.zip` to the repository, which the import workflow unpacks into a
 * second commit. A build triggered by the upload itself runs on a tree that still holds the OLD source: it goes
 * green, the version bumps, and the APK carries the code before the change. That shipped 1.0.112 and, later, two
 * more green builds of the wrong source.
 *
 * The import workflow deletes every zip it imports, so a checkout that still contains a `.zip` at the root is a
 * pre-import tree, and the build stops here instead of publishing it.
 */
import { readdirSync, statSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** The archives a pre-import checkout still carries. */
export function staleArchives(names: string[]): string[] {
  return names.filter((n) => n.toLowerCase().endsWith('.zip'));
}

const root = process.cwd();
const names = readdirSync(root).filter((n) => {
  try { return statSync(join(root, n)).isFile(); } catch { return false; }
});
const stale = staleArchives(names);
if (stale.length) {
  console.error(
    `Refusing to build: ${stale.join(', ')} is still in the tree, so this commit is the upload, not the import.\n` +
    'Its source is the previous build. Build after the import commit lands (push any source change, or dispatch\n' +
    'the build once the import workflow has finished).',
  );
  process.exit(1);
}

// The bundle name is the only identity the site and the APK share, so the build states it in its own log.
const assets = join(root, 'dist', 'assets');
if (existsSync(assets)) {
  const bundles = readdirSync(assets).filter((n) => /^index-.*\.js$/.test(n));
  writeFileSync(join(root, 'dist', 'build-stamp.json'), JSON.stringify({ bundles }, null, 2));
  console.log(`bundle: ${bundles.join(', ')}`);
}
