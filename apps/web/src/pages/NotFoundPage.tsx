import { usePublicLanguage } from '@/app/public-language';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';

export default function NotFoundPage() {
  const { t } = usePublicLanguage();
  return (
    <section className="page-card">
      <span className="eyebrow">404</span>
      <h1>{t("ไม่พบหน้าที่คุณต้องการ", "Page not found")}</h1>
      <p>{t("ลิงก์นี้อาจไม่ถูกต้อง กรุณากลับไปยังหน้าหลักเพื่อเริ่มต้นอีกครั้ง", "This link may be incorrect. Return to the home page to start again.")}</p>
      <Button asChild>
        <Link to="/">{t("กลับหน้าหลัก", "Back to home")}</Link>
      </Button>
    </section>
  );
}
