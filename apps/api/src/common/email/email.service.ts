import { Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

export interface EmployeeInvitationEmailInput {
  toEmail: string;
  employeeName: string;
  employeeCode: string;
  rawToken: string;
  expiresAt: Date;
}

export interface EmailSendResult {
  delivered: boolean;
  activationUrl?: string;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(private readonly configService: ConfigService) {}

  private escapeHtml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async sendEmployeeInvitation(input: EmployeeInvitationEmailInput): Promise<EmailSendResult> {
    const appWebUrl = (this.configService.get<string>('APP_WEB_URL') || 'http://localhost:5173').replace(/\/$/, '');
    const orgName = this.configService.get<string>('ORGANIZATION_NAME') || 'Internal HRMS';
    const activationUrl = `${appWebUrl}/activate-account?token=${encodeURIComponent(input.rawToken)}`;

    const smtpHost = this.configService.get<string>('SMTP_HOST')?.trim();
    const isProd = this.configService.get<string>('NODE_ENV') === 'production';

    if (!smtpHost) {
      if (isProd) {
        throw new InternalServerErrorException('SMTP email delivery is not configured for production');
      }
      this.logger.log(`SMTP not configured in non-production; returning admin-only preview for ${input.employeeCode}`);
      return { delivered: false, activationUrl };
    }

    const smtpPort = Number(this.configService.get<string>('SMTP_PORT') || '587');
    const smtpUser = this.configService.get<string>('SMTP_USER')?.trim();
    const smtpPass = this.configService.get<string>('SMTP_PASSWORD');
    const smtpFrom = this.configService.get<string>('SMTP_FROM') || 'no-reply@company.local';

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: smtpUser ? { user: smtpUser, pass: smtpPass } : undefined,
    });

    const expiryIso = input.expiresAt.toUTCString();
    const subject = `${orgName} — Activate Your HRMS Account`;
    const text = [
      `Hello ${input.employeeName},`,
      '',
      `An employee account has been provisioned for you at ${orgName}.`,
      `Employee Code: ${input.employeeCode}`,
      `Official Email: ${input.toEmail}`,
      '',
      `Please activate your account and create your password using the link below:`,
      activationUrl,
      '',
      `This invitation link is single-use and expires on ${expiryIso} (24 hours).`,
      'If you did not expect this invitation, please contact HR.',
    ].join('\n');

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #111827;">
        <h2 style="margin-bottom: 8px;">${this.escapeHtml(orgName)} — Account Activation</h2>
        <p>Hello ${this.escapeHtml(input.employeeName)},</p>
        <p>Your HRMS login account has been provisioned. Please activate your account and set your own password.</p>
        <table style="border-collapse: collapse; margin: 16px 0; width: 100%;">
          <tr><td style="padding: 6px 0; color: #6b7280;">Employee Code:</td><td style="padding: 6px 0; font-weight: 600;">${this.escapeHtml(input.employeeCode)}</td></tr>
          <tr><td style="padding: 6px 0; color: #6b7280;">Official Email:</td><td style="padding: 6px 0; font-weight: 600;">${this.escapeHtml(input.toEmail)}</td></tr>
          <tr><td style="padding: 6px 0; color: #6b7280;">Expires:</td><td style="padding: 6px 0;">${this.escapeHtml(expiryIso)} (24 hours)</td></tr>
        </table>
        <p style="margin: 24px 0;">
          <a href="${activationUrl}" style="background-color: #2563eb; color: #ffffff; padding: 12px 20px; text-decoration: none; border-radius: 6px; font-weight: 600;">
            Activate Account &amp; Set Password
          </a>
        </p>
        <p style="font-size: 12px; color: #6b7280;">This link is single-use. Never share it with anyone.</p>
      </div>
    `;

    await transporter.sendMail({
      from: smtpFrom,
      to: input.toEmail,
      subject,
      text,
      html,
    });

    return { delivered: true };
  }
}
