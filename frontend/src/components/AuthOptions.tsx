import { useState } from 'react';
import { request } from '../lib/authApi';

export function SocialButtons({ providers, agreedToTerms }: Readonly<{ providers: string[]; agreedToTerms?: boolean }>) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function start(provider: string) {
    setBusy(true);
    try {
      const mode = agreedToTerms === undefined ? 'login' : 'signup';
      const { url } = await request<{ url: string }>('/auth/oauth/' + provider, {
        method: 'POST', body: JSON.stringify({ mode, agreedToTerms }),
      });
      location.assign(url);
    } catch {
      setBusy(false);
      setError('Could not connect. Please try again.');
    }
  }
  if (!providers.length) return null;
  return <div className="grid gap-3">
    {providers.map(provider => (
      <button type="button" key={provider} disabled={busy || agreedToTerms === false}
        className="rounded-lg border border-white/20 py-3 disabled:opacity-50 hover:bg-white/5"
        onClick={() => start(provider)}>
        Continue with {provider === 'github' ? 'GitHub' : 'Google'}
      </button>
    ))}
    {error && <p role="alert">{error}</p>}
  </div>;
}

export function Recovery({ reset }: Readonly<{ reset: boolean }>) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [done, setDone] = useState(false);
  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const token = new URLSearchParams(location.hash.slice(1)).get('reset');
    try {
      const result = await request<{ message: string }>(reset ? '/auth/reset' : '/auth/forgot', {
        method: 'POST', body: JSON.stringify(reset ? { token, password: value } : { email: value }),
      });
      if (reset) history.replaceState({}, '', '/reset');
      setMessage(reset ? 'Password changed. Sign in with your new password.' : result.message);
      setDone(true);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  }
  return <main className="min-h-screen grid place-items-center bg-[#0a0a0f] text-white p-6">
    <form className="grid gap-5 w-full max-w-sm" onSubmit={submit}>
      <h1 className="text-2xl font-semibold">Reset your password</h1>
      {!done && <>
        <label>{reset ? 'New password' : 'Email address'}
          <input required type={reset ? 'password' : 'email'} autoComplete={reset ? 'new-password' : 'email'}
            value={value} onChange={e => setValue(e.target.value)}
            className="mt-2 w-full rounded-lg border border-white/20 bg-white/5 p-3" />
        </label>
        <button disabled={busy} className="rounded-lg bg-[#6554db] p-3">
          {reset ? 'Change password' : 'Send reset link'}
        </button>
      </>}
      {message && <output>{message}</output>}
      <a className="text-[#b7acff] underline" href="/login">Back to login</a>
    </form>
  </main>;
}
