import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, beforeEach, test } from 'node:test';
import { eq } from 'drizzle-orm';

// Isolated SQLite database; SeeAPI is a stub, so nothing leaves the machine.
const directory = await mkdtemp(join(tmpdir(), 'generations-test-'));
Object.assign(process.env, {
  DATABASE_PROVIDER: 'sqlite',
  DATABASE_URL: `file:${directory}/test.db`,
  AUTH_SECRET: 'isolated-generations-test-secret-not-a-real-credential',
  NODE_ENV: 'test',
  VITE_APP_URL: 'http://localhost:3000',
});
execFileSync(
  process.execPath,
  [
    'node_modules/drizzle-kit/bin.cjs',
    'push',
    '--dialect=sqlite',
    '--schema=./src/config/db/schema.sqlite.ts',
    `--url=${process.env.DATABASE_URL}`,
    '--force',
  ],
  { stdio: 'pipe', env: process.env }
);
const { db } = await import('../src/core/db');
const schema = await import('../src/config/db/schema');
const { saveConfigs } = await import('../src/modules/config/service');
const { getBalance, grant } = await import('../src/modules/credits/service');
const { AITaskStatus, updateTask } =
  await import('../src/modules/ai-tasks/service');
const { listGenerations, refreshGeneration, startGeneration } =
  await import('../src/server/generations/service');

const realFetch = globalThis.fetch;
type Call = { url: string; init: RequestInit };
/** Generation requests only; content checks are recorded in `checks`. */
let calls: Call[] = [];
let checks: Call[] = [];
let reply: (url: string, init: RequestInit) => Response;
const check = (data: object | null, status = 'succeeded') =>
  Response.json({
    id: 'check_1',
    status,
    result: data && { type: 'json', data },
  });
const clean = () => check({ flagged: false, categories: {} });
let checkReply: (body: any, url: string) => Response = clean;
globalThis.fetch = (async (url: any, init: any = {}) => {
  if (String(url).includes('/v1/inferences')) {
    checks.push({ url: String(url), init });
    return checkReply(init.body && JSON.parse(init.body), String(url));
  }
  calls.push({ url: String(url), init });
  return reply(String(url), init);
}) as typeof fetch;
const generation = (status: string, assets: unknown[] = []) =>
  Response.json({ generation: { id: 'task_1', status, result: { assets } } });
const asset = { type: 'video', url: 'https://cdn.example.test/a.mp4' };

after(async () => {
  globalThis.fetch = realFetch;
  await rm(directory, { recursive: true, force: true });
});

let n = 0;
let userId = '';
beforeEach(async () => {
  calls = [];
  checks = [];
  checkReply = clean;
  userId = `u${++n}`;
  await db()
    .insert(schema.user)
    .values({ id: userId, name: 'U', email: `${userId}@example.test` });
  await grant({ userId, credits: 2000 });
});
const request = {
  mode: 'text-to-video' as const,
  model: 'wan-2-7',
  prompt: 'waves at dawn',
  resolution: '720p',
  duration: 8,
};

test('nothing is charged while the provider key is missing', async () => {
  await assert.rejects(startGeneration(userId, request), /not available/);
  assert.equal(await getBalance(userId), 2000);
  await saveConfigs({ seeapi_api_key: 'test-key' });
});

test('a run is charged the catalog price and delivers its file', async () => {
  reply = () => generation('processing');
  const started = await startGeneration(userId, request);
  assert.equal(started.status, 'processing');
  assert.equal(await getBalance(userId), 740);
  const body = JSON.parse(String(calls[0].init.body));
  assert.deepEqual(body, {
    model: 'wan-2-7',
    endpoint: 'text-to-video',
    provider: 'seeapi',
    input: {
      prompt: 'waves at dawn',
      aspect_ratio: '16:9',
      resolution: '720p',
      duration_seconds: 8,
      nsfw_checker: true,
    },
  });

  reply = () => generation('succeeded', [asset]);
  const done = await refreshGeneration(userId, started.id);
  assert.equal(done?.status, 'success');
  assert.deepEqual(done?.assets, [asset]);
  assert.equal(await getBalance(userId), 740);
  assert.equal((await listGenerations(userId, 1, 10)).length, 1);
});

test('unsupported settings fall back to defaults and cannot lower the price', async () => {
  reply = () => generation('processing');
  const started = await startGeneration(userId, {
    ...request,
    resolution: '1p',
    duration: -5,
  });
  assert.equal(started.costCredits, 1260);
});

test('an unknown model, or one from another tool, is refused before charging', async () => {
  for (const model of ['no-such-model', 'nano-banana']) {
    await assert.rejects(
      startGeneration(userId, { ...request, model }),
      /Choose a model/
    );
  }
  assert.equal(calls.length, 0);
  assert.equal(await getBalance(userId), 2000);
});

