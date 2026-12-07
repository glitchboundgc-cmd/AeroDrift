import type { ReactNode } from "react";
import { AuthFrame } from "./auth-frame";

type ResetShellProps = {
  title: string;
  description: string;
  children: ReactNode;
};

export function ResetShell({ title, description, children }: ResetShellProps) {
  return (
    <AuthFrame
      eyebrow="Password recovery"
      title={title}
      description={description}
      backHref="/Login"
      backLabel="Back to sign in"
    >
      {children}
    </AuthFrame>
  );
}
