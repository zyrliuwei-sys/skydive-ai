type Credentials = { email: string; password: string };

// Password managers can change the inputs without dispatching a change event.
// Snapshot both values before any state update can re-render the inputs.
export function syncSignInFields(
  form: {
    state: { values: Credentials };
    setFieldValue: (field: keyof Credentials, value: string) => void;
  },
  inputs: FormData
) {
  const email = inputs.get('email');
  const password = inputs.get('password');
  const values = {
    email: typeof email === 'string' ? email.trim() : '',
    password: typeof password === 'string' ? password : '',
  };
  for (const name of ['email', 'password'] as const) {
    if (values[name] !== form.state.values[name]) {
      form.setFieldValue(name, values[name]);
    }
  }
}
