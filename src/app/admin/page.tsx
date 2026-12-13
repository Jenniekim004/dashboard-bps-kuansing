import type { Metadata } from 'next';
import { getAdminSession } from '@/lib/auth';
import { getDashboardBundle } from '@/lib/store';
import { AdminDashboard } from '@/components/admin/AdminDashboard';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Admin CMS – Dashboard TV BPS Kabupaten Kuantan Singingi',
};

export default async function AdminPage() {
  const [session, bundle] = await Promise.all([
    getAdminSession(),
    getDashboardBundle(),
  ]);

  return (
    <AdminDashboard
      initialAuthenticated={session.authenticated}
      initialUser={session.user}
      initialBundle={bundle}
    />
  );
}
