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
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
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
      return NextResponse.json({ error: 'Sign in to book a flight.' }, { status: 401 });
    }

    const { amount, currency = 'USD', description } = await request.json();
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: 'A valid payment amount is required.' }, { status: 400 });
    }

    const accessToken = await getPayPalAccessToken();
    const merchantId = process.env.PAYPAL_MERCHANT_ID;
    const response = await fetch(`${paypalBaseUrl}/v2/checkout/orders`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        'PayPal-Request-Id': crypto.randomUUID(),
      },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [{
          description: description || 'AeroDrift flight',
          ...(merchantId ? { payee: { merchant_id: merchantId } } : {}),
          amount: { currency_code: currency, value: amount.toFixed(2) },
        }],
        application_context: {
          brand_name: 'AeroDrift',
          user_action: 'PAY_NOW',
          return_url: `${new URL(request.url).origin}/?paypal=success`,
          cancel_url: `${new URL(request.url).origin}/?paypal=cancelled`,
        },
      }),
      cache: 'no-store',
    });
    const data = await response.json();
    if (!response.ok) return NextResponse.json({ error: data.details?.[0]?.description || 'PayPal could not create the order.' }, { status: 502 });

    const approvalUrl = data.links?.find((link: { rel: string; href: string }) => link.rel === 'approve')?.href;
    if (!approvalUrl) return NextResponse.json({ error: 'PayPal did not return an approval URL.' }, { status: 502 });
    return NextResponse.json({ orderId: data.id, approvalUrl });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'PayPal is temporarily unavailable.' }, { status: 502 });
  }
}
