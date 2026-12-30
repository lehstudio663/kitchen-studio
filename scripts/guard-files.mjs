// A committed file with NUL bytes in it is a file no one can read, and it takes a whole build down with it.
//
// Twice in one day a commit went out with 131,072 NUL bytes - exactly 128 KiB - at the head of a source file, and the
// gate could not build it. `tsc` and `vite` still read the file here, so nothing local failed; only the gate did, which
// is the worst place to find out. This runs before every commit (it is part of `npm test`) and refuses to let one out.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

// Text files only. A zero byte inside a PNG is a pixel, not damage - a guard that fails on the icons is a guard
// nobody runs.
const TEXT = /\.(ts|tsx|js|mjs|cjs|json|css|scss|html|md|svg|ya?ml|txt|sh)$/i;

const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean).filter((f) => TEXT.test(f));
const bad = [];
// Read the file GIT WILL SHIP, not the one on disk. Twice today the working copy was clean and the committed blob had
// 131,072 NUL bytes at its head - the damage happened between the two, and a guard that reads the disk sees nothing.
const staged = (f) => {
  try { return execFileSync('git', ['show', `:${f}`], { maxBuffer: 64 * 1024 * 1024 }); } catch { return readFileSync(f); }
};
for (const f of files) {
  let buf;
  try { buf = staged(f); } catch { continue; }
  const at = buf.indexOf(0);
  if (at !== -1) {
    let n = 0;
    for (const b of buf) if (b === 0) n += 1;
    bad.push(`${f}: ${n} NUL bytes, first at ${at}`);
  }
}
if (bad.length) {
  console.error('NUL bytes in tracked files - this commit must not go out:');
  for (const b of bad) console.error('  ' + b);
  process.exit(1);
}
console.log(`guard-files: ${files.length} tracked files, no NUL bytes`);
