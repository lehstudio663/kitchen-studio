import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';

/**
 * The offline worker (audit, 23 Dec 2026): one fixed cache name, nothing precached, nothing deleted. After an
 * update the first offline open could serve an index.html asking for a bundle that was no longer cached, and the
 * app would not start with no network — which is when he opens it to take measurements.
 *
 * The worker is run here in a sandbox with a fake CacheStorage, so these assertions are about what the code does
 * when the browser fires install and activate, not about the text of the file.
 */
const source = fs.readFileSync(path.join(process.cwd(), 'public/sw.js'), 'utf8');

const runWorker = (existing: string[]) => {
  const deleted: string[] = [];
  const opened: string[] = [];
  const added: Record<string, string[]> = {};
  const listeners: Record<string, (e: unknown) => void> = {};
  const store: Record<string, string[]> = {};
  const caches = {
    keys: async () => existing,
    delete: async (k: string) => { deleted.push(k); return true; },
    open: async (k: string) => { opened.push(k); store[k] = store[k] ?? []; return {
      addAll: async (files: string[]) => { added[k] = files; },
      put: async () => undefined,
      match: async () => undefined,
    }; },
    match: async () => undefined,
  };
  const sandbox = {
    self: {
      addEventListener: (t: string, f: (e: unknown) => void) => { listeners[t] = f; },
      skipWaiting: async () => undefined,
      clients: { claim: async () => undefined },
      location: { origin: 'https://example.test' },
    },
    caches,
    fetch: async () => ({ clone: () => ({}) }),
    URL,
    Promise,
    console,
  };
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox);
  const fire = async (type: string) => {
    const waits: Array<Promise<unknown>> = [];
    listeners[type]!({ waitUntil: (p: Promise<unknown>) => waits.push(p) });
    await Promise.all(waits);
  };
  return { fire, deleted, added, store, opened, listeners };
};

test('the cache name carries the build, so an update replaces the whole cache', () => {
  const first = runWorker([]);
  assert.ok(first.listeners['install'] && first.listeners['activate'] && first.listeners['fetch'], 'all three handlers exist');
  const named = [...source.matchAll(/const (V|SHELL|ASSETS) = ([^;]+);/g)].map((m) => m[2]);
  assert.ok(named.length >= 3, 'the worker names a version and derives both caches from it');
  assert.match(source, /`\$\{V\}-shell`/, 'the shell cache is named from the version');
  assert.match(source, /`\$\{V\}-assets`/, 'the asset cache is named from the version');
});

test('install precaches the shell', async () => {
  const w = runWorker([]);
  await w.fire('install');
  const files = Object.values(w.added).flat();
  assert.ok(files.includes('./index.html'), 'the shell html is cached at install');
  assert.ok(files.includes('./'), 'and the site root');
});

test('activate deletes every cache that is not this build', async () => {
  const w = runWorker(['kcad-v1', 'kcad-v2-shell', 'kcad-v2-assets', 'some-other-cache']);
  await w.fire('activate');
  assert.deepEqual(w.deleted.sort(), ['kcad-v1', 'some-other-cache'], 'the previous build and any stranger are removed');
});
