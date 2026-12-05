import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Mail, Play, Volume2 } from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { previewSound } from '@/features/chat/sound';
import { readSound, saveSound, soundOptions, type SoundEvent, type SoundId } from '@/features/chat/sound-preferences';
import { me, request } from '@/features/it/api';
import { TicketMailSettings } from '@/features/it/TicketMailSettings';
import './it-settings.css';

const events: { id: SoundEvent; label: string }[] = [
  { id: 'chat', label: 'ข้อความแชทใหม่' },
  { id: 'ticket', label: 'Ticket ใหม่' },
  { id: 'approval', label: 'รายการรออนุมัติ' },
];

type SmtpStatus = {
  active: boolean;
  configured: boolean;
  host: string;
  port: number;
  sender: string;
  allowedHosts: string[];
  allowedPorts: number[];
};

const smtpKey = ['it', 'settings', 'smtp'];
const smtpErrors: Record<string, string> = {
  NOT_CONFIGURED: 'ยังตั้งค่า SMTP ที่เซิร์ฟเวอร์ไม่ครบ',
  TRY_LATER: 'มีการทดสอบเมื่อสักครู่ กรุณาลองอีกครั้ง',
  EDNS: 'เซิร์ฟเวอร์หา DNS ของ SMTP relay ไม่พบ',
  ETIMEDOUT: 'หมดเวลารอการตอบกลับจาก SMTP relay',
  ECONNECTION: 'เซิร์ฟเวอร์เชื่อมต่อ SMTP relay ไม่ได้',
  ETLS: 'เริ่มการเชื่อมต่อ TLS ไม่สำเร็จ',
  EAUTH: 'SMTP relay ไม่ยอมรับการยืนยันตัวตน',
  SEND_FAILED: 'ส่งอีเมลทดสอบไม่สำเร็จ กรุณาตรวจการเชื่อมต่อหรือดูบันทึกของ SMTP relay',
};

