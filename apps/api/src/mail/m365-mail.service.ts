import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import type { SmtpSetting } from '@prisma/client';
import { createTransport } from 'nodemailer';
import { PrismaService } from '../prisma/prisma.service';
import { helpdeskEmail } from './helpdesk-email';

const companyRelay = 'onerelay.one.th';
const supportedPorts = [25, 465, 587];
const emailPattern = /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)+$/i;

function smtpConfig(settings: SmtpSetting | null) {
  const envHost = process.env.SMTP_HOST?.trim();
  const envPort = Number(process.env.SMTP_PORT || 25);
  const host = settings?.host ?? envHost;
  const from = settings?.sender ?? process.env.SMTP_FROM?.trim();
  const port = settings?.port ?? envPort;
  const useEnvAuth = host === envHost && port === envPort;
  const user = useEnvAuth ? process.env.SMTP_USER?.trim() : undefined;
  const pass = useEnvAuth ? process.env.SMTP_PASSWORD : undefined;
  if (!host || !from || !Number.isInteger(port) || port < 1 || port > 65535 || Boolean(user) !== Boolean(pass)) return null;
  return { host, from, port, auth: user && pass ? { user, pass } : undefined };
}

function smtpTransport(config: NonNullable<ReturnType<typeof smtpConfig>>) {
  return createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    requireTLS: config.port !== 465,
    auth: config.auth,
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 15000,
  });
}

@Injectable()
export class M365MailService {
  private readonly logger = new Logger(M365MailService.name);
  private smtpCheckInProgress = false;
  private lastSmtpCheck = 0;
  private lastSmtpTestMail = 0;
  private smtpTestMailInProgress = false;

  constructor(private readonly db: PrismaService) {}

  private settings() {
    return this.db.smtpSetting.findUnique({ where: { id: 1 } });
  }

  private allowedHosts() {
    const envHost = process.env.SMTP_HOST?.trim();
    return envHost && envHost !== companyRelay ? [companyRelay, envHost] : [companyRelay];
  }

  async smtpStatus() {
    const settings = await this.settings();
    const config = smtpConfig(settings);
    return {
      active: settings?.active ?? (process.env.MAIL_TRANSPORT === 'smtp'),
      configured: Boolean(config),
      host: settings?.host ?? process.env.SMTP_HOST?.trim() ?? companyRelay,
      port: settings?.port ?? config?.port ?? 25,
      sender: settings?.sender ?? process.env.SMTP_FROM?.trim() ?? '',
      allowedHosts: this.allowedHosts(),
      allowedPorts: [...new Set([...supportedPorts, ...(config ? [config.port] : [])])],
    };
  }

  async saveSmtp(input: unknown) {
    if (!input || typeof input !== 'object') throw new BadRequestException('กรุณาระบุการตั้งค่า SMTP');
    const { active, host, port, sender } = input as Record<string, unknown>;
    const address = typeof sender === 'string' ? sender.trim() : '';
    if (typeof active !== 'boolean' || typeof host !== 'string' || !this.allowedHosts().includes(host) ||
        typeof port !== 'number' || ![...supportedPorts, Number(process.env.SMTP_PORT || 25)].includes(port) ||
        !Number.isInteger(port) || port < 1 || port > 65535 || address.length > 254 ||
        !emailPattern.test(address))
      throw new BadRequestException('กรุณาตรวจสอบ SMTP relay, พอร์ต และอีเมลผู้ส่ง');
    const config = { id: 1, active, host, port, sender: address };
    if (!smtpConfig(config)) throw new BadRequestException('การตั้งค่าบัญชี SMTP บนเซิร์ฟเวอร์ไม่ครบ');
    await this.db.smtpSetting.upsert({ where: { id: 1 }, create: config, update: { active, host, port, sender: address } });
    return this.smtpStatus();
  }

  async verifySmtp() {
    const config = smtpConfig(await this.settings());
    if (!config) return { ok: false, code: 'NOT_CONFIGURED' };
    if (this.smtpCheckInProgress || Date.now() - this.lastSmtpCheck < 10_000)
      return { ok: false, code: 'TRY_LATER' };
    this.smtpCheckInProgress = true;
    this.lastSmtpCheck = Date.now();
    try {
      await smtpTransport(config).verify();
      return { ok: true, code: 'CONNECTED' };
    } catch (error) {
      const code = (error as { code?: string }).code;
      return { ok: false, code: code && /^[A-Z_]{1,32}$/.test(code) ? code : 'CONNECTION_FAILED' };
    } finally {
      this.smtpCheckInProgress = false;
    }
  }

