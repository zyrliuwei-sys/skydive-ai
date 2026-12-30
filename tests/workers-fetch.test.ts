import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

// Cloudflare Workers throw on fetch(..., { redirect: 'error' }) before sending
// anything. Node accepts it, so only a source check catches it here.
test("no code asks fetch for redirect: 'error', which Workers reject", () => {
  const hits = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file))
    .filter((file) =>
      /redirect:\s*['"]error['"]/.test(readFileSync(join('src', file), 'utf8'))
    );
  assert.deepEqual(hits, []);
});
