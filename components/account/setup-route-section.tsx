import type { ReactNode } from "react";

type SetupRouteSectionProps = {
  number: "01" | "02" | "03";
  title: string;
  children: ReactNode;
  isLast?: boolean;
};

export function SetupRouteSection({ number, title, children, isLast = false }: SetupRouteSectionProps) {
  return (
    <section className={`relative pl-10 md:pl-12 ${isLast ? "" : "pb-10"}`}>
      {!isLast && <span aria-hidden="true" className="absolute bottom-0 left-[13px] top-5 w-px bg-[#c8d4ca]" />}
      <span className="absolute left-0 top-0 z-10 flex h-7 min-w-7 items-center justify-center rounded-full bg-[#f8f7f1] px-1 font-mono text-[11px] font-bold text-[#377d62]">
        {number}
      </span>
      <h2 className="font-display text-2xl font-bold tracking-[-0.04em] text-[#1d2928]">{title}</h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}
