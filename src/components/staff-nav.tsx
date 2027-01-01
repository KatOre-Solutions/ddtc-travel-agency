'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
const links = [['/staff/review-links', 'Ask for a review'], ['/staff/reviews', 'Approve reviews']];
export function StaffNav() {
  const pathname = usePathname();
  const router = useRouter();
  async function signOut() {
    try { await fetch('/api/staff-session', { method: 'DELETE' }); } finally { router.refresh(); }
  }
  return <nav className="container staff-nav" aria-label="Staff">{links.map(([href, label]) => <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}>{label}</Link>)}<button type="button" onClick={signOut}>Sign out</button></nav>;
}
