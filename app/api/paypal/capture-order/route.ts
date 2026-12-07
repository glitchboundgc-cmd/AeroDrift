import { NextResponse } from 'next/server';
import { getAccountSession } from '../../../../lib/account-session';

const paypalBaseUrl = process.env.PAYPAL_ENVIRONMENT === 'live'
  ? 'https://api-m.paypal.com'
  : 'https://api-m.sandbox.paypal.com';

async function getPayPalAccessToken() {
  const clientId = process.env.PAYPAL_CLIENT_ID;
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error('PayPal is not configured.');

  const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const response = await fetch(`${paypalBaseUrl}/v1/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${credentials}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
    cache: 'no-store',
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error_description || 'PayPal authentication failed.');
  return data.access_token as string;
}

export async function POST(request: Request) {
  try {
    const session = await getAccountSession();
    if (!session) {
      return NextResponse.json({ error: 'Sign in to complete this booking.' }, { status: 401 });
    }

    const { orderId } = await request.json();
    if (typeof orderId !== 'string' || !orderId) return NextResponse.json({ error: 'A PayPal order ID is required.' }, { status: 400 });

    const accessToken = await getPayPalAccessToken();
    const response = await fetch(`${paypalBaseUrl}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        'PayPal-Request-Id': crypto.randomUUID(),
      },
      body: '{}',
      cache: 'no-store',
    });
    const data = await response.json();
    if (!response.ok) return NextResponse.json({ error: data.details?.[0]?.description || 'PayPal could not capture the payment.' }, { status: 502 });
    return NextResponse.json({ status: data.status, orderId: data.id, captureId: data.purchase_units?.[0]?.payments?.captures?.[0]?.id || '' });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'PayPal is temporarily unavailable.' }, { status: 502 });
  }
}
