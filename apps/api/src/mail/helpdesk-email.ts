type EmailKind = 'unclaimed' | 'approved' | 'approval' | 'receipt' | 'decision';

const copy = {
  unclaimed: { audience: 'IT SUPPORT', badge: 'รอผู้รับงาน', title: 'Ticket ยังไม่มีผู้รับงาน', intro: 'งานพร้อมให้รับแล้ว กรุณาตรวจสอบและรับงานในระบบ Helpdesk', action: 'เปิด Ticket', tint: '#fff3df', accent: '#854b00' },
  approved: { audience: 'IT SUPPORT', badge: 'อนุมัติแล้ว', title: 'Ticket พร้อมให้ IT รับงาน', intro: 'หัวหน้าอนุมัติคำขอแล้ว ทีม IT สามารถเข้ารับงานในระบบ Helpdesk ได้', action: 'เปิด Ticket', tint: '#e7f6ee', accent: '#156046' },
  approval: { audience: 'MANAGER', badge: 'รออนุมัติ', title: 'มี Ticket รอการอนุมัติ', intro: 'กรุณาตรวจสอบรายละเอียดและบันทึกผลการพิจารณาในระบบ Helpdesk', action: 'ไปหน้ารออนุมัติ', tint: '#fff3df', accent: '#854b00' },
  receipt: { audience: 'REQUESTER', badge: 'รับเรื่องแล้ว', title: 'ได้รับแจ้งปัญหาของคุณแล้ว', intro: 'เก็บเลข Ticket นี้ไว้ตรวจสอบสถานะหรือใช้ติดต่อเจ้าหน้าที่ IT', action: 'ติดตาม Ticket', tint: '#e8f3ff', accent: '#0055a3' },
  decision: { audience: 'REQUESTER', badge: 'ผลการพิจารณา', title: 'อัปเดตผลการอนุมัติ Ticket', intro: 'มีการบันทึกผลการพิจารณาคำขอของคุณแล้ว', action: 'ติดตาม Ticket', tint: '#e8f3ff', accent: '#0055a3' },
} satisfies Record<EmailKind, { audience: string; badge: string; title: string; intro: string; action: string; tint: string; accent: string }>;

const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = (value: string) => value.replace(/[&<>"']/g, (char) => entities[char]);

function actionUrl(path?: string) {
  const base = process.env.PUBLIC_APP_URL?.trim();
  if (!path || !base) return undefined;
  try {
    const url = new URL(base);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return undefined;
    return new URL(path, url.origin).href;
  } catch {
    return undefined;
  }
}

export function helpdeskEmail(kind: EmailKind, options: {
  ticketNumber: string;
  ticketTitle?: string;
  detail?: string;
  path?: string;
  test?: boolean;
  waitMinutes?: number;
}) {
  const { audience, badge, title, intro: defaultIntro, action, tint, accent } = copy[kind];
  const intro = kind === 'unclaimed' && options.waitMinutes !== undefined
    ? `งานพร้อมให้รับมาแล้วอย่างน้อย ${options.waitMinutes} นาที กรุณาตรวจสอบและรับงานในระบบ Helpdesk`
    : defaultIntro;
  const { ticketNumber, ticketTitle, detail, test } = options;
  const url = actionUrl(options.path);
  const text = [
    'CJ LOGISTICS | IT HELPDESK',
    test ? 'ตัวอย่างอีเมลทดสอบ' : '',
    title, intro, `Ticket: ${ticketNumber}`,
    ticketTitle ? `หัวข้อ: ${ticketTitle}` : '', detail,
    url ? `${action}: ${url}` : '',
  ].filter(Boolean).join('\n');
  const font = "'Sarabun', Tahoma, Arial, sans-serif";
  const html = `<!doctype html>
<html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>@import url('https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700&display=swap');</style></head>
<body style="margin:0;background:#edf3f9;color:#163457;font-family:${font}">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#edf3f9"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;background:#fff;border:1px solid #dbe6f1;border-radius:14px">
<tr><td><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
<td width="80%" height="6" bgcolor="#006ecd"></td><td width="10%" bgcolor="#ef151e"></td><td width="10%" bgcolor="#ff9700"></td>
</tr></table></td></tr>
<tr><td style="padding:26px 30px;background:#f3f8fe;font-family:${font}">
<strong style="font-size:21px;color:#0060ac">CJ LOGISTICS</strong>
<div style="margin-top:4px;color:#526b83;font-size:12px;font-weight:700">IT HELPDESK &nbsp; / &nbsp; ${audience}</div>
</td></tr>
<tr><td style="padding:27px 30px 30px;font-family:${font}">
${test ? '<p style="margin:0 0 16px;padding:8px 12px;background:#eef5fc;color:#375978;font-size:13px">อีเมลทดสอบ · ข้อมูลตัวอย่าง</p>' : ''}
<span style="display:inline-block;padding:5px 10px;border-radius:6px;background:${tint};color:${accent};font-size:13px;font-weight:700">${badge}</span>
<h1 style="margin:12px 0 7px;color:#163457;font-size:25px;line-height:1.35">${title}</h1>
<p style="margin:0 0 20px;color:#49647d;font-size:15px;line-height:1.65">${intro}</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f8fc;border:1px solid #e0ebf5;border-radius:8px">
<tr><td style="padding:14px 16px;font-family:${font};overflow-wrap:anywhere">
<div style="color:#526b83;font-size:12px;font-weight:700">TICKET</div>
<strong style="font-size:18px;color:#0058a4">${escape(ticketNumber)}</strong>
${ticketTitle ? `<div style="margin-top:6px;font-size:15px">${escape(ticketTitle)}</div>` : ''}
${detail ? `<div style="margin-top:8px;color:#49647d;font-size:14px;line-height:1.5">${escape(detail).replace(/\r?\n/g, '<br>')}</div>` : ''}
</td></tr></table>
${url ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin-top:20px"><tr><td bgcolor="#0066bd" style="border-radius:7px"><a href="${escape(url)}" style="display:inline-block;padding:11px 18px;color:#fff;text-decoration:none;font-family:${font};font-size:14px;font-weight:700">${action} &rarr;</a></td></tr></table>` : ''}
</td></tr>
<tr><td style="padding:15px 30px;border-top:1px solid #e6edf4;color:#526b83;font-family:${font};font-size:12px">CJ Logistics · IT Helpdesk<br>อีเมลแจ้งเตือนอัตโนมัติ</td></tr>
</table></td></tr></table></body></html>`;
  return { subject: `${test ? '[ทดสอบ] ' : ''}${title} · ${ticketNumber}`, text, html };
}
