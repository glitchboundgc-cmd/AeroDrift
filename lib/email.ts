export type EmailProvider = "resend" | "sendgrid";

type EmailConfig = {
  provider: EmailProvider;
  apiKey: string;
  from: string;
  replyTo: string | null;
};

export type PasswordResetEmailResult = {
  delivered: boolean;
  provider: EmailProvider | null;
  error?: string;
};

export type TicketEmailResult = PasswordResetEmailResult;

type EmailAttachment = {
  filename: string;
  content: string;
  contentType: string;
};

const DEFAULT_FROM = "AeroDrift <no-reply@aerodrift.app>";

function getEmailConfig(): EmailConfig | null {
  const requestedProvider = (process.env.EMAIL_PROVIDER || "").trim().toLowerCase();
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const sendgridKey = process.env.SENDGRID_API_KEY?.trim();
  const from = process.env.RESET_EMAIL_FROM?.trim() || DEFAULT_FROM;
  const replyTo = process.env.EMAIL_REPLY_TO?.trim() || null;

  if ((requestedProvider === "resend" || !requestedProvider) && resendKey) {
    return { provider: "resend", apiKey: resendKey, from, replyTo };
  }
  if ((requestedProvider === "sendgrid" || !requestedProvider) && sendgridKey) {
    return { provider: "sendgrid", apiKey: sendgridKey, from, replyTo };
  }

  return null;
}

export function isPasswordResetEmailConfigured() {
  return getEmailConfig() !== null;
}

export function isEmailConfigured() {
  return getEmailConfig() !== null;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function parseFromAddress(from: string) {
  const match = from.match(/^\s*"?([^"<]*)"?\s*<([^>]+)>\s*$/);
  if (!match) return { email: from.trim(), name: "AeroDrift" };
  return {
    email: match[2].trim(),
    name: match[1].trim() || "AeroDrift",
  };
}

function buildPasswordResetEmail(resetUrl: string, expiresMinutes: number) {
  const safeUrl = escapeHtml(resetUrl);
  const subject = "Reset your AeroDrift password";
  const text = [
    "Reset your AeroDrift password",
    "",
    "Use the link below to choose a new password. The link can be used once and expires in " + expiresMinutes + " minutes.",
    "",
    resetUrl,
    "",
    "If you did not request this, you can ignore the email. Your password stays unchanged.",
    "",
    "AeroDrift",
  ].join("\n");

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background:#f8f7f1;color:#1d2928;font-family:'DM Sans',Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8f7f1;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:24px;padding:36px 32px;border:1px solid #e3e9e1;">
            <tr>
              <td style="font-size:22px;font-weight:700;letter-spacing:-0.04em;color:#245943;">AeroDrift<span style="color:#e76f51;">.</span></td>
            </tr>
            <tr>
              <td style="padding-top:28px;font-size:28px;line-height:1.2;font-weight:700;letter-spacing:-0.04em;color:#1d2928;">Reset your password</td>
            </tr>
            <tr>
              <td style="padding-top:14px;font-size:15px;line-height:1.7;color:#718078;">
                Choose a new password for your AeroDrift account. This link works once and expires in ${expiresMinutes} minutes.
              </td>
            </tr>
            <tr>
              <td style="padding-top:26px;">
                <a href="${safeUrl}" style="display:inline-block;background:#e76f51;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;padding:14px 24px;border-radius:999px;">Choose a new password</a>
              </td>
            </tr>
            <tr>
              <td style="padding-top:26px;font-size:12px;line-height:1.7;color:#718078;">
                If the button does not open, paste this link into your browser:
              </td>
            </tr>
            <tr>
              <td style="padding-top:6px;font-size:12px;line-height:1.6;word-break:break-all;">
                <a href="${safeUrl}" style="color:#245943;">${safeUrl}</a>
              </td>
            </tr>
            <tr>
              <td style="padding-top:26px;border-top:1px solid #e3e9e1;font-size:12px;line-height:1.7;color:#718078;">
                If you did not request this, you can ignore the email. Your password stays unchanged.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, text, html };
}

async function sendWithResend(
  config: EmailConfig,
  to: string,
  subject: string,
  text: string,
  html: string,
  attachments: EmailAttachment[] = [],
) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: config.from,
      to: [to],
      subject,
      text,
      html,
      ...(attachments.length > 0
        ? {
            attachments: attachments.map((attachment) => ({
              filename: attachment.filename,
              content: attachment.content,
              content_type: attachment.contentType,
            })),
          }
        : {}),
      ...(config.replyTo ? { reply_to: config.replyTo } : {}),
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    return body.slice(0, 500) || `Resend returned ${response.status}.`;
  }

  return null;
}

async function sendWithSendGrid(
  config: EmailConfig,
  to: string,
  subject: string,
  text: string,
  html: string,
  attachments: EmailAttachment[] = [],
) {
  const sender = parseFromAddress(config.from);
  const response = await fetch("https://api.sendgrid.com/v3/mail/send", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      personalizations: [{ to: [{ email: to }] }],
      from: { email: sender.email, name: sender.name },
      ...(config.replyTo ? { reply_to: { email: config.replyTo } } : {}),
      subject,
      content: [
        { type: "text/plain", value: text },
        { type: "text/html", value: html },
      ],
      ...(attachments.length > 0
        ? {
            attachments: attachments.map((attachment) => ({
              content: attachment.content,
              filename: attachment.filename,
              type: attachment.contentType,
              disposition: "attachment",
            })),
          }
        : {}),
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    return body.slice(0, 500) || `SendGrid returned ${response.status}.`;
  }

  return null;
}

