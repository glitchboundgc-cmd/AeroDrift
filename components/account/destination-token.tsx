import { X } from "lucide-react";

type DestinationTokenProps = {
  name: string;
  onRemove: () => void;
};

export function DestinationToken({ name, onRemove }: DestinationTokenProps) {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-md bg-[#eef5ed] px-2.5 py-1.5 text-xs font-semibold text-[#245943]">
      <span className="truncate">{name}</span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${name}`}
        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition hover:bg-[#dce9de] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62]"
      >
        <X aria-hidden="true" size={13} />
      </button>
    </span>
  );
}