export default function ItSettingsPage() {
  const client = useQueryClient();
  const identity = useQuery({ queryKey: ['it-me'], queryFn: me, staleTime: 60_000 });
  const isAdmin = identity.data?.user.role === 'ADMIN';
  const [sounds, setSounds] = useState(() => ({
    chat: readSound('chat'), ticket: readSound('ticket'), approval: readSound('approval'),
  }));
  const [savedSounds, setSavedSounds] = useState(sounds);
  const [soundSaved, setSoundSaved] = useState(false);
  const soundChanged = events.some(({ id }) => sounds[id] !== savedSounds[id]);
  const [audioError, setAudioError] = useState('');
  const smtp = useQuery({
    queryKey: smtpKey,
    queryFn: () => request<SmtpStatus>('/settings/smtp'),
    enabled: isAdmin,
    retry: false,
  });
  const verification = useMutation({
    mutationFn: () => request<{ ok: boolean; code: string }>('/settings/smtp/verify', { method: 'POST', body: '{}' }),
  });
  const testEmail = useMutation({
    mutationFn: (sample: { recipient: string; audience: string }) => request<{ ok: boolean; code: string }>('/settings/smtp/test-email', {
      method: 'POST',
      body: JSON.stringify(sample),
    }),
  });
  const saveSmtp = useMutation({
    mutationFn: (settings: Pick<SmtpStatus, 'host' | 'port' | 'sender' | 'active'>) =>
      request<SmtpStatus>('/settings/smtp', { method: 'PUT', body: JSON.stringify(settings) }),
    onSuccess: (settings) => {
      verification.reset();
      testEmail.reset();
      client.setQueryData(smtpKey, settings);
    },
  });

  if (identity.data?.user.role === 'DEPARTMENT') return <Navigate to="/it/dashboard" replace />;
  if (!identity.data) return null;

  function changeSound(event: SoundEvent, sound: SoundId) {
    setSounds((current) => ({ ...current, [event]: sound }));
    setSoundSaved(false);
    setAudioError('');
  }

  return (
    <div className="it-settings">
      <div className="it-page-head"><div><h1>ตั้งค่าเว็บไซต์</h1></div></div>
      <div className="it-settings-grid">
        <Card>
          <CardHeader>
            <CardTitle><Volume2 size={20} aria-hidden="true" /> เสียงแจ้งเตือน</CardTitle>
            <p>ลองฟังเสียงก่อนบันทึก ค่าที่บันทึกใช้กับเบราว์เซอร์นี้</p>
          </CardHeader>
          <CardContent>
            {events.map(({ id, label }) => (
              <div className="it-settings-sound-row" key={id}>
                <label htmlFor={`sound-${id}`}>{label}</label>
                <select id={`sound-${id}`} value={sounds[id]} onChange={(event) => changeSound(id, event.target.value as SoundId)}>
                  {soundOptions.map((sound) => <option key={sound.id} value={sound.id}>{sound.label}</option>)}
                </select>
                <Button type="button" variant="outline" disabled={sounds[id] === 'silent'} aria-label={`ลองฟังเสียง${label}`}
                  onClick={() => {
                    setAudioError('');
                    void previewSound(sounds[id]).catch(() => setAudioError('เล่นเสียงไม่ได้ กรุณาตรวจการตั้งค่าเสียงของเบราว์เซอร์'));
                  }}><Play size={15} aria-hidden="true" /> ลองฟัง</Button>
              </div>
            ))}
            <div className="it-settings-sound-actions">
              <Button type="button" disabled={!soundChanged} onClick={() => {
                events.forEach(({ id }) => {
                  if (sounds[id] !== savedSounds[id]) saveSound(id, sounds[id]);
                });
                setSavedSounds(sounds);
                setSoundSaved(true);
              }}>บันทึกเสียงแจ้งเตือน</Button>
              {soundSaved && <span role="status">บันทึกเสียงแล้ว</span>}
            </div>
            {audioError && <p role="alert">{audioError}</p>}
          </CardContent>
        </Card>
        {isAdmin && <Card>
          <CardHeader>
            <CardTitle><Mail size={20} aria-hidden="true" /> ตั้งค่า SMTP</CardTitle>
            <p>เลือก relay และอีเมลผู้ส่งที่บริษัทอนุญาต</p>
          </CardHeader>
          <CardContent>
            {smtp.isPending ? <p>กำลังโหลดการตั้งค่า…</p> : smtp.isError ? <p role="alert">อ่านการตั้งค่า SMTP ไม่สำเร็จ</p> : <>
              <form className="it-settings-mail-form" onSubmit={(event) => {
                event.preventDefault();
                const fields = new FormData(event.currentTarget);
                saveSmtp.mutate({
                  host: String(fields.get('host')),
                  port: Number(fields.get('port')),
                  sender: String(fields.get('sender')),
                  active: fields.has('active'),
                });
              }}>
                <label>SMTP relay
                  <select name="host" defaultValue={smtp.data.host} required>
                    {smtp.data.allowedHosts.map((host) => <option key={host}>{host}</option>)}
                  </select>
                </label>
                <label>พอร์ต
                  <select name="port" defaultValue={smtp.data.port} required>
                    {smtp.data.allowedPorts.map((port) => <option key={port} value={port}>{port} · {port === 465 ? 'TLS' : 'STARTTLS'}</option>)}
                  </select>
                </label>
                <label>อีเมลผู้ส่ง
                  <input name="sender" type="email" maxLength={254} required defaultValue={smtp.data.sender} />
                </label>
                <label className="it-settings-mail-toggle">
                  <input name="active" type="checkbox" defaultChecked={smtp.data.active} /> ใช้ SMTP สำหรับส่งแจ้งเตือน
                </label>
                <div className="it-settings-mail-actions">
                  <Button type="submit" disabled={saveSmtp.isPending || verification.isPending || testEmail.isPending}>
                    {saveSmtp.isPending ? 'กำลังบันทึก…' : 'บันทึกการตั้งค่า'}
                  </Button>
                  <Button type="button" variant="outline" disabled={!smtp.data.configured || verification.isPending || saveSmtp.isPending || testEmail.isPending}
                    onClick={() => verification.mutate()}>
                    {verification.isPending ? 'กำลังทดสอบ…' : 'ทดสอบการเชื่อมต่อ'}
                  </Button>
                </div>
                <p className="it-settings-note">ปุ่มทดสอบการเชื่อมต่อจะตรวจ TLS โดยไม่ส่งอีเมล</p>
              </form>
              <form className="it-settings-mail-form it-settings-test-mail" onSubmit={(event) => {
                event.preventDefault();
                const fields = new FormData(event.currentTarget);
                testEmail.mutate({ recipient: String(fields.get('recipient')).trim(), audience: String(fields.get('audience')) });
              }}>
                <label>อีเมลผู้รับทดสอบ
                  <input name="recipient" type="email" maxLength={254} required />
                </label>
                <label>รูปแบบอีเมลทดสอบ
                  <select name="audience" defaultValue="it">
                    <option value="it">IT · Ticket ยังไม่มีผู้รับงาน</option>
                    <option value="manager">Manager · Ticket รออนุมัติ</option>
                  </select>
                </label>
                <div className="it-settings-mail-actions">
                  <Button type="submit" variant="outline"
                    disabled={!smtp.data.configured || testEmail.isPending || saveSmtp.isPending || verification.isPending}>
                    {testEmail.isPending ? 'กำลังส่งอีเมลทดสอบ…' : 'ส่งอีเมลทดสอบ'}
                  </Button>
                </div>
                <p className="it-settings-note">ใช้ค่าจากการบันทึกล่าสุด ทดสอบได้ก่อนเปิดใช้การแจ้งเตือนจริง</p>
              </form>
            </>}
            {saveSmtp.isSuccess && <p className="it-settings-result" data-ok="true">บันทึกการตั้งค่า SMTP แล้ว</p>}
            {saveSmtp.isError && <p role="alert">{saveSmtp.error.message}</p>}
            {verification.isError && <p role="alert">เรียกการทดสอบไม่สำเร็จ กรุณาลองอีกครั้ง</p>}
            {verification.data && !verification.isPending && (
              <p className="it-settings-result" data-ok={verification.data.ok} role="status">
                {verification.data.ok ? 'เชื่อมต่อ SMTP สำเร็จ การทดสอบนี้ไม่มีการส่งอีเมล'
                  : smtpErrors[verification.data.code] ?? `เชื่อมต่อ SMTP ไม่สำเร็จ (${verification.data.code})`}
              </p>
            )}
            {testEmail.isError && <p role="alert">{testEmail.error.message}</p>}
            {testEmail.data && !testEmail.isPending && (
              <p className="it-settings-result" data-ok={testEmail.data.ok} role="status">
                {testEmail.data.ok ? 'SMTP relay รับอีเมลทดสอบแล้ว กรุณาตรวจกล่องจดหมายของผู้รับ'
                  : smtpErrors[testEmail.data.code] ?? 'ส่งอีเมลทดสอบไม่สำเร็จ'}
              </p>
            )}
          </CardContent>
        </Card>}
        {isAdmin && <TicketMailSettings />}
      </div>
    </div>
  );
}
