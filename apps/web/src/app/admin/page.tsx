import { RestaurantAdmin } from '@/features/admin/restaurant-admin';
import './admin.css';

export const metadata = {
  title: '店舗管理 | HUST FoodMap',
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return <RestaurantAdmin />;
}
