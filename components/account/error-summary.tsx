import { forwardRef } from "react";

type ErrorSummaryProps = {
  errors: Record<string, string>;
  formId?: string;
};

export const ErrorSummary = forwardRef<HTMLDivElement, ErrorSummaryProps>(function ErrorSummary({ errors, formId = "profile-form" }, ref) {
  const entries = Object.entries(errors);
  if (entries.length === 0) return null;

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      className="mb-8 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900 outline-none focus-visible:ring-2 focus-visible:ring-[#377d62] focus-visible:ring-offset-2"
    >
      <p className="font-bold">Please check the highlighted fields.</p>
      <ul className="mt-2 space-y-1 text-xs leading-5">
        {entries.map(([field, message]) => (
          <li key={field}>
            <a
              href={field === "form" ? `#${formId}` : `#${field}`}
              onClick={() => window.setTimeout(() => document.getElementById(field === "form" ? formId : field)?.focus(), 0)}
              className="underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62]"
            >
              {message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
});
