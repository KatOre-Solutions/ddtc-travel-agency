'use client';
import { useState } from 'react';
import { ReviewRating } from '@/components/review-rating';
import type { StoredReview } from '@/lib/review-store';
import type { CustomerReview } from '@/lib/reviews';
const groups = [['pending', 'Waiting for approval'], ['approved', 'On the website'], ['hidden', 'Hidden']] as const;
export function ReviewApproval({ initial }: { initial: StoredReview[] | null }) {
  const [reviews, setReviews] = useState(initial ?? []);
  const [error, setError] = useState(initial ? '' : 'Reviews could not be reached. Press Refresh to try again.');
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState('');
  async function send(change: { reference?: string; status?: string } = {}) {
    setError(''); setBusy(true);
    try {
      const response = await fetch('/api/staff-reviews', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(change) });
      const body = await response.json();
      if (response.ok) { setReviews(body.reviews); setConfirming(''); } else setError(body.error || 'Something went wrong. Please try again.');
    } catch { setError('Reviews could not be reached. Please check your connection.'); }
    finally { setBusy(false); }
  }
  return <div className="review-approval"><div className="review-link-actions"><button className="button" type="button" disabled={busy} onClick={() => send()}>Refresh</button></div>{error && <p role="alert" className="field-error">{error}</p>}
    {groups.map(([status, title]) => { const items = reviews.filter((review) => review.status === status); return <section key={status} aria-label={title}><h2>{title} ({items.length})</h2>
      {items.length === 0 && <p className="muted">Nothing here.</p>}
      {items.map((review) => <article className="notice" key={review.reference} aria-label={`Review by ${review.name}`}><h3>{review.name}</h3><p>{review.trip} · {review.position === undefined ? 'sent' : 'added'} {new Date(review.submittedAt).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' })}</p><ReviewRating rating={review.rating as CustomerReview['rating']}/><blockquote>{review.review}</blockquote>
        {!review.publish && <p><strong>Private.</strong> This customer did not give permission to publish.</p>}
        {confirming === review.reference ? <div role="group" aria-label={`Delete the review by ${review.name}`}><p className="delete-warning"><strong>Delete the review by {review.name}?</strong> This can’t be undone. To take it off the website but keep it, use Hide.</p><div className="review-link-actions"><button className="button button-delete" type="button" disabled={busy} onClick={() => send({ reference: review.reference, status: 'deleted' })}>Delete for good</button><button className="button button-quiet" type="button" autoFocus disabled={busy} onClick={() => setConfirming('')}>Keep it</button></div></div>
          : <div className="review-link-actions">{review.publish && status !== 'approved' && <button className="button" type="button" disabled={busy} onClick={() => send({ reference: review.reference, status: 'approved' })}>Approve</button>}{status !== 'hidden' && <button className="button button-quiet" type="button" disabled={busy} onClick={() => send({ reference: review.reference, status: 'hidden' })}>Hide</button>}<button className="button button-quiet button-delete-start" type="button" disabled={busy} onClick={() => setConfirming(review.reference)}>Delete</button></div>}</article>)}
    </section>; })}
  </div>;
}