  async sendSmtpTest(input: unknown) {
    const data = input && typeof input === 'object' ? input as Record<string, unknown> : {};
    const recipient = typeof data.recipient === 'string' ? data.recipient.trim() : '';
    if (recipient.length > 254 || !emailPattern.test(recipient))
      throw new BadRequestException('กรุณากรอกอีเมลผู้รับให้ถูกต้อง');
    const config = smtpConfig(await this.settings());
    if (!config) return { ok: false, code: 'NOT_CONFIGURED' };
    if (this.smtpTestMailInProgress || Date.now() - this.lastSmtpTestMail < 30_000)
      return { ok: false, code: 'TRY_LATER' };
    this.smtpTestMailInProgress = true;
    this.lastSmtpTestMail = Date.now();
    try {
      const manager = data.audience === 'manager';
      const preview = helpdeskEmail(manager ? 'approval' : 'unclaimed', {
        ticketNumber: 'CJL-DEMO-001',
        ticketTitle: 'เครื่องพิมพ์ฉลากไม่สามารถพิมพ์งานได้',
        path: manager ? '/it/approvals' : '/it/tickets',
        test: true,
      });
      const accepted = await this.sendSmtp(config, recipient, preview.subject, preview.text, preview.html);
      return { ok: accepted, code: accepted ? 'ACCEPTED' : 'SEND_FAILED' };
    } finally {
      this.smtpTestMailInProgress = false;
    }
  }

  async isConfigured() {
    const settings = await this.settings();
    if (settings?.active ?? (process.env.MAIL_TRANSPORT === 'smtp')) return Boolean(smtpConfig(settings));
    return Boolean(process.env.M365_TENANT_ID && process.env.M365_CLIENT_ID &&
      process.env.M365_CLIENT_SECRET && process.env.M365_SENDER_EMAIL);
  }

  async send(to: string | string[], subject: string, body: string, html?: string) {
    try {
      const settings = await this.settings();
      if (settings?.active ?? (process.env.MAIL_TRANSPORT === 'smtp'))
        return await this.sendSmtp(smtpConfig(settings), to, subject, body, html);
    } catch {
      this.logger.error('Unable to read SMTP settings');
      return false;
    }
    const tenant = process.env.M365_TENANT_ID;
    const client = process.env.M365_CLIENT_ID;
    const secret = process.env.M365_CLIENT_SECRET;
    const sender = process.env.M365_SENDER_EMAIL;
    if (!tenant || !client || !secret || !sender) return false;
    const recipients = (typeof to === 'string' ? [to] : to).map((address) => ({ emailAddress: { address } }));
    if (!recipients.length) return false;
    try {
      const tokenResponse = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: client, client_secret: secret, grant_type: 'client_credentials', scope: 'https://graph.microsoft.com/.default' }),
        signal: AbortSignal.timeout(8000),
      });
      if (!tokenResponse.ok) throw new Error(`Token request: HTTP ${tokenResponse.status}`);
      const token = (await tokenResponse.json() as { access_token: string }).access_token;
      const response = await fetch(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(sender)}/sendMail`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: { subject, body: html ? { contentType: 'HTML', content: html } : { contentType: 'Text', content: body }, toRecipients: recipients }, saveToSentItems: true }),
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error(`Send mail: HTTP ${response.status}`);
      return true;
    } catch (error) {
      this.logger.error(`Email delivery failed: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
  }

  private async sendSmtp(config: ReturnType<typeof smtpConfig>, to: string | string[], subject: string, body: string, html?: string) {
    const recipients = typeof to === 'string' ? [to] : to;
    if (!config || !recipients.length) return false;
    try {
      const result = await smtpTransport(config).sendMail({ from: config.from, to: recipients, subject, text: body, ...(html ? { html } : {}) });
      if (result.rejected.length) this.logger.warn(`SMTP relay rejected ${result.rejected.length} recipient(s)`);
      return result.rejected.length === 0 && result.accepted.length === recipients.length;
    } catch (error) {
      const failure = error as { code?: string; responseCode?: number };
      this.logger.error(`SMTP delivery failed (${failure.code ?? 'unknown'}${failure.responseCode ? ` / ${failure.responseCode}` : ''})`);
      return false;
    }
  }
}
