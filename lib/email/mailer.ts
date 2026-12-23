/**
 * Transactional email transport.
 *
 * Set RESEND_API_KEY and EMAIL_FROM to deliver through Resend. Without
 * them nothing is delivered; the message body is only printed outside
 * production, because it can contain a live password-reset link.
 */

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
};

export interface EmailTransport {
  send(message: EmailMessage): Promise<void>;
}

class ConsoleEmailTransport implements EmailTransport {
  async send(message: EmailMessage): Promise<void> {
    if (process.env.NODE_ENV === 'production') {
      // eslint-disable-next-line no-console
      console.warn(`[email] not delivered, RESEND_API_KEY/EMAIL_FROM are unset: "${message.subject}"`);
      return;
    }
    // eslint-disable-next-line no-console
    console.log(`[email:console-transport] to=${message.to} subject="${message.subject}"\n${message.text}`);
  }
}

class ResendEmailTransport implements EmailTransport {
  constructor(private readonly apiKey: string, private readonly from: string) {}

  async send(message: EmailMessage): Promise<void> {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: this.from, to: [message.to], subject: message.subject, text: message.text })
    });
    if (!response.ok) {
      // A mail outage must not block sign-up or reveal whether an account exists.
      // eslint-disable-next-line no-console
      console.error(`[email] Resend rejected "${message.subject}" with status ${response.status}`);
    }
  }
}

export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

function resolveTransport(): EmailTransport {
  if (process.env.RESEND_API_KEY && process.env.EMAIL_FROM) {
    return new ResendEmailTransport(process.env.RESEND_API_KEY, process.env.EMAIL_FROM);
  }
  return new ConsoleEmailTransport();
}

const transport = resolveTransport();

export async function sendEmail(message: EmailMessage): Promise<void> {
  await transport.send(message);
}

export async function sendVerificationEmail(to: string, verifyUrl: string): Promise<void> {
  await sendEmail({
    to,
    subject: 'Verify your DealerOS AI account',
    text: `Welcome to DealerOS AI. Verify your email by visiting:\n${verifyUrl}\n\nThis link expires in 24 hours.`
  });
}

export async function sendPasswordResetEmail(to: string, resetUrl: string): Promise<void> {
  await sendEmail({
    to,
    subject: 'Reset your DealerOS AI password',
    text: `A password reset was requested for this account. Visit:\n${resetUrl}\n\nThis link expires in 1 hour. If you did not request this, you can ignore this email.`
  });
}

export async function sendTeamInvitationEmail(to: string, inviteUrl: string): Promise<void> {
  await sendEmail({
    to,
    subject: "You've been invited to a DealerOS AI team",
    text: `You've been invited to join a team on DealerOS AI. Accept your invitation by visiting:\n${inviteUrl}\n\nThis invitation expires in 7 days.`
  });
}
