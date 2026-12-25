// Compare the whole working tree with origin/main before any push.
// Usage: from the repository root, `node scripts/check-origin.mjs` (needs network; reads the public tree API).
// Reads the GitHub tree API once (191+ blobs) and compares every src/ and test/ file by git blob sha.
// A local file that differs from origin, or a local file origin does not have, is a file the next build will not see.
//
// Written after three builds in one night failed on a local change that had never been pushed (a `surfTile` string, a
// test that kept the old finish fields). `tsc` and `npm test` were green locally because they were checking a
// different tree from the one CI builds. Run this before every push, not after a failure.
import { execFileSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const repo = 'lehstudio663/kitchen-studio';
const res = await fetch(`https://api.github.com/repos/${repo}/git/trees/main?recursive=1&x=${Date.now()}`);
const tree = await res.json();
const remote = new Map((tree.tree ?? []).filter((e) => e.type === 'blob').map((e) => [e.path, e.sha]));

const walk = (dir, out = []) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
};
const local = [...walk('src'), ...walk('test')].filter((p) => !p.includes('node_modules'));

const problems = [];
for (const p of local) {
  const sha = execFileSync('git', ['hash-object', p], { encoding: 'utf8' }).trim();
  if (!remote.has(p)) problems.push(['NOT ON ORIGIN', p]);
  else if (remote.get(p) !== sha) problems.push(['DIFFERS', p]);
}
for (const p of remote.keys()) {
  if (!p.startsWith('src/') && !p.startsWith('test/')) continue;
  if (!local.includes(p)) problems.push(['MISSING LOCALLY', p]);
}
console.log(`origin blobs ${remote.size} · local src+test ${local.length} · problems ${problems.length}`);
for (const [kind, p] of problems) console.log(`  ${kind}: ${p}`);
process.exit(problems.length ? 1 : 0);
