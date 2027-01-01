import { test } from 'node:test';
import assert from 'node:assert/strict';
import { invitationMessage, reviewMessage, reviewSubmissionSchema, whatsappNumber } from '../src/lib/review-request';
import { foreignOrigin } from '../src/lib/request-guard';
import { createReviewToken, readReviewToken, reviewLinkDays } from '../src/lib/review-token';
import { POST as createLink } from '../src/app/api/review-links/route';
import { POST as signIn, DELETE as signOut } from '../src/app/api/staff-session/route';
import { createStaffSession, staffCookie, staffSessionSeconds, validStaffSession } from '../src/lib/staff-session';
import { POST as submitReview } from '../src/app/api/review/route';

const passcode = 'test-only-passcode';
delete process.env.REVIEW_LOCAL_STORE; delete process.env.FIREBASE_PROJECT_ID;
process.env.REVIEW_LINK_SECRET = 'test-only-secret-that-is-long-enough-to-use';
process.env.REVIEW_STAFF_PASSCODE = passcode;
const customer = { name: 'Test Traveller', trip: 'Gold Reef City Day Out · 21 Nov 2026' };
const review = { name: 'Test T', rating: 4, review: 'A wonderful day out with a caring team.', publish: true };
let sequence = 0;
const request = (path: string, body: unknown, { origin = 'http://127.0.0.1:3000', ip = `review-${sequence++}`, cookie = '' } = {}) => new Request(`http://127.0.0.1:3000${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', origin, 'x-forwarded-for': ip, cookie }, body: JSON.stringify(body) });

test('review tokens hide their contents, expire and reject tampering or a changed secret', () => {
  const now = Date.now();
  const token = createReviewToken(customer, now);
  assert.equal(readReviewToken(token, now)?.trip, customer.trip);
  assert.ok(!Buffer.from(token, 'base64url').toString('latin1').includes('Traveller'));
  assert.equal(readReviewToken(token, now + reviewLinkDays * 86400000), null);
  const bytes = Buffer.from(token, 'base64url');
  for (const index of [0, 12, 30]) { const copy = Buffer.from(bytes); copy[index] ^= 1; assert.equal(readReviewToken(copy.toString('base64url'), now), null); }
  for (const invalid of ['', 'short', '../etc', 'a'.repeat(2000)]) assert.equal(readReviewToken(invalid, now), null);
  const saved = process.env.REVIEW_LINK_SECRET;
  process.env.REVIEW_LINK_SECRET = 'another-test-secret-that-is-long-enough';
  try { assert.equal(readReviewToken(token, now), null); } finally { process.env.REVIEW_LINK_SECRET = saved; }
});
test('the passcode starts a session, and repeated wrong passcodes are blocked', async () => {
  const response = await signIn(request('/api/staff-session', { passcode }));
  const header = response.headers.get('set-cookie')!;
  assert.equal(response.status, 200);
  assert.match(header, /HttpOnly/i); assert.match(header, /SameSite=lax/i);
  assert.ok(!header.includes(passcode));
  assert.match((await signOut(request('/api/staff-session', {}))).headers.get('set-cookie')!, /Max-Age=0/i);
  for (let index = 0; index < 5; index++) assert.equal((await signIn(request('/api/staff-session', { passcode: 'wrong' }, { ip: 'guesser' }))).status, 401);
  assert.equal((await signIn(request('/api/staff-session', { passcode }, { ip: 'guesser' }))).status, 429);
  const now = Date.now(); const session = createStaffSession(now);
  assert.equal(validStaffSession(session, now), true);
  assert.equal(validStaffSession(session, now + staffSessionSeconds * 1000), false);
  assert.equal(validStaffSession(`${now + 9e9}.${session.split('.')[1]}`, now), false);
  for (const invalid of [undefined, '', 'abc', `${now}.`]) assert.equal(validStaffSession(invalid, now), false);
  process.env.REVIEW_STAFF_PASSCODE = 'a-changed-passcode';
  try { assert.equal(validStaffSession(session, now), false); } finally { process.env.REVIEW_STAFF_PASSCODE = passcode; }
});
test('only signed-in staff can create links', async () => {
  const cookie = `other=1; ${staffCookie}=${createStaffSession()}`;
  const created = await createLink(request('/api/review-links', customer, { cookie }));
  assert.equal(created.status, 200);
  const { link } = await created.json();
  assert.equal(readReviewToken(link.split('/review/')[1])?.name, customer.name);
  assert.equal((await createLink(request('/api/review-links', { ...customer, passcode }))).status, 401);
  assert.equal((await createLink(request('/api/review-links', customer, { cookie, origin: 'https://other.example' }))).status, 403);
  assert.equal((await createLink(request('/api/review-links', { name: '', trip: '' }, { cookie }))).status, 400);
  delete process.env.REVIEW_STAFF_PASSCODE;
  try { assert.equal((await createLink(request('/api/review-links', customer, { cookie }))).status, 503); } finally { process.env.REVIEW_STAFF_PASSCODE = passcode; }
});
test('same-site checks use the host the browser asked for, not the server’s own name', () => {
  const from = (origin: string) => foreignOrigin(new Request('http://localhost:3000/api/review', { method: 'POST', headers: { host: '127.0.0.1:3000', origin } }));
  assert.equal(from('http://127.0.0.1:3000'), false);
  assert.equal(from('https://other.example'), true);
  assert.equal(from('null'), true);
});
test('reviews need a valid link and report success only after provider confirmation', async () => {
  const names = ['RESEND_API_KEY', 'ENQUIRY_FROM_EMAIL', 'ENQUIRY_TO_EMAIL'] as const;
  const saved = names.map((name) => process.env[name]);
  const originalFetch = globalThis.fetch;
  const token = createReviewToken(customer);
  for (const name of names) delete process.env[name];
  try {
    assert.equal((await submitReview(request('/api/review', { ...review, token: 'invalid' }))).status, 410);
    assert.equal((await submitReview(request('/api/review', { ...review, token, rating: 6 }))).status, 400);
    assert.equal((await submitReview(request('/api/review', { ...review, token }))).status, 503);
    process.env.RESEND_API_KEY = 'test-local-only'; process.env.ENQUIRY_FROM_EMAIL = 'test@example.com'; process.env.ENQUIRY_TO_EMAIL = 'recipient@example.com';
    globalThis.fetch = async () => new Response('{}', { status: 200 });
    assert.equal((await submitReview(request('/api/review', { ...review, token }))).status, 502);
    globalThis.fetch = async (_input, options) => {
      const { text } = JSON.parse(String(options?.body));
      // The trip comes from the signed link, never from the submitted body.
      assert.ok(text.includes(`Trip: ${customer.trip}`) && !text.includes('Forged'));
      assert.ok(text.includes('May be published on the DDTC website: Yes'));
      return new Response('{"id":"mock"}', { status: 200 });
    };
    assert.equal((await submitReview(request('/api/review', { ...review, token, trip: 'Forged' }))).status, 200);
  } finally {
    globalThis.fetch = originalFetch;
    names.forEach((name, index) => { if (saved[index] === undefined) delete process.env[name]; else process.env[name] = saved[index]; });
  }
});
test('publication is opt-in and customer numbers convert to WhatsApp format', () => {
  const parsed = reviewSubmissionSchema.parse({ ...review, publish: undefined });
  assert.equal(parsed.publish, false);
  assert.ok(reviewMessage(parsed, customer.trip, 'AB12').includes('May be published on the DDTC website: No'));
  for (const bad of [{ rating: 0 }, { rating: 4.5 }, { review: 'Short' }, { website: 'spam' }]) assert.equal(reviewSubmissionSchema.safeParse({ ...review, ...bad }).success, false);
  assert.equal(whatsappNumber('064 058 4396'), '27640584396');
  assert.equal(whatsappNumber('+27 64 058 4396'), '27640584396');
  assert.equal(whatsappNumber('0026771234567'), '26771234567');
  for (const bad of ['12345', 'call me', '064 058']) assert.equal(whatsappNumber(bad), null);
  assert.ok(invitationMessage('Test', 'Durban', 'https://example.com/review/x').endsWith('https://example.com/review/x'));
});
