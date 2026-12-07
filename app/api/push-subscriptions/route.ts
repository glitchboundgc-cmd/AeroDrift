import { NextResponse } from "next/server";
import { ensureAccountUser, getAccountSession } from "../../../lib/account-session";
import { prisma } from "../../../lib/prisma";

export const dynamic = "force-dynamic";

type SubscriptionBody = {
  endpoint?: unknown;
  keys?: { p256dh?: unknown; auth?: unknown };
};

function isAllowedPushEndpoint(value: string) {
  try {
    const url = new URL(value);
    const hostname = url.hostname.toLowerCase();
    return url.protocol === "https:"
      && (hostname === "fcm.googleapis.com"
        || hostname.endsWith(".push.apple.com")
        || hostname === "push.services.mozilla.com"
        || hostname.endsWith(".push.services.mozilla.com")
        || hostname.endsWith(".notify.windows.com"));
  } catch {
    return false;
  }
}

async function authenticatedUser() {
  const session = await getAccountSession();
  return session ? ensureAccountUser(session) : null;
}

export async function POST(request: Request) {
  const user = await authenticatedUser();
  if (!user) return NextResponse.json({ error: "Sign in to enable flight reminders." }, { status: 401 });

  let body: SubscriptionBody;
  try {
    const text = await request.text();
    if (text.length > 8_000) return NextResponse.json({ error: "Push subscription is too large." }, { status: 413 });
    body = JSON.parse(text) as SubscriptionBody;
  } catch {
    return NextResponse.json({ error: "Push subscription could not be read." }, { status: 400 });
  }

  const endpoint = typeof body.endpoint === "string" ? body.endpoint : "";
  const p256dh = body.keys?.p256dh;
  const auth = body.keys?.auth;
  if (
    endpoint.length > 2_048
    || !isAllowedPushEndpoint(endpoint)
    || typeof p256dh !== "string"
    || !/^[A-Za-z0-9_-]{20,200}$/.test(p256dh)
    || typeof auth !== "string"
    || !/^[A-Za-z0-9_-]{10,100}$/.test(auth)
  ) {
    return NextResponse.json({ error: "Push subscription is invalid or unsupported." }, { status: 400 });
  }

  const existing = await prisma.pushSubscription.findUnique({ where: { endpoint } });
  if (existing && existing.userId !== user.id) {
    return NextResponse.json({ error: "This browser subscription is already linked to another account." }, { status: 409 });
  }

  await prisma.pushSubscription.upsert({
    where: { endpoint },
    update: { p256dh, auth },
    create: { userId: user.id, endpoint, p256dh, auth },
  });
  return NextResponse.json({ subscribed: true });
}

export async function DELETE(request: Request) {
  const user = await authenticatedUser();
  if (!user) return NextResponse.json({ error: "Sign in to manage flight reminders." }, { status: 401 });

  let body: SubscriptionBody;
  try {
    body = await request.json() as SubscriptionBody;
  } catch {
    return NextResponse.json({ error: "Push subscription could not be read." }, { status: 400 });
  }

  const endpoint = typeof body.endpoint === "string" ? body.endpoint : "";
  if (!endpoint || endpoint.length > 2_048 || !isAllowedPushEndpoint(endpoint)) {
    return NextResponse.json({ error: "Push subscription is invalid." }, { status: 400 });
  }

  await prisma.pushSubscription.deleteMany({ where: { userId: user.id, endpoint } });
  return NextResponse.json({ subscribed: false });
}
