import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, LockKeyhole } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { login } from '@/features/it/api';

export default function ItLoginPage() {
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
      const result = await login(String(data.get('username') ?? ''), String(data.get('password') ?? ''));
      queryClient.setQueryData(['it-me'], result);
      navigate('/it/dashboard', { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'เข้าสู่ระบบไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="it-login-wrap">
      <Card className="it-login-card">
        <CardHeader>
          <span className="it-login-icon"><LockKeyhole size={22} /></span>
          <span className="it-overline">IT WORKSPACE</span>
          <CardTitle>เข้าสู่ระบบเจ้าหน้าที่</CardTitle>
          <p>จัดการและติดตามงานแจ้งปัญหาในที่เดียว</p>
        </CardHeader>
        <CardContent>
          <form onSubmit={(event) => void submit(event)} className="it-login-form">
            <label htmlFor="username">ชื่อผู้ใช้</label>
            <Input id="username" name="username" autoComplete="username" required maxLength={50} disabled={busy} />
            <label htmlFor="password">รหัสผ่าน</label>
            <Input id="password" name="password" type="password" autoComplete="current-password" required disabled={busy} />
            {error && <p className="it-form-error" role="alert">{error}</p>}
            <Button type="submit" disabled={busy}>{busy ? 'กำลังเข้าสู่ระบบ…' : 'เข้าสู่ Dashboard'} <ArrowRight size={18} /></Button>
          </form>
          <Link to="/" className="it-login-back">กลับหน้าแจ้งปัญหา</Link>
        </CardContent>
      </Card>
    </div>
  );
}
