import { ArrowUpRight } from 'lucide-react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';

export function PublicLayout() {
  const isLanding = useLocation().pathname === '/';
  return (
    <div className={isLanding ? 'site-shell site-shell-landing' : 'site-shell'}>
      <a href="#main-content" className="skip-link">
        ข้ามไปเนื้อหาหลัก
      </a>
      <header className="site-header">
        <Link to="/" className="brand" aria-label="CJ Logistics Help desk หน้าหลัก">
          <img className="brand-logo" src="/brand/cj-logistics.svg" alt="CJ Logistics" width="145" height="50" />
          <span className="brand-title">Help desk</span>
        </Link>
        <Button asChild variant="ghost">
          <Link to="/it/login">
            <span>
              สำหรับเจ้าหน้าที่{' '}
              {!isLanding && (
                <span className="desktop-label">| เข้าสู่ระบบ</span>
              )}
            </span>
            <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
        </Button>
      </header>
      <main id="main-content">
        <Outlet />
      </main>
      {!isLanding && (
        <footer className="site-footer">
          <span>IT Helpdesk · CDC & HDC</span>
          <span>ระบบแจ้งปัญหาสำหรับพนักงานภายในองค์กร</span>
        </footer>
      )}
    </div>
  );
}