test('a rejected submission is refunded', async () => {
  reply = () => new Response('no', { status: 400 });
  const result = await startGeneration(userId, request);
  assert.equal(result.status, 'failed');
  assert.equal(await getBalance(userId), 2000);
});

test('an unknown outcome is resent with the same key and body', async () => {
  reply = () => new Response('busy', { status: 503 });
  const started = await startGeneration(userId, request);
  assert.equal(started.status, 'processing');
  assert.equal(await getBalance(userId), 740);

  reply = () => generation('processing');
  await refreshGeneration(userId, started.id);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].init.body, calls[1].init.body);
  const key = (c: (typeof calls)[number]) =>
    new Headers(c.init.headers).get('idempotency-key');
  assert.equal(key(calls[0]), started.id);
  assert.equal(key(calls[1]), started.id);
});

test('a submission that never gets through is refunded after the deadline', async () => {
  reply = () => new Response('busy', { status: 503 });
  const started = await startGeneration(userId, request);
  await db()
    .update(schema.aiTask)
    .set({ createdAt: new Date(Date.now() - 11 * 60 * 1000) })
    .where(eq(schema.aiTask.id, started.id));
  const result = await refreshGeneration(userId, started.id);
  assert.equal(result?.status, 'failed');
  assert.equal(await getBalance(userId), 2000);
});

test('concurrent failure reports refund once, and a late success is ignored', async () => {
  reply = () => generation('processing');
  const started = await startGeneration(userId, request);
  reply = () => generation('failed');
  await Promise.all(
    [1, 2, 3, 4].map(() => refreshGeneration(userId, started.id))
  );
  assert.equal(await getBalance(userId), 2000);

  await updateTask({
    taskId: started.id,
    status: AITaskStatus.SUCCESS,
    taskResult: { assets: [asset] },
  });
  const [row] = await listGenerations(userId, 1, 10);
  assert.equal(row.status, 'failed');
});

test('a failed status lookup does not refund a running job', async () => {
  reply = () => generation('processing');
  const started = await startGeneration(userId, request);
  reply = () => new Response('no', { status: 401 });
  const result = await refreshGeneration(userId, started.id);
  assert.equal(result?.status, 'processing');
  assert.equal(await getBalance(userId), 740);
});

test('a balance that is too low charges nothing and calls nobody', async () => {
  await assert.rejects(
    startGeneration(userId, { ...request, duration: 15 }),
    /Insufficient credits/
  );
  assert.equal(calls.length + checks.length, 0);
  assert.equal(await getBalance(userId), 2000);
});

test('users cannot read each other’s work', async () => {
  reply = () => generation('processing');
  const started = await startGeneration(userId, request);
  assert.equal(await refreshGeneration('someone-else', started.id), null);
});

test('only images uploaded to this site are forwarded', async () => {
  const animate = {
    mode: 'image-to-video' as const,
    model: 'veo-3-1-lite',
    prompt: 'zoom in',
    imageUrl: 'https://media.example.test/uploads/' + 'a'.repeat(32) + '.jpg',
  };
  await assert.rejects(startGeneration(userId, animate), /not available/);
  await saveConfigs({
    r2_access_key: 'k',
    r2_secret_key: 's',
    r2_bucket_name: 'b',
    r2_domain: 'https://media.example.test',
  });
  reply = () => generation('processing');
  await assert.rejects(
    startGeneration(userId, {
      ...animate,
      imageUrl: animate.imageUrl.replace('media.', 'evil.'),
    }),
    /Upload a JPG/
  );
  assert.equal(calls.length, 0);
  const ok = await startGeneration(userId, animate);
  assert.equal(ok.costCredits, 300);
  assert.deepEqual(JSON.parse(String(calls[0].init.body)).input.input_images, [
    animate.imageUrl,
  ]);

  await saveConfigs({ r2_domain: 'http://localhost:3000' });
  await assert.rejects(
    startGeneration(userId, {
      ...animate,
      imageUrl: animate.imageUrl.replace(
        'https://media.example.test',
        'http://localhost:3000'
      ),
    }),
    /public site address/
  );
  assert.equal(await getBalance(userId), 1700);
});

const model = (c: Call) => JSON.parse(String(c.init.body)).model;
const keyOf = (c: Call) => new Headers(c.init.headers).get('idempotency-key');
const events = () =>
  db()
    .select()
    .from(schema.userEvent)
    .where(eq(schema.userEvent.userId, userId));

