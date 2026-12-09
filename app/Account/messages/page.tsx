import { redirect } from "next/navigation";
import { AccountMessages } from "../../../components/account/account-messages";
import { AccountShell } from "../../../components/account/account-shell";
import { getAccountSession } from "../../../lib/account-session";

type AccountMessagesPageProps = {
  searchParams: Promise<{ outcome?: string | string[]; messageId?: string | string[] }>;
};

const firstValue = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] || "" : value || "";
const validOutcomes = new Set(["success", "failed", "cancelled", "attention"]);

export default async function AccountMessagesPage({ searchParams }: AccountMessagesPageProps) {
  const params = await searchParams;
  const outcome = firstValue(params.outcome);
  const messageId = firstValue(params.messageId);
  const hasValidMessage = validOutcomes.has(outcome) && /^[a-zA-Z0-9:_-]{1,180}$/.test(messageId);

  const session = await getAccountSession();
  if (!session) {
    const callbackUrl = hasValidMessage
      ? `/Account/messages?${new URLSearchParams({ outcome, messageId }).toString()}`
      : "/Account/messages";
    redirect(`/Login?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  }

  return (
    <AccountShell active="messages" name={session.name} email={session.email} image={session.image}>
      <AccountMessages
        initialOutcome={outcome}
        messageId={hasValidMessage ? messageId : ""}
        scope={session.email}
      />
    </AccountShell>
  );
}
