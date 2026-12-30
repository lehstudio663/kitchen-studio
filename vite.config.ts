import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** A short hash of everything under src/, so the stamp in the app names the code, not only the minute. */
function sourceHash(dir = 'src'): string {
  const files: string[] = [];
  const walk = (d: string): void => {
    for (const name of readdirSync(d).sort()) {
      const full = join(d, name);
      if (statSync(full).isDirectory()) walk(full);
      else files.push(full);
    }
  };
  walk(dir);
  const hash = createHash('sha256');
  for (const f of files) hash.update(f).update(readFileSync(f));
  return hash.digest('hex').slice(0, 6);
}

/**
 * The stamp must be the same for every build of the same commit. It used to be the wall clock, and the workflow
 * builds twice (the APK job and the Pages job), so the two artifacts of one commit could carry different stamps
 * and therefore different bundle filenames: the site and the APK could never be shown to be the same code. The
 * run number is fixed for the whole run, so both jobs now produce byte-identical bundles.
 */
// A release carries its version name and nothing else. The strip on the first screen is read by a client, and a
// build that says `local · 293022` tells them they are holding a developer's copy of the app they were given.
// The strip carries the version and the code it was built from. A version alone cannot be tied to a commit when two
// builds share a number, and a hash alone is not a version a client can quote back.
const hash = sourceHash();
const stamp = process.env.GITHUB_RUN_NUMBER ? `1.0.${process.env.GITHUB_RUN_NUMBER} · ${hash}` : hash;

export default defineConfig({
  base: './',
  plugins: [react()],
  // One number, the one the user can see. The stamp used to read `#510 · a1b2c3` in the app while Android called the
  // same build 1.0.510 — two names for one build is how a report and an install end up disagreeing. The stamp is now
  // the version name itself, built from the same run number the workflow writes into the APK.
  define: { __BUILD__: JSON.stringify(stamp) },
  build: { target: 'es2020', sourcemap: false },
});
