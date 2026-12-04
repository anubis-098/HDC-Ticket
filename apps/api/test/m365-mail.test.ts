import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTransport } from 'nodemailer';
import { M365MailService } from '../src/mail/m365-mail.service';

vi.mock('nodemailer', () => ({ createTransport: vi.fn() }));

const keys = ['M365_TENANT_ID', 'M365_CLIENT_ID', 'M365_CLIENT_SECRET', 'M365_SENDER_EMAIL',
  'MAIL_TRANSPORT', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_FROM', 'SMTP_USER', 'SMTP_PASSWORD'] as const;
const db = { smtpSetting: { findUnique: vi.fn().mockResolvedValue(null), upsert: vi.fn() } };
const original = Object.fromEntries(keys.map((key) => [key, process.env[key]]));

afterEach(() => {
  for (const key of keys) {
    if (original[key] === undefined) delete process.env[key];
    else process.env[key] = original[key];
  }
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('M365MailService', () => {
  it('sends one fixed test email through the saved SMTP relay even before activation', async () => {
    const stored = { id: 1, active: false, host: 'onerelay.one.th', port: 25, sender: 'helpdesk@example.com' };
    const mail = new M365MailService({ smtpSetting: { findUnique: vi.fn().mockResolvedValue(stored) } } as never);
    const sendMail = vi.fn().mockResolvedValue({ accepted: ['tester@example.com'], rejected: [] });
    vi.mocked(createTransport).mockReturnValue({ sendMail } as unknown as ReturnType<typeof createTransport>);
    await expect(mail.sendSmtpTest({ recipient: 'a@example.com,b@example.com' })).rejects.toThrow();
    await expect(mail.sendSmtpTest({ recipient: 'tester@example.com', audience: 'manager' })).resolves.toEqual({ ok: true, code: 'ACCEPTED' });
    await expect(mail.sendSmtpTest({ recipient: 'tester@example.com' })).resolves.toEqual({ ok: false, code: 'TRY_LATER' });
    expect(sendMail).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      from: stored.sender, to: ['tester@example.com'], subject: expect.stringContaining('[ทดสอบ]'),
      html: expect.stringContaining('MANAGER'),
    }));
  });

  it('persists an approved relay and applies the saved transport to subsequent sends', async () => {
    const settings = { id: 1, active: true, host: 'onerelay.one.th', port: 25, sender: 'helpdesk@example.com' };
    const store = { findUnique: vi.fn().mockResolvedValue(settings), upsert: vi.fn().mockResolvedValue(settings) };
    const mail = new M365MailService({ smtpSetting: store } as never);
    await expect(mail.saveSmtp({ ...settings, host: 'unapproved.example.com' })).rejects.toThrow();
    expect(store.upsert).not.toHaveBeenCalled();
    await expect(mail.saveSmtp(settings)).resolves.toMatchObject({ active: true, configured: true });
    expect(store.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: settings }));
    const sendMail = vi.fn().mockResolvedValue({ accepted: ['it@example.com'], rejected: [] });
    vi.mocked(createTransport).mockReturnValue({ sendMail } as unknown as ReturnType<typeof createTransport>);
    await expect(mail.send('it@example.com', 'Subject', 'Body')).resolves.toBe(true);
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ from: settings.sender }));
  });

  it('verifies SMTP without sending mail and rate-limits repeated checks', async () => {
    for (const key of keys) delete process.env[key];
    process.env.SMTP_HOST = 'relay.example.com';
    process.env.SMTP_FROM = 'helpdesk@example.com';
    const verify = vi.fn().mockResolvedValue(true);
    const sendMail = vi.fn();
    vi.mocked(createTransport).mockReturnValue({ verify, sendMail } as unknown as ReturnType<typeof createTransport>);
    const mail = new M365MailService(db as never);
    await expect(mail.smtpStatus()).resolves.toMatchObject({
      active: false, configured: true, host: 'relay.example.com', port: 25, sender: 'helpdesk@example.com',
    });
    await expect(mail.verifySmtp()).resolves.toEqual({ ok: true, code: 'CONNECTED' });
    await expect(mail.verifySmtp()).resolves.toEqual({ ok: false, code: 'TRY_LATER' });
    expect(verify).toHaveBeenCalledTimes(1);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('requires STARTTLS and sends via the configured port 25 relay without Graph', async () => {
    for (const key of keys) delete process.env[key];
    process.env.MAIL_TRANSPORT = 'smtp';
    process.env.SMTP_HOST = 'relay.example.com';
    process.env.SMTP_FROM = 'helpdesk@example.com';
    const sendMail = vi.fn().mockResolvedValue({ accepted: ['user@example.com'], rejected: [] });
    vi.mocked(createTransport).mockReturnValue({ sendMail } as unknown as ReturnType<typeof createTransport>);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const mail = new M365MailService(db as never);
    await expect(mail.isConfigured()).resolves.toBe(true);
    await expect(mail.send('user@example.com', 'Subject', 'Body')).resolves.toBe(true);
    expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({
      host: 'relay.example.com', port: 25, secure: false, requireTLS: true, auth: undefined,
    }));
    expect(sendMail).toHaveBeenCalledWith({
      from: 'helpdesk@example.com', to: ['user@example.com'], subject: 'Subject', text: 'Body',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not call Microsoft Graph when mail is not configured', async () => {
    for (const key of keys) delete process.env[key];
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await new M365MailService(db as never).send('user@example.com', 'Subject', 'Body');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('gets an app token and sends text email from the configured mailbox', async () => {
    process.env.M365_TENANT_ID = 'tenant';
    process.env.M365_CLIENT_ID = 'client';
    process.env.M365_CLIENT_SECRET = 'secret';
    process.env.M365_SENDER_EMAIL = 'helpdesk@example.com';
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ access_token: 'token' }) })
      .mockResolvedValueOnce({ ok: true, status: 202 });
    vi.stubGlobal('fetch', fetchMock);
    await new M365MailService(db as never).send('user@example.com', 'Subject', 'Body');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe('https://login.microsoftonline.com/tenant/oauth2/v2.0/token');
    expect(fetchMock.mock.calls[1][0]).toBe('https://graph.microsoft.com/v1.0/users/helpdesk%40example.com/sendMail');
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toMatchObject({
      message: { subject: 'Subject', toRecipients: [{ emailAddress: { address: 'user@example.com' } }] },
    });
  });
});
