import { redirect } from "next/navigation";
import { AccountShell } from "../../../components/account/account-shell";
import { TravelerManager } from "../../../components/account/traveler-manager";
import { getAccountSession } from "../../../lib/account-session";
import { prisma } from "../../../lib/prisma";
import { toSavedTravelerRecord } from "../../../lib/traveler-records-server";
import type { SavedTravelerRecord } from "../../../lib/traveler-records";

async function loadTravelers(email: string) {
  const user = await prisma.user.findUnique({
    where: { email },
    include: { savedTravelers: { orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] } },
  });

  return (user?.savedTravelers || []).map(toSavedTravelerRecord);
}

export default async function AccountTravelersPage() {
  const session = await getAccountSession();
  if (!session) {
    redirect(`/Login?callbackUrl=${encodeURIComponent("/Account/travelers")}`);
  }

  let travelers: SavedTravelerRecord[] = [];
  let loadFailed = false;

  try {
    travelers = await loadTravelers(session.email);
  } catch {
    loadFailed = true;
  }

  return (
    <AccountShell active="travelers" name={session.name} email={session.email} image={session.image}>
      <TravelerManager initialTravelers={travelers} loadFailed={loadFailed} />
    </AccountShell>
  );
}
