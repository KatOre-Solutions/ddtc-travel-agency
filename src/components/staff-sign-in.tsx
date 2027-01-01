'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
export function StaffSignIn() {
  const router = useRouter();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setBusy(true);
    const passcode = new FormData(event.currentTarget).get('passcode');
    try {
      const response = await fetch('/api/staff-session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ passcode }) });
      if (response.ok) { router.refresh(); return; }
      setError((await response.json()).error || 'You could not be signed in.');
    } catch { setError('You could not be signed in. Please check your connection.'); }
    setBusy(false);
  }
  return <form className="enquiry-form" onSubmit={submit}>
    <div className="form-grid"><label className="span-two">Team passcode<input name="passcode" type="password" required autoComplete="current-password"/></label></div>
    <button className="button full-width review-link-submit" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign In'}</button>
    {error && <p role="alert" className="field-error">{error}</p>}
  </form>;
}
