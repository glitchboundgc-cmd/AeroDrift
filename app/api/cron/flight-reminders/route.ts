import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { sendNotification, setVapidDetails } from "web-push";
import { dateOffsetFromUtcToday, departureReminderTime } from "../../../../lib/flight-reminders";
import { prisma } from "../../../../lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function isAuthorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  const provided = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  if (!secret || provided.length !== secret.length) return false;
  return timingSafeEqual(Buffer.from(provided), Buffer.from(secret));
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const contact = process.env.WEB_PUSH_CONTACT;
  if (!publicKey || !privateKey || !contact || !/^(mailto:|https:\/\/)/i.test(contact)) {
    return NextResponse.json({ error: "Web push is not configured. Set VAPID keys and WEB_PUSH_CONTACT." }, { status: 503 });
  }

  try {
    setVapidDetails(contact, publicKey, privateKey);
  } catch (error) {
    console.error("[flight-reminders] VAPID configuration is invalid.", error);
    return NextResponse.json({ error: "Web push VAPID configuration is invalid." }, { status: 503 });
  }
  const now = new Date();
  const staleClaim = new Date(now.getTime() - 5 * 60 * 1000);

  try {
    const bookings = await prisma.booking.findMany({
      where: {
        departureDate: { gte: dateOffsetFromUtcToday(-1), lte: dateOffsetFromUtcToday(1) },
        departureAt: { not: null },
        departureReminderSentAt: null,
      },
      select: {
        id: true,
        userId: true,
        bookingReference: true,
        departureAt: true,
        departureDate: true,
        departureTimezone: true,
        departureReminderClaimedAt: true,
      },
      take: 500,
    });

    let delivered = 0;
    for (const booking of bookings) {
      const schedule = departureReminderTime(booking);
      if (!schedule || now.getTime() < schedule.reminderEpoch || now.getTime() >= schedule.departureEpoch) continue;

      const claimed = await prisma.booking.updateMany({
        where: {
          id: booking.id,
          departureReminderSentAt: null,
          OR: [
            { departureReminderClaimedAt: null },
            { departureReminderClaimedAt: { lt: staleClaim } },
          ],
        },
        data: { departureReminderClaimedAt: now },
      });
      if (claimed.count !== 1) continue;

      try {
        const subscriptions = await prisma.pushSubscription.findMany({ where: { userId: booking.userId } });
        const payload = JSON.stringify({
          title: "Flight reminder",
          body: schedule.departureTime
            ? `Your flight departs today at ${schedule.departureTime} local time.`
            : "Your booked flight departs today. Open AeroDrift to review your ticket.",
          url: "/Account/bookings",
          tag: `flight-${booking.id}`,
        });
        const results = await Promise.allSettled(subscriptions.map((subscription) =>
          sendNotification({
            endpoint: subscription.endpoint,
            keys: { p256dh: subscription.p256dh, auth: subscription.auth },
          }, payload),
        ));

        const sent = results.some((result) => result.status === "fulfilled");
        if (sent) {
          await prisma.booking.update({
            where: { id: booking.id },
            data: { departureReminderSentAt: now, departureReminderClaimedAt: null },
          });
          delivered += 1;
        }

        for (let index = 0; index < results.length; index += 1) {
          const result = results[index];
          if (result.status === "fulfilled") continue;
          const reason: unknown = result.reason;
          const statusCode = reason && typeof reason === "object" && "statusCode" in reason
            ? (reason as { statusCode?: unknown }).statusCode
            : undefined;
          if ((statusCode === 404 || statusCode === 410) && subscriptions[index]) {
            await prisma.pushSubscription.deleteMany({ where: { id: subscriptions[index].id } });
          } else {
            console.error("[flight-reminders] Push delivery failed.", { bookingId: booking.id, statusCode });
          }
        }

        if (!sent) {
          await prisma.booking.update({
            where: { id: booking.id },
            data: { departureReminderClaimedAt: null },
          });
        }
      } catch (error) {
        await prisma.booking.update({
          where: { id: booking.id },
          data: { departureReminderClaimedAt: null },
        });
        console.error("[flight-reminders] Booking reminder processing failed.", { bookingId: booking.id, error });
      }
    }

    return NextResponse.json({ scanned: bookings.length, delivered });
  } catch (error) {
    console.error("[flight-reminders] Scheduled delivery failed.", error);
    return NextResponse.json({ error: "Flight reminders could not be processed." }, { status: 500 });
  }
}
