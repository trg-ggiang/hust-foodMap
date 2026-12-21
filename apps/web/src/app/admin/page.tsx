import { RestaurantAdmin } from '@/features/admin/restaurant-admin';
import { requestLanguage } from '@/lib/server/language';
import { pageText } from '@/lib/page-text';
import './admin.css';

export async function generateMetadata() {
  return {
    ...pageText('/admin', await requestLanguage()),
    robots: { index: false, follow: false },
  };
}

export default function AdminPage() {
  return <RestaurantAdmin />;
}
