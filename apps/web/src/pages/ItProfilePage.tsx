import { userImageUrl, userRequest, userSessionKey } from '@/features/tracking/user-api';
import type { ItUser } from '@/features/it/types';
import '@/features/it/accounts.css';
import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, KeyRound, LogOut, Mail, Shield, UserRound } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/features/it/AccountProfile';
import ImageCropDialog from '@/features/it/ImageCropDialog';
import { imageUrl } from '@/features/it/api';
import { me, profile, request, uploadImage } from '@/features/it/api';
import { roleLabel } from '@/features/it/types';

const presenceItems = [['ONLINE', 'Online', 'พร้อมรับการแจ้งเตือน'], ['AWAY', 'Away', 'พักชั่วคราว'], ['OFFLINE', 'Offline', 'ไม่พร้อมใช้งาน']] as const;

export default function ItProfilePage({ userMode = false }: { userMode?: boolean } = {}) {
  const client = useQueryClient(); const navigate = useNavigate();
  const identityKey = userMode ? userSessionKey : ['it-me'];
  const identity = useQuery({ queryKey: identityKey, queryFn: () => userMode ? userRequest<{ user: ItUser; centrallyManaged?: boolean }>('/auth/me') : me() });
  const [bio, setBio] = useState<string | null>(null);
  const profileImage = userMode ? userImageUrl : imageUrl;
  const [name, setName] = useState<string | null>(null); const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false); const [currentPassword, setCurrentPassword] = useState(''); const [password, setPassword] = useState(''); const [crop, setCrop] = useState<{ file: File; kind: 'avatar' | 'cover' } | null>(null);
  const banner = useRef<HTMLDivElement>(null);
  const [coverAspect, setCoverAspect] = useState(3.2);
  useEffect(() => {
    if (!identity.data || !banner.current) return;
    const observer = new ResizeObserver(() => {
      const bounds = banner.current?.getBoundingClientRect();
      if (bounds?.height) setCoverAspect(bounds.width / bounds.height);
    });
    observer.observe(banner.current);
    return () => observer.disconnect();
  }, [identity.data]);
  async function save(data: object) {
    setBusy(true);
    try {
      const result = userMode
        ? await userRequest<{ user: ItUser }>('/profile', { method: 'POST', body: JSON.stringify(data) })
        : await profile(data);
      client.setQueryData(identityKey, { ...identity.data, ...result });
      await client.invalidateQueries({ queryKey: userMode ? ['user-reactions'] : ['it', 'directory'] });
      setMessage('บันทึกโปรไฟล์แล้ว');
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function choose(file: File | undefined, kind: 'avatar' | 'cover') { if (file) setCrop({ file, kind }); }
  async function completeCrop(file: File) { if (!crop) return; const kind = crop.kind; setCrop(null); setBusy(true); try { const image = await uploadImage(file, userMode ? 'user' : 'it'); await save(kind === 'avatar' ? { avatarId: image.id } : { coverId: image.id }); } catch (e) { setMessage((e as Error).message); } finally { setBusy(false); } }
  async function changePassword(event: React.FormEvent) { event.preventDefault(); setBusy(true); try { await request(`/accounts/${identity.data!.user.id}/password`, { method: 'POST', body: JSON.stringify({ currentPassword, password }) }); client.clear(); navigate('/it/login'); } catch (error) { setMessage((error as Error).message); } finally { setBusy(false); } }
  async function signOut() {
    setBusy(true);
    try {
      await userRequest('/auth/logout', { method: 'POST', body: '{}' });
      client.removeQueries({ queryKey: ['user-reactions'] });
      client.setQueryData(userSessionKey, null);
      navigate('/', { replace: true });
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!identity.data) return null;
  const user = identity.data.user;
  const central = identity.data.centrallyManaged;
  return <div className="profile-page">
    <div className="profile-page-heading">
      <div><span className="it-overline">ACCOUNT SETTINGS</span><h1>โปรไฟล์ของฉัน</h1>
        <p>{userMode ? 'ปรับแต่งข้อมูลที่แสดงในหน้าติดตามงาน' : 'ปรับแต่งข้อมูลที่ทีม IT จะเห็นในระบบและแชท'}</p></div>
      {userMode && <div className="user-profile-actions">
        <Button asChild variant="outline"><Link to="/track">ติดตามงาน</Link></Button>
        <Button type="button" variant="ghost" className="user-profile-sign-out" disabled={busy} onClick={() => void signOut()}>
          <LogOut size={16} aria-hidden="true" /> ออกจากระบบ
        </Button>
      </div>}
    </div>
    {message && <p role="status" className="account-notice">{message}</p>}
    <section className="profile-hero"><div ref={banner} className="profile-hero-banner" style={user.coverId ? { backgroundImage: `linear-gradient(125deg, #003b67cc, #0075ad99), url(${profileImage(user.coverId)})` } : undefined}><span>CJ Logistics · IT Help desk</span><label className="profile-cover-upload"><Camera size={15} /> เปลี่ยนภาพหน้าปก<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={(e) => choose(e.target.files?.[0], 'cover')} /></label></div><div className="profile-hero-body"><div className="profile-hero-avatar"><Avatar user={user} avatarUrl={user.avatarId ? profileImage(user.avatarId) : undefined} coverUrl={user.coverId ? profileImage(user.coverId) : undefined} /><label className="profile-camera" title="เปลี่ยนรูปโปรไฟล์" aria-label="เปลี่ยนรูปโปรไฟล์"><Camera size={16} /><input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={(e) => choose(e.target.files?.[0], 'avatar')} /></label></div><div className="profile-identity"><h2>{user.fullName}</h2><p>@{user.username}</p><div className="profile-chips"><span><Shield size={14} /> {roleLabel[user.role]}</span><span><i className={`presence-dot presence-${user.presence ?? 'OFFLINE'}`} /> {user.presence ?? 'OFFLINE'}</span></div></div><div className="profile-hero-actions"><Button variant="outline" disabled={busy || !user.avatarId} onClick={() => void save({ avatarId: null })}>ลบรูปโปรไฟล์</Button>{user.coverId && <Button variant="outline" disabled={busy} onClick={() => void save({ coverId: null })}>ลบภาพหน้าปก</Button>}</div></div></section>
    <div className="profile-settings-grid">
      <section className="profile-panel">
        <header><span className="profile-panel-icon"><UserRound size={18} /></span>
          <div><h2>ข้อมูลโปรไฟล์</h2><p>{userMode ? 'ข้อความแนะนำตัวจะแสดงบนการ์ดโปรไฟล์' : 'ข้อมูลนี้จะแสดงกับเพื่อนร่วมทีมในแชท'}</p></div>
        </header>
        <form onSubmit={(event) => {
          event.preventDefault();
          if (userMode || !central) void save({
            ...(!central && { fullName: name ?? user.fullName }),
            ...(userMode && { profileBio: bio ?? user.profileBio ?? '' }),
          });
        }}>
          <label>ชื่อที่แสดง<input required readOnly={central} maxLength={120} value={name ?? user.fullName} onChange={(e) => setName(e.target.value)} /></label>
          {userMode && <label>ข้อความแนะนำตัว<textarea rows={3} maxLength={180} value={bio ?? user.profileBio ?? ''} onChange={(e) => setBio(e.target.value)} /></label>}
          <div className="profile-readonly-grid">
            <div><small>Username</small><strong>{user.username}</strong></div>
            <div><small>รหัสพนักงาน</small><strong>{user.employeeId || '—'}</strong></div>
            <div><small>อีเมล</small><strong>{user.email || 'ไม่ได้ระบุ'}</strong></div>
          </div>
          {central && !userMode && <p>แก้ไขชื่อบัญชีและรหัสผ่านที่ HDC Data Center</p>}
          {(userMode || !central) && <Button disabled={busy}>บันทึกโปรไฟล์</Button>}
        </form>
      </section>
      <section className="profile-panel"><header><span className="profile-panel-icon"><Mail size={18} /></span><div><h2>สถานะการใช้งาน</h2><p>เลือกสถานะที่จะแสดงให้ทีมเห็น</p></div></header><div className="profile-presence-list">{presenceItems.map(([value, label, detail]) => <button type="button" key={value} className={user.presence === value ? 'selected' : ''} disabled={busy} onClick={() => void save({ presence: value })}><i className={`presence-dot presence-${value}`} /><span><strong>{label}</strong><small>{detail}</small></span>{user.presence === value && <b>✓</b>}</button>)}</div></section>
      {!central && !userMode && <section className="profile-panel profile-password-panel"><header><span className="profile-panel-icon"><KeyRound size={18} /></span><div><h2>รหัสผ่าน</h2><p>เปลี่ยนรหัสผ่านเพื่อรักษาความปลอดภัยของบัญชี</p></div></header><form onSubmit={changePassword}><div className="profile-password-fields"><label>รหัสผ่านปัจจุบัน<input type="password" required maxLength={128} autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} /></label><label>รหัสผ่านใหม่<input type="password" required minLength={10} maxLength={128} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label></div><p className="profile-password-note">อย่างน้อย 10 ตัวอักษร · หลังเปลี่ยนรหัสผ่าน ระบบจะออกจากระบบทุกอุปกรณ์</p><Button disabled={busy}>เปลี่ยนรหัสผ่าน</Button></form></section>}
    </div>
    {crop && <ImageCropDialog file={crop.file} aspect={crop.kind === 'cover' ? coverAspect : 1} title={crop.kind === 'cover' ? 'ครอปภาพหน้าปก' : 'ครอปรูปโปรไฟล์'} onCancel={() => setCrop(null)} onComplete={(file) => void completeCrop(file)} />}
  </div>;
}
