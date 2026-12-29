
import nodemailer, { type TransportOptions } from 'nodemailer';

export interface EmailSendResult {
  smtpConfigured: boolean;
  sent: boolean;
  error?: string;
}

export async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<EmailSendResult> {
  const smtpUrl = process.env.SMTP_URL?.trim();

  if (!smtpUrl) {
    return { smtpConfigured: false, sent: false };
  }

  if (!/^smtps?:\/\//i.test(smtpUrl)) {
    return {
      smtpConfigured: false,
      sent: false,
      error: 'SMTP configuration is invalid.',
    };
  }

  let transporter: ReturnType<typeof nodemailer.createTransport> | undefined;

  try {
    transporter = nodemailer.createTransport(smtpUrl, {
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 7000,
    } as TransportOptions);

    const from =
      process.env.SMTP_FROM?.trim() ||
      'HaulPilot 360 <noreply@haulpilot360.com>';

    await transporter.sendMail({
      from,
      to: params.to,
      subject: params.subject,
      text: params.text,
      html: params.html,
    });

    return { smtpConfigured: true, sent: true };
  } catch {
    console.warn('[HaulPilot Email] Transactional email delivery failed.');

    return {
      smtpConfigured: true,
      sent: false,
      error: 'Email delivery failed.',
    };
  } finally {
    if (transporter) {
      try {
        transporter.close();
      } catch {
        console.warn('[HaulPilot Email] Transport cleanup failed.');
      }
    }
  }
}
