import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { getPlatformProxy } from 'wrangler';

import { r2FromSettings } from '@/core/storage/r2';
import { envConfigs } from '@/config';
import { runTest } from '@/modules/config/settings-test';

test('native R2 uploads and the admin test share an isolated bucket', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'r2-storage-'));
  const configPath = join(dir, 'wrangler.json');
  await writeFile(
    configPath,
    JSON.stringify({
      name: 'r2-test',
      compatibility_date: '2026-10-01',
      r2_buckets: [{ binding: 'BUCKET', bucket_name: 'test-only' }],
      vars: { R2_BUCKET_NAME: 'test-only' },
    })
  );
  const proxy = await getPlatformProxy({
    configPath,
    persist: false,
    remoteBindings: false,
  });
  const runtime = globalThis as typeof globalThis & { __CF_ENV__?: unknown };
  const previous = runtime.__CF_ENV__;
  const previousSecret = envConfigs.auth_secret;
  envConfigs.auth_secret = crypto.randomUUID();
  t.after(async () => {
    envConfigs.auth_secret = previousSecret;
    runtime.__CF_ENV__ = previous;
    await proxy.dispose();
    await rm(dir, { recursive: true, force: true });
  });
  const settings = {
    r2_use_binding: 'true',
    r2_bucket_name: 'test-only',
    r2_domain: 'https://files.example.test/',
    r2_upload_path: '/uploads/',
  };
  assert.throws(() => r2FromSettings(settings), /BUCKET/);
  runtime.__CF_ENV__ = proxy.env;
  assert.throws(
    () => r2FromSettings({ ...settings, r2_bucket_name: 'wrong' }),
    /BUCKET/
  );
  const provider = r2FromSettings(settings);
  assert(provider);
  const key = 'sample.png';
  assert.equal(await provider.exists({ key }), false);
  const body = Buffer.from('sample');
  const result = await provider.uploadFile({
    key,
    body,
    contentType: 'image/png',
  });
  assert.equal(result.success, true);
  assert.equal(result.url, 'https://files.example.test/uploads/sample.png');
  assert.equal(await provider.exists({ key }), true);
  assert.equal(
    (await provider.uploadFile({ key, body, bucket: 'wrong' })).success,
    false
  );
  const check = await runTest('r2', { filename: 'check.txt' }, settings);
  assert.equal(check.success, true);
  assert(await provider.exists({ key: check.details!.Key }));

  const privateProvider = r2FromSettings({ ...settings, r2_domain: '' });
  assert(privateProvider);
  const file = 'a'.repeat(32) + '.png';
  const uploaded = await privateProvider.uploadFile({
    key: file,
    body,
    contentType: 'image/png',
  });
  assert(uploaded.url);
  assert.equal(uploaded.url, privateProvider.getPublicUrl({ key: file }));
  const signature = new URL(uploaded.url).pathname.split('/').at(-2)!;
  const image = await privateProvider.readSignedImage(file, signature);
  assert.equal(image?.contentType, 'image/png');
  assert.equal(await new Response(image?.body).text(), 'sample');
  assert.equal(
    await privateProvider.readSignedImage(file, '0'.repeat(64)),
    null
  );
  assert.equal(
    await privateProvider.readSignedImage(check.details!.Key, signature),
    null
  );
});
