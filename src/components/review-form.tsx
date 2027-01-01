'use client';
import Link from 'next/link';
import { useState } from 'react';
import { ArrowUpRight, Check, LoaderCircle, MessageCircle, Star } from 'lucide-react';
import { reviewMessage, reviewSubmissionSchema } from '@/lib/review-request';
import { whatsapp } from '@/lib/site';
type Props = { token: string; name: string; trip: string; reference: string; onlineEnabled: boolean };
export function ReviewForm({ token, name, trip, reference, onlineEnabled }: Props) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [rating, setRating] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [whatsappUrl, setWhatsappUrl] = useState('');
  const [sent, setSent] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage(''); setWhatsappUrl('');
    const form = event.currentTarget;
    const raw = Object.fromEntries(new FormData(form).entries());
    const result = reviewSubmissionSchema.safeParse({ ...raw, publish: raw.publish === 'on' });
    if (!result.success) {
      const issues: Record<string, string> = {};
      for (const issue of result.error.issues) { issues[String(issue.path[0])] ??= issue.message; }
      setErrors(issues);
      for (const field of form.querySelectorAll<HTMLElement>('[name]')) { if (issues[field.getAttribute('name')!]) { field.focus(); break; } }
      return;
    }
    setErrors({});
    const link = whatsapp(reviewMessage(result.data, trip, reference));
    if (!onlineEnabled) { setWhatsappUrl(link); setMessage('Your review is ready. Open WhatsApp to check it and send it to DDTC.'); return; }
    setBusy(true);
    try {
      const response = await fetch('/api/review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...result.data, token }) });
      const body = await response.json();
      if (response.ok) setSent(true);
      else { setMessage(body.error || 'We couldn’t send your review. Please try WhatsApp instead.'); if (response.status !== 409) setWhatsappUrl(link); }
    } catch { setMessage('The review could not be sent. Please check your connection or send it on WhatsApp.'); setWhatsappUrl(link); }
    finally { setBusy(false); }
  }
  // Once a field shows an error, recheck it as the customer types so the error clears when it is fixed.
  function recheck(event: React.FormEvent<HTMLFormElement>) {
    const { name: field, value } = event.target as HTMLInputElement;
    if (!errors[field] || !(field in reviewSubmissionSchema.shape)) return;
    if (reviewSubmissionSchema.shape[field as keyof typeof reviewSubmissionSchema.shape].safeParse(value).success) setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== field)));
  }
  const fieldError = (field: string) => errors[field] ? <span className="field-error" id={`${field}-error`}>{errors[field]}</span> : null;
  const attrs = (field: string) => ({ 'aria-invalid': !!errors[field], 'aria-describedby': errors[field] ? `${field}-error` : undefined });
  if (sent) return <div role="status" className="enquiry-form"><div className="form-status success"><Check size={20}/><p>Thank you. Your review has been sent to DDTC. The team reads each review before it can appear on the website.</p></div></div>;
  return <form className="enquiry-form" onSubmit={submit} onChange={recheck} noValidate>
    <div className="form-heading"><h2>{trip}</h2><p>Tell us what the journey was like, in your own words.</p></div>
    <fieldset className="rating-field" aria-describedby={errors.rating ? 'rating-error' : undefined}><legend>Your rating</legend><div className="rating-options">{[1, 2, 3, 4, 5].map((value) => <label key={value}><input type="radio" name="rating" value={value} checked={rating === value} onChange={() => setRating(value)} aria-label={`${value} out of 5 stars`}/><Star size={30} fill={value <= rating ? 'currentColor' : 'none'} aria-hidden="true"/></label>)}</div>{fieldError('rating')}</fieldset>
    <div className="form-grid"><label className="span-two">Your review<textarea name="review" rows={6} maxLength={2000} required placeholder="What did you enjoy? How did the DDTC team look after you?" {...attrs('review')}/>{fieldError('review')}</label>
    <label className="span-two">Name to show with your review<input name="name" autoComplete="name" defaultValue={name} maxLength={60} required {...attrs('name')}/>{fieldError('name')}</label></div>
    <div className="honeypot" aria-hidden="true"><label>Leave this field empty<input name="website" tabIndex={-1} autoComplete="off"/></label></div>
    <label className="consent"><input name="publish" type="checkbox"/><span>DDTC may publish my review, this name and my rating on its website. Leave this unticked to share it with DDTC only. <Link href="/privacy">Read the privacy information.</Link></span></label>
    <button className="button button-booking full-width" type="submit" disabled={busy}>{busy ? <><LoaderCircle className="spinner" size={18}/> Sending review…</> : onlineEnabled ? <>Send My Review <ArrowUpRight size={18}/></> : <>Prepare WhatsApp Review <MessageCircle size={18}/></>}</button>
    {message && <div role="status" className="form-status"><p>{message}</p>{whatsappUrl && <a className="button" href={whatsappUrl} target="_blank" rel="noopener noreferrer">Open WhatsApp <ArrowUpRight size={18}/></a>}</div>}
  </form>;
}
