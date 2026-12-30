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
let calls: { url: string; init: RequestInit }[] = [];
let reply: (url: string, init: RequestInit) => Response;
globalThis.fetch = (async (url: any, init: any = {}) => {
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
  assert.equal(calls.length, 0);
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
