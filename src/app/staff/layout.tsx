import { StaffNav } from '@/components/staff-nav';
import { staffSignedIn } from '@/lib/staff-session';
export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  return <>{await staffSignedIn() && <StaffNav/>}{children}</>;
}
