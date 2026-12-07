"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";

type HomeAccountLinkProps = {
  className?: string;
  onClick?: () => void;
};

export function HomeAccountLink({ className = "", onClick }: HomeAccountLinkProps) {
  const { status } = useSession();

  if (status === "authenticated") {
    return (
      <Link href="/Account" onClick={onClick} className={className}>
        My account
      </Link>
    );
  }

  return (
    <Link href={`/Login?callbackUrl=${encodeURIComponent("/")}`} onClick={onClick} className={className}>
      Log in
    </Link>
  );
}
