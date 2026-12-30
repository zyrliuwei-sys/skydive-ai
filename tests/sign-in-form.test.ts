import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FormApi } from '@tanstack/react-form';
import { z } from 'zod';

import { syncSignInFields } from '../src/routes/(auth)/-sign-in-form';

function loginForm() {
  const submissions: { email: string; password: string }[] = [];
  const form = new FormApi({
    defaultValues: { email: 'old@example.test', password: 'old value' },
    validators: {
      onSubmit: z.object({ email: z.email(), password: z.string().min(1) }),
    },
    onSubmit: ({ value }) => {
      submissions.push(value);
    },
  });
  return { form, submissions };
}

test('sign-in submits autofilled credentials even without change events', async () => {
  const { form, submissions } = loginForm();
  const inputs = new FormData();
  inputs.set('email', '  new@example.test  ');
  inputs.set('password', '  keep whitespace  ');
  syncSignInFields(form, inputs);
  await form.handleSubmit();
  assert.deepEqual(submissions, [
    { email: 'new@example.test', password: '  keep whitespace  ' },
  ]);
});

test('clearing a saved password cannot submit the previous value', async () => {
  const { form, submissions } = loginForm();
  const inputs = new FormData();
  inputs.set('email', 'new@example.test');
  inputs.set('password', '');
  syncSignInFields(form, inputs);
  await form.handleSubmit();
  assert.equal(submissions.length, 0);
  assert.equal(form.state.values.password, '');
});
