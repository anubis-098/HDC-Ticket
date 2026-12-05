import { useEffect, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { landingCopy, PublicLanguageContext, publicLanguageKey, readPublicLanguage, type PublicLanguage } from '@/app/public-language';

export function PublicLayout() {
  const { pathname } = useLocation();
  const isLanding = pathname === '/';
  const isUserProfile = /^\/user\/profile\/?$/i.test(pathname);
  const isStaffLogin = /^\/it\/login\/?$/i.test(pathname);
  const isTracking = /^\/track(?:\/|$)/i.test(pathname);
  const isReport = /^\/report(?:\/|$)/i.test(pathname);
  const [language, setLanguage] = useState(readPublicLanguage);
  const copy = landingCopy[language];

  useEffect(() => {
    const previousLanguage = document.documentElement.lang;
    const previousTitle = document.title;
    document.documentElement.lang = language;
    document.title = copy.title;
    return () => {
      document.documentElement.lang = previousLanguage;
      document.title = previousTitle;
    };
  }, [language, copy.title]);

  function selectLanguage(value: PublicLanguage) {
    setLanguage(value);
    try {
      localStorage.setItem(publicLanguageKey, value);
    } catch {
      // The language remains available for this visit when storage is blocked.
    }
  }

  return (
    <div className={isLanding ? 'site-shell site-shell-landing' : 'site-shell'}>
      <a href="#main-content" className="skip-link">
        {copy.skip}
      </a>
      <header className="site-header">
        <Link to="/" className="brand" aria-label={copy.home}>
          <img className="brand-logo" src="/brand/cj-logistics.svg" alt="CJ Logistics" width="145" height="50" />
          <span className="brand-title">Help desk</span>
        </Link>
        <div className="site-header-actions">
          <Button asChild variant="ghost" className="site-user-link">
            <Link to="/user/profile">
              <span>{language === 'en' ? 'For users' : 'สำหรับผู้ใช้งาน'}</span>
              <ArrowUpRight size={18} aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild variant="ghost" className="site-staff-link">
            <Link to="/it/login">
              <span>
                {copy.staff}{' '}
                {!isLanding && !isUserProfile && !isStaffLogin && !isTracking && !isReport && (
                  <span className="desktop-label">| เข้าสู่ระบบ</span>
                )}
              </span>
              <ArrowUpRight size={18} aria-hidden="true" />
            </Link>
          </Button>
          {isLanding && (
            <div className="landing-language-switch" data-language={language} role="group"
              aria-label={language === 'th' ? 'เลือกภาษา' : 'Choose language'}>
              <span className="landing-language-thumb" aria-hidden="true" />
              <button type="button" lang="th" aria-label="ภาษาไทย" aria-pressed={language === 'th'}
                onClick={() => selectLanguage('th')}>TH</button>
              <button type="button" lang="en" aria-label="English" aria-pressed={language === 'en'}
                onClick={() => selectLanguage('en')}>EN</button>
            </div>
          )}
        </div>
      </header>
      <main id="main-content">
        <PublicLanguageContext value={language}><Outlet /></PublicLanguageContext>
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
