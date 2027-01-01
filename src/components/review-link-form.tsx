'use client';
import { useRef, useState } from 'react';
import { Copy, LoaderCircle, Mail, MessageCircle } from 'lucide-react';
import { invitationMessage, reviewLinkSchema, whatsappNumber } from '@/lib/review-request';
type Invitation = { name: string; link: string; text: string; phone: string | null; email: string };
export function ReviewLinkForm({ trips }: { trips: string[] }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const tripInput = useRef<HTMLInputElement>(null);
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setInvitation(null); setCopied(false);
    const raw = Object.fromEntries(new FormData(event.currentTarget).entries()) as Record<string, string>;
    const parsed = reviewLinkSchema.safeParse(raw);
    if (!parsed.success) { setError(parsed.error.issues[0].message); return; }
    const phone = raw.phone.trim() ? whatsappNumber(raw.phone) : null;
    if (raw.phone.trim() && !phone) { setError('Please check the WhatsApp number.'); return; }
    setBusy(true);
    try {
      // Contact details stay in this browser; only the name and trip go into the link.
      const response = await fetch('/api/review-links', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(parsed.data) });
      const body = await response.json();
      if (!response.ok) setError(body.error || 'The link could not be created.');
      else setInvitation({ name: parsed.data.name, link: body.link, text: invitationMessage(parsed.data.name, parsed.data.trip, body.link), phone, email: raw.email.trim() });
    } catch { setError('The link could not be created. Please check your connection.'); }
    finally { setBusy(false); }
  }
  async function copy(link: string) {
    try {
      // The HTML copy pastes as a clickable link in email and documents; chat apps use the plain address.
      if ('ClipboardItem' in window) await navigator.clipboard.write([new ClipboardItem({
        'text/plain': new Blob([link], { type: 'text/plain' }), 'text/html': new Blob([`<a href="${link}">${link}</a>`], { type: 'text/html' }),
      })]);
      else await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch { setError('Copying is blocked in this browser. Select the link and copy it.'); }
  }
  return <form className="enquiry-form" onSubmit={submit}>
    <div className="form-grid"><label>Customer name<input name="name" required maxLength={60} autoComplete="off"/></label>
    <div><label>Trip they took<input ref={tripInput} name="trip" required maxLength={120} autoComplete="off" placeholder="Type any trip, e.g. Durban, March 2025"/></label>
      {trips.length > 0 && <div className="trip-suggestions"><span>Or use a recent trip:</span>{trips.map((trip) => <button key={trip} type="button" onClick={() => { tripInput.current!.value = trip; tripInput.current!.focus(); }}>{trip}</button>)}</div>}</div>
    <label>WhatsApp number <span className="optional">(optional)</span><input name="phone" type="tel" maxLength={22} autoComplete="off" placeholder="e.g. 064 058 4396"/></label>
    <label>Email address <span className="optional">(optional)</span><input name="email" type="email" maxLength={254} autoComplete="off"/></label></div>
    <button className="button button-booking full-width review-link-submit" type="submit" disabled={busy}>{busy ? <><LoaderCircle className="spinner" size={18}/> Creating link…</> : 'Create Review Link'}</button>
    <p className="small muted form-note">Nothing is sent until you send it yourself. Links work for 60 days.</p>
    {error && <p role="alert" className="field-error">{error}</p>}
    {invitation && <div role="status" className="form-status"><p>The link for {invitation.name} is ready.</p><p className="review-link-url"><a href={invitation.link} target="_blank" rel="noopener noreferrer">{invitation.link}</a></p><div className="review-link-actions">
      <a className="button" href={`https://wa.me/${invitation.phone || ''}?text=${encodeURIComponent(invitation.text)}`} target="_blank" rel="noopener noreferrer">Open WhatsApp <MessageCircle size={18}/></a>
      <a className="button" href={`mailto:${encodeURIComponent(invitation.email)}?subject=${encodeURIComponent('How was your trip with DDTC?')}&body=${encodeURIComponent(invitation.text)}`}>Open Email <Mail size={18}/></a>
      <button className="button" type="button" onClick={() => copy(invitation.link)}>{copied ? 'Link Copied' : 'Copy Link'} <Copy size={18}/></button></div></div>}
  </form>;
}
