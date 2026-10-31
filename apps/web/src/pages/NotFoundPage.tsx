import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';

export default function NotFoundPage() {
  return (
    <section className="page-card">
      <span className="eyebrow">404</span>
      <h1>ไม่พบหน้าที่คุณต้องการ</h1>
      <p>ลิงก์นี้อาจไม่ถูกต้อง กรุณากลับไปยังหน้าหลักเพื่อเริ่มต้นอีกครั้ง</p>
      <Button asChild>
        <Link to="/">กลับหน้าหลัก</Link>
      </Button>
    </section>
  );
}
