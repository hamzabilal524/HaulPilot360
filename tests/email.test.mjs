
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import nodemailer from 'nodemailer';
import { sendTransactionalEmail } from '../server/email.ts';

const originalSmtpUrl = process.env.SMTP_URL;
const originalSmtpFrom = process.env.SMTP_FROM;

function restoreEnvironment() {
  if (originalSmtpUrl === undefined) delete process.env.SMTP_URL;
  else process.env.SMTP_URL = originalSmtpUrl;

  if (originalSmtpFrom === undefined) delete process.env.SMTP_FROM;
  else process.env.SMTP_FROM = originalSmtpFrom;
}

test('missing SMTP configuration does not create a transporter', async () => {
  delete process.env.SMTP_URL;

  const result = await sendTransactionalEmail({
    to: 'test@example.com',
    subject: 'Test',
    text: 'Test message',
    html: '<p>Test message</p>',
  });

  assert.deepEqual(result, { smtpConfigured: false, sent: false });
  restoreEnvironment();
});

test('invalid SMTP URL is rejected', async () => {
  process.env.SMTP_URL = 'https://invalid.example.com';

  const result = await sendTransactionalEmail({
    to: 'test@example.com',
    subject: 'Test',
    text: 'Test message',
    html: '<p>Test message</p>',
  });

  assert.equal(result.smtpConfigured, false);
  assert.equal(result.sent, false);
  assert.equal(result.error, 'SMTP configuration is invalid.');

  restoreEnvironment();
});

test('successful delivery closes the transporter', async () => {
  process.env.SMTP_URL = 'smtp://localhost';
  process.env.SMTP_FROM = 'HaulPilot Test <test@example.com>';

  let sentMessage;
  let closed = false;

  const restore = mock.method(nodemailer, 'createTransport', () => ({
    sendMail: async (message) => {
      sentMessage = message;
      return { messageId: 'test-message' };
    },
    close: () => {
      closed = true;
    },
  }));

  try {
    const result = await sendTransactionalEmail({
      to: 'recipient@example.com',
      subject: 'Test subject',
      text: 'Test body',
      html: '<p>Test body</p>',
    });

    assert.deepEqual(result, { smtpConfigured: true, sent: true });
    assert.equal(sentMessage.to, 'recipient@example.com');
    assert.equal(sentMessage.subject, 'Test subject');
    assert.equal(closed, true);
  } finally {
    restore.mock.restore();
    restoreEnvironment();
  }
});

test('delivery failure returns generic error and closes transporter', async () => {
  process.env.SMTP_URL = 'smtp://localhost';

  let closed = false;

  const restore = mock.method(nodemailer, 'createTransport', () => ({
    sendMail: async () => {
      throw new Error('Sensitive SMTP host and credentials detail');
    },
    close: () => {
      closed = true;
    },
  }));

  try {
    const result = await sendTransactionalEmail({
      to: 'recipient@example.com',
      subject: 'Test subject',
      text: 'Test body',
      html: '<p>Test body</p>',
    });

    assert.deepEqual(result, {
      smtpConfigured: true,
      sent: false,
      error: 'Email delivery failed.',
    });

    assert.equal(closed, true);
  } finally {
    restore.mock.restore();
    restoreEnvironment();
  }
});
