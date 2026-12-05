import { usePublicLanguage } from '@/app/public-language';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, LockKeyhole } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { login } from '@/features/it/api';
import { userRequest, userSessionKey } from '@/features/tracking/user-api';

export default function ItLoginPage({ userMode = false }: { userMode?: boolean } = {}) {
  const { t } = usePublicLanguage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const data = new FormData(event.currentTarget);
    try {
      const username = String(data.get('username') ?? '');
      const password = String(data.get('password') ?? '');
      if (userMode) {
        await userRequest('/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) });
        await queryClient.invalidateQueries({ queryKey: userSessionKey });
        navigate('/track', { replace: true });
      } else {
        const result = await login(username, password);
        queryClient.setQueryData(['it-me'], result);
        navigate('/it/dashboard', { replace: true });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('เข้าสู่ระบบไม่สำเร็จ', "Could not sign in"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="it-login-wrap">
      <Card className="it-login-card">
        <CardHeader>
          <span className="it-login-icon"><LockKeyhole size={22} /></span>
          <span className="it-overline">{userMode ? 'USER ACCOUNT' : 'IT WORKSPACE'}</span>
          <CardTitle>{userMode ? t('เข้าสู่ระบบผู้ใช้งาน', 'User sign-in') : t("เข้าสู่ระบบเจ้าหน้าที่", "IT staff sign-in")}</CardTitle>
          {!userMode && <p>{t("จัดการและติดตามงานแจ้งปัญหาในที่เดียว", "Manage and track support tickets in one place.")}</p>}
        </CardHeader>
        <CardContent>
          <form onSubmit={(event) => void submit(event)} className="it-login-form">
            <label htmlFor="username">{t("ชื่อผู้ใช้", "Username")}</label>
            <Input id="username" name="username" autoComplete="username" required maxLength={50} disabled={busy} />
            <label htmlFor="password">{t("รหัสผ่าน", "Password")}</label>
            <Input id="password" name="password" type="password" autoComplete="current-password" required disabled={busy} />
            {error && <p className="it-form-error" role="alert">{error}</p>}
            <Button type="submit" disabled={busy}>{busy ? t('กำลังเข้าสู่ระบบ…', "Signing in…") : userMode ? t('เข้าสู่ระบบ', 'Sign in') : t('เข้าสู่ Dashboard', "Sign in to dashboard")} <ArrowRight size={18} /></Button>
          </form>
          <Link to="/" className="it-login-back">{t("กลับหน้าแจ้งปัญหา", "Back to helpdesk")}</Link>
        </CardContent>
      </Card>
    </div>
  );
}
