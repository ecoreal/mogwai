import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const pkg = createRequire(import.meta.url)('../package.json');

test('--version prints the package.json version without needing a brain', () => {
  for (const args of [['--version'], ['-v']]) {
    const r = spawnSync(process.execPath, [fileURLToPath(new URL('../bin/mogwai.js', import.meta.url)), ...args], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), pkg.version);
  }
});
