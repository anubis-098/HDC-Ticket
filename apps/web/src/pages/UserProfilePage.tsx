import { Button } from '@/components/ui/button';
import { useUserSession } from '@/features/tracking/user-api';
import ItLoginPage from './ItLoginPage';
import ItProfilePage from './ItProfilePage';

export default function UserProfilePage() {
  const session = useUserSession();
  if (session.isPending) return <p className="it-loading">กำลังตรวจสอบบัญชี…</p>;
  if (session.isError) return <section className="page-card" role="alert">
    <p>ตรวจสอบบัญชีผู้ใช้งานไม่สำเร็จ</p>
    <Button onClick={() => void session.refetch()}>ลองอีกครั้ง</Button>
  </section>;
  return session.data?.user ? <ItProfilePage userMode /> : <ItLoginPage userMode />;
}