test('a flagged prompt is refused, recorded and never charged or sent on', async () => {
  checkReply = () =>
    check({
      flagged: true,
      categories: {
        sexual_explicit: { score: 0.9, flagged: true },
        sexual_minors: { score: 0.01, flagged: false },
      },
    });
  await assert.rejects(
    startGeneration(userId, request),
    /prompt goes against our content rules/
  );
  assert.equal(calls.length, 0);
  assert.equal(await getBalance(userId), 2000);
  const [event] = await events();
  assert.equal(event.kind, 'content_blocked');
  assert.match(String(event.detail), /"categories":"sexual_explicit"/);
});

test('no verdict on a prompt is not a pass', async () => {
  for (const answer of [
    () => new Response('no', { status: 403 }),
    () => check(null),
    () => check(null, 'failed'),
  ]) {
    checkReply = answer;
    await assert.rejects(
      startGeneration(userId, request),
      /safety check is not responding/
    );
  }
  assert.equal(calls.length, 0);
  assert.equal(await getBalance(userId), 2000);
});

test('a flagged photo is refused, and a photo filter 2.0 cannot read goes to the first one', async () => {
  await saveConfigs({ r2_domain: 'https://media.example.test' });
  const photo = {
    mode: 'image-to-video' as const,
    model: 'veo-3-1-lite',
    prompt: 'zoom in',
    imageUrl: 'https://media.example.test/uploads/' + 'b'.repeat(32) + '.jpg',
  };
  reply = () => generation('processing');
  checkReply = (body) =>
    body.model === 'text-nsfw-filter'
      ? clean()
      : body.model === 'nsfw-filter-2'
        ? check(null, 'failed')
        : check({ flagged: true, categories: { nsfw: ['nudity'] } });
  await assert.rejects(startGeneration(userId, photo), /photo goes against/);
  assert.equal(calls.length, 0);

  checkReply = (body) =>
    body.model === 'nsfw-filter-2' ? check(null, 'failed') : clean();
  assert.equal((await startGeneration(userId, photo)).status, 'processing');
});

async function finishedRun() {
  reply = () => generation('processing');
  const started = await startGeneration(userId, request);
  checks = [];
  reply = () => generation('succeeded', [asset]);
  return started.id;
}

test('a finished file stays hidden until its check passes', async () => {
  const id = await finishedRun();
  checkReply = () => check(null, 'processing');
  const waiting = await refreshGeneration(userId, id);
  assert.equal(waiting?.status, 'processing');
  assert.deepEqual(waiting?.assets, []);
  assert.equal(model(checks[0]), 'video-nsfw-filter');
  assert.equal(
    JSON.parse(String(checks[0].init.body)).input.video_url,
    asset.url
  );
  const [listed] = await listGenerations(userId, 1, 10);
  assert.ok(!JSON.stringify(listed).includes(asset.url));

  // The next poll asks about the same check instead of starting another.
  checkReply = clean;
  const done = await refreshGeneration(userId, id);
  assert.match(checks[1].url, /\/v1\/inferences\/check_1$/);
  assert.equal(done?.status, 'success');
  assert.deepEqual(done?.assets, [asset]);
});

test('a flagged result is withheld and refunded once, even when polled together', async () => {
  const id = await finishedRun();
  checkReply = () =>
    check({
      flagged: true,
      output: { sampling_complete: true, frames: [{ nsfw: ['nudity'] }] },
    });
  await Promise.all([1, 2, 3, 4].map(() => refreshGeneration(userId, id)));
  const [row] = await listGenerations(userId, 1, 10);
  assert.equal(row.status, 'failed');
  assert.equal(row.blocked, true);
  assert.ok(!JSON.stringify(row).includes(asset.url));
  assert.equal(await getBalance(userId), 2000);
  assert.equal((await events()).length, 1);
  assert.equal(new Set(checks.map(keyOf)).size, 1);
});

test('a result that cannot be checked is refunded, not delivered', async () => {
  const id = await finishedRun();
  checkReply = () =>
    check({ flagged: false, output: { sampling_complete: false } });
  const states = [];
  for (let i = 0; i < 3; i++)
    states.push((await refreshGeneration(userId, id))?.status);
  assert.deepEqual(states, ['processing', 'processing', 'failed']);
  assert.equal(new Set(checks.map(keyOf)).size, 3);
  assert.equal(await getBalance(userId), 2000);
});

test('an outage of the check service waits, then refunds after the deadline', async () => {
  const id = await finishedRun();
  for (const status of [503, 401, 402, 403, 503]) {
    checkReply = () => new Response('no', { status });
    assert.equal((await refreshGeneration(userId, id))?.status, 'processing');
  }
  await db()
    .update(schema.aiTask)
    .set({
      taskResult: JSON.stringify({
        assets: [asset],
        startedAt: Date.now() - 31 * 60 * 1000,
      }),
    })
    .where(eq(schema.aiTask.id, id));
  assert.equal((await refreshGeneration(userId, id))?.status, 'failed');
  assert.equal(await getBalance(userId), 2000);
});
