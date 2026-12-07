'use client';

import { MapPin } from 'lucide-react';

type LocationConsentNoticeProps = {
  onUseLocation: () => void;
  onChooseManually: () => void;
  disabled?: boolean;
};

export function LocationConsentNotice({
  onUseLocation,
  onChooseManually,
  disabled = false,
}: LocationConsentNoticeProps) {
  return (
    <aside
      aria-label="Departure location"
      className="mt-4 flex flex-col gap-2 border-t border-line pt-3.5 text-xs sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="flex items-start gap-1.5 leading-5 text-muted">
        <MapPin aria-hidden="true" size={13} className="mt-1 shrink-0" />
        Use your location to suggest a departure airport.
      </p>
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={onUseLocation}
          disabled={disabled}
          className="font-bold text-forest underline-offset-4 transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60"
        >
          Use location
        </button>
        <button
          type="button"
          onClick={onChooseManually}
          disabled={disabled}
          className="font-medium text-muted underline-offset-4 transition hover:text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60"
        >
          Choose manually
        </button>
      </div>
    </aside>
  );
}
