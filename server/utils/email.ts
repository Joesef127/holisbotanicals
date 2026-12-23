import { Resend } from "resend";
import { getSiteSettings } from "./siteSettings";

function getResendClient() {
  const apiKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !fromEmail) return null;

  return { resend: new Resend(apiKey), hostEmail: fromEmail };
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

export async function sendVerificationEmail(
  email: string,
  verificationCode: string,
  expiresAt: Date,
  deviceInfo?: string,
): Promise<boolean> {
  const client = getResendClient();
  if (!client) {
    console.error(
      "Email service not configured: missing RESEND_API_KEY or RESEND_FROM_EMAIL",
    );
    return false;
  }

  const expiryMinutes = Math.max(
    1,
    Math.ceil((expiresAt.getTime() - Date.now()) / 60000),
  );
  const safeDeviceInfo = deviceInfo ? escapeHtml(deviceInfo) : null;

  try {
    const result = await client.resend.emails.send({
      from: client.hostEmail,
      to: email,
      subject: "Your Holis Botanicals Verification Code",
      html: `
        <!DOCTYPE html>
        <html>
          <head>
            <style>
              body { font-family: Arial, sans-serif; color: #333; }
              .container { max-width: 500px; margin: 0 auto; padding: 20px; }
              .header { text-align: center; margin-bottom: 30px; }
              .code-box { 
                background: #f5f5f5; 
                border: 2px solid #00a86b; 
                border-radius: 8px; 
                padding: 20px; 
                text-align: center; 
                margin: 30px 0;
              }
              .code { 
                font-size: 36px; 
                letter-spacing: 5px; 
                font-weight: bold; 
                color: #00a86b;
                font-family: monospace;
              }
              .footer { 
                color: #666; 
                font-size: 12px; 
                margin-top: 20px; 
                text-align: center;
              }
            </style>
          </head>
          <body>
            <div class="container">
              <div class="header">
                <h2>Holis Botanicals Admin Portal</h2>
                <p>Login Verification Required</p>
              </div>

              <p>Someone is trying to log in to your Holis Botanicals admin account.</p>

              <div class="code-box">
                <p style="margin: 0; color: #666;">Your verification code is:</p>
                <div class="code">${verificationCode}</div>
              </div>

              <p><strong>⏱️ This code expires in ${expiryMinutes} minute${expiryMinutes !== 1 ? "s" : ""}</strong></p>

              ${safeDeviceInfo ? `<p style="color: #999; font-size: 12px;">Device: ${safeDeviceInfo}</p>` : ""}

              <p style="margin-top: 30px; color: #999; font-size: 12px;">
                If you didn't attempt to log in, please ignore this email and ensure your password is secure.
              </p>

              <div class="footer">
                <p>&copy; 2026 Holis Botanicals. All rights reserved.</p>
              </div>
            </div>
          </body>
        </html>
      `,
    });

    if (!result?.data?.id) {
      console.error(
        "Failed to send verification email:",
        JSON.stringify(result?.error),
      );
      return false;
    }

    return true;
  } catch (error) {
    console.error("Error sending verification email:", error);
    return false;
  }
}

export interface OrderEmailData {
  orderId: string;
  name: string;
  email: string;
  phone: string;
  shippingAddress: string;
  itemsOrdered: string;
  deliveryFee: number;
  totalAmount: number;
  paymentMethod?: string | null;
  notes?: string | null;
}

const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;

/**
 * Sends a Holis Botanicals-branded receipt to the customer and an alert to the sales inbox.
 * Returns true if at least the customer receipt was sent.
 */
export async function sendOrderConfirmationEmail(order: OrderEmailData): Promise<boolean> {
  const client = getResendClient();
  if (!client) {
    console.error("Email service not configured: missing RESEND_API_KEY or RESEND_FROM_EMAIL");
    return false;
  }
  const siteSettings = await getSiteSettings().catch(() => null);
  const salesEmail =
    siteSettings?.salesNotificationEmail ||
    process.env.SALES_NOTIFICATION_EMAIL ||
    "sales@holisbotanicals.com";
  const items = order.itemsOrdered
    .split(", ")
    .map((i) => `<li>${escapeHtml(i)}</li>`)
    .join("");
  const subtotal = order.totalAmount - order.deliveryFee;

  const body = `
    <div style="font-family: Arial, sans-serif; color:#333; max-width:560px; margin:0 auto; padding:20px;">
      <h2 style="color:#00a86b;">Holis Botanicals</h2>
      <p>Order <strong>${escapeHtml(order.orderId)}</strong></p>
      <ul>${items}</ul>
      <p>Subtotal: ${naira(subtotal)}<br/>Delivery: ${naira(order.deliveryFee)}<br/>
      <strong>Total: ${naira(order.totalAmount)}</strong></p>
      <p><strong>Payment:</strong> ${escapeHtml(order.paymentMethod ?? "")}</p>
      <p><strong>Customer:</strong> ${escapeHtml(order.name)} · ${escapeHtml(order.phone)} · ${escapeHtml(order.email)}<br/>
      <strong>Ship to:</strong> ${escapeHtml(order.shippingAddress)}</p>
      ${order.notes ? `<p><strong>Notes:</strong> ${escapeHtml(order.notes)}</p>` : ""}
    </div>`;

  const customerEmail = order.email.trim();
  const sendToCustomer =
    customerEmail.length > 0 && customerEmail.toLowerCase() !== salesEmail.toLowerCase();

  let customerOk = false;
  if (sendToCustomer) {
    try {
      const customer = await client.resend.emails.send({
        from: client.hostEmail,
        to: customerEmail,
        subject: `Your Holis Botanicals order ${order.orderId}`,
        html: `${body}<p style="text-align:center;color:#666;font-size:12px;">Thank you for choosing Holis Botanicals. Questions? Contact ${escapeHtml(salesEmail)}.</p>`,
      });
      customerOk = !!customer?.data?.id;
    } catch (error) {
      console.error("Customer confirmation email failed:", error);
    }
  }

  let salesOk = false;
  try {
    const sales = await client.resend.emails.send({
      from: client.hostEmail,
      to: salesEmail,
      subject: `New order confirmed (ID: ${order.orderId})`,
      html: body,
    });
    salesOk = !!sales?.data?.id;
  } catch (error) {
    console.error("Sales alert email failed:", error);
  }

  return sendToCustomer ? customerOk : salesOk;
}

export async function sendTestEmail(
  toEmail: string,
): Promise<{ ok: boolean; error?: string }> {
  const client = getResendClient();
  if (!client) {
    return {
      ok: false,
      error: "Email service is not configured (missing RESEND_API_KEY or RESEND_FROM_EMAIL).",
    };
  }

  try {
    const result = await client.resend.emails.send({
      from: client.hostEmail,
      to: toEmail,
      subject: "Holis Botanicals — Test Email",
      html: `
        <div style="font-family: Arial, sans-serif; color:#333; max-width:520px; margin:0 auto; padding:24px;">
          <h2 style="color:#6b1b4d; margin-top:0;">Holis Botanicals Admin</h2>
          <p>This is a test email confirming that your <strong>Resend</strong> integration is configured and working properly.</p>
          <p style="color:#6e6e73; font-size:12px;">Sent at ${new Date().toUTCString()}</p>
        </div>
      `,
    });

    if (!result?.data?.id) {
      return {
        ok: false,
        error: result?.error?.message ?? "Resend did not accept the email.",
      };
    }
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to send test email.",
    };
  }
}