export async function sendTicketEmail({
  to,
  passengerName,
  bookingReference,
  route,
  departureDate,
  expiresAt,
  pdfBytes,
}: {
  to: string;
  passengerName: string;
  bookingReference: string;
  route: string;
  departureDate?: string;
  expiresAt?: string;
  pdfBytes: Uint8Array;
}): Promise<TicketEmailResult> {
  const config = getEmailConfig();
  if (!config) {
    return { delivered: false, provider: null, error: "Email delivery is not configured." };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to.trim())) {
    return { delivered: false, provider: config.provider, error: "The passenger email address is invalid." };
  }

  const subject = `Your AeroDrift ticket · ${bookingReference}`;
  const safeName = escapeHtml(passengerName || "Traveler");
  const safeReference = escapeHtml(bookingReference);
  const safeRoute = escapeHtml(route.replace(/\s*->\s*/g, " → "));
  const safeDate = escapeHtml(departureDate || "See the attached ticket");
  const safeExpiry = expiresAt ? escapeHtml(`${expiresAt} at 00:00 local time`) : "";
  const text = [
    "Your AeroDrift ticket",
    "",
    `Hello ${passengerName || "Traveler"},`,
    "",
    `Your ticket is attached as a PDF. Booking reference: ${bookingReference}.`,
    `Route: ${route.replace(/\s*->\s*/g, " → ")}`,
    `Departure: ${departureDate || "See the attached ticket"}`,
    ...(expiresAt ? [`AeroDrift ticket copy expires: ${expiresAt} at 00:00 local time.`] : []),
    "",
    "Present this ticket and your passport at airline check-in.",
    "",
    "AeroDrift",
  ].join("\n");

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background:#f4f1e7;color:#1c2a23;font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1e7;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fbf9f2;border:1px solid #e2e4da;border-radius:18px;overflow:hidden;">
            <tr>
              <td style="background:#204b3c;padding:28px 30px;color:#ffffff;">
                <div style="font-size:22px;font-weight:700;letter-spacing:-0.04em;">AeroDrift<span style="color:#f0c98d;">.</span></div>
                <div style="margin-top:20px;font-size:10px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#f0c98d;">Ticket confirmed</div>
                <div style="margin-top:8px;font-size:29px;line-height:1.1;font-weight:700;letter-spacing:-0.04em;">Your trip is ready.</div>
                <div style="margin-top:10px;font-size:13px;color:#cfe0d4;">${safeRoute}</div>
              </td>
            </tr>
            <tr>
              <td style="padding:28px 30px;">
                <p style="margin:0;font-size:14px;line-height:1.7;color:#4e5d54;">Hello ${safeName},</p>
                <p style="margin:12px 0 0;font-size:14px;line-height:1.7;color:#4e5d54;">
                  Your ticket is attached to this email as a PDF. Keep it with your travel documents.
                </p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:22px;border-top:1px solid #e2e4da;border-bottom:1px solid #e2e4da;">
                  <tr>
                    <td style="padding:14px 0;font-size:11px;color:#6f7b72;">Booking reference</td>
                    <td align="right" style="padding:14px 0;font-family:monospace;font-size:12px;font-weight:700;color:#1c2a23;">${safeReference}</td>
                  </tr>
                  <tr>
                    <td style="padding:0 0 14px;font-size:11px;color:#6f7b72;">Departure</td>
                    <td align="right" style="padding:0 0 14px;font-size:12px;font-weight:600;color:#1c2a23;">${safeDate}</td>
                  </tr>
                  ${safeExpiry ? `<tr><td style="padding:0 0 14px;font-size:11px;color:#6f7b72;">AeroDrift copy expires</td><td align="right" style="padding:0 0 14px;font-size:12px;font-weight:600;color:#1c2a23;">${safeExpiry}</td></tr>` : ""}
                </table>
                <p style="margin:20px 0 0;font-size:12px;line-height:1.7;color:#6f7b72;">
                  Present this ticket and your passport at airline check-in. Changes and cancellations are handled by the airline.
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 30px;background:#f0f4eb;font-size:10px;letter-spacing:0.1em;text-transform:uppercase;color:#6f7b72;">
                AeroDrift · aerodrift.app
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const attachments: EmailAttachment[] = [{
    filename: `aerodrift-${bookingReference.replace(/[^A-Za-z0-9_-]/g, "") || "ticket"}.pdf`,
    content: Buffer.from(pdfBytes).toString("base64"),
    contentType: "application/pdf",
  }];

  try {
    const error = config.provider === "resend"
      ? await sendWithResend(config, to.trim(), subject, text, html, attachments)
      : await sendWithSendGrid(config, to.trim(), subject, text, html, attachments);

    if (error) return { delivered: false, provider: config.provider, error };
    return { delivered: true, provider: config.provider };
  } catch (error) {
    return {
      delivered: false,
      provider: config.provider,
      error: error instanceof Error ? error.message : "Ticket email delivery failed.",
    };
  }
}

export async function sendPasswordResetEmail({
  to,
  resetUrl,
  expiresMinutes,
}: {
  to: string;
  resetUrl: string;
  expiresMinutes: number;
}): Promise<PasswordResetEmailResult> {
  const config = getEmailConfig();
  if (!config) {
    return { delivered: false, provider: null, error: "Email delivery is not configured." };
  }

  const { subject, text, html } = buildPasswordResetEmail(resetUrl, expiresMinutes);

  try {
    const error = config.provider === "resend"
      ? await sendWithResend(config, to, subject, text, html)
      : await sendWithSendGrid(config, to, subject, text, html);

    if (error) {
      return { delivered: false, provider: config.provider, error };
    }

    return { delivered: true, provider: config.provider };
  } catch (error) {
    return {
      delivered: false,
      provider: config.provider,
      error: error instanceof Error ? error.message : "Email delivery failed.",
    };
  }
}
