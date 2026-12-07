import { redirect } from "next/navigation";
import { AccountShell } from "../../../components/account/account-shell";
import { BookingList } from "../../../components/account/booking-list";
import { getAccountSession } from "../../../lib/account-session";
import { toBookingView, type BookingView } from "../../../lib/bookings";
import { prisma } from "../../../lib/prisma";

async function loadBookings(email: string) {
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      bookings: { orderBy: { createdAt: "desc" }, take: 50 },
    },
  });

  return (user?.bookings || []).map(toBookingView);
}

export default async function AccountBookingsPage() {
  const session = await getAccountSession();
  if (!session) {
    redirect(`/Login?callbackUrl=${encodeURIComponent("/Account/bookings")}`);
  }

  let bookings: BookingView[] = [];
  let loadFailed = false;

  try {
    bookings = await loadBookings(session.email);
  } catch {
    loadFailed = true;
  }

  return (
    <AccountShell active="bookings" name={session.name} email={session.email} image={session.image}>
      <BookingList bookings={bookings} loadFailed={loadFailed} />
    </AccountShell>
  );
}
