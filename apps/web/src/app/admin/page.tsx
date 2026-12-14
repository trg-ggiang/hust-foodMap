import { RestaurantAdmin } from '@/features/admin/restaurant-admin';
import './admin.css';

export const metadata = {
  title: 'Quản lý quán | HUST FoodMap',
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return <RestaurantAdmin />;
}
