// Next can report its own hostname in request.url, so use the host the browser asked for.
const requestHost = (request: Request) => request.headers.get('host') || new URL(request.url).host;
export const requestOrigin = (request: Request) => `${new URL(request.url).protocol}//${requestHost(request)}`;
export function foreignOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin || origin === process.env.NEXT_PUBLIC_SITE_URL) return false;
  return !URL.canParse(origin) || new URL(origin).host !== requestHost(request);
}
export const clientIp = (request: Request) => request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local';

/** Process-local limiter; a public multi-instance deployment also needs a shared one. */
export function createLimiter(max: number, windowMs = 600000) {
  const attempts = new Map<string, { count: number; reset: number }>();
  return {
    blocked(key: string) {
      const now = Date.now();
      for (const [item, value] of attempts) { if (value.reset <= now) attempts.delete(item); }
      return (attempts.get(key)?.count || 0) >= max;
    },
    record(key: string) {
      const entry = attempts.get(key);
      attempts.set(key, { count: (entry?.count || 0) + 1, reset: entry?.reset || Date.now() + windowMs });
    },
  };
}
/** Returns null when the body is too large or is not JSON. */
export async function readJson(request: Request, limit = 16384): Promise<Record<string, unknown> | null> {
  if (Number(request.headers.get('content-length') || 0) > limit) return null;
  try {
    const text = await request.text();
    const body: unknown = text.length > limit ? null : JSON.parse(text);
    return body && typeof body === 'object' && !Array.isArray(body) ? body as Record<string, unknown> : null;
  } catch { return null; }
}
