import { getDashboardBundle } from '@/lib/store';
import { TvDashboard } from '@/components/tv/TvDashboard';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const bundle = await getDashboardBundle();
  return <TvDashboard initialBundle={bundle} />;
}
