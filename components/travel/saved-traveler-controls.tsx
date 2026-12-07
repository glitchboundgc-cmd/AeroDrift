"use client";

import Link from "next/link";
import type { SavedTravelerRecord } from "../../lib/traveler-records";
import { travelerDisplayName } from "../../lib/traveler-records";

type SavedTravelerControlsProps = {
  travelers: SavedTravelerRecord[];
  selectedId: string;
  onSelect: (id: string) => void;
  authenticated: boolean;
  saveDetails: boolean;
  onSaveDetailsChange: (value: boolean) => void;
  notice: string;
};

export function SavedTravelerControls({
  travelers,
  selectedId,
  onSelect,
  authenticated,
  saveDetails,
  onSaveDetailsChange,
  notice,
}: SavedTravelerControlsProps) {
  return (
    <div className="rounded-xl border border-[#dbe4da] bg-[#f8f7f1] p-3">
      {travelers.length > 0 && (
        <div className="mb-3">
          <label htmlFor="saved-traveler" className="mb-1.5 block text-xs font-bold text-[#1d2928]">
            Saved traveler
          </label>
          <select
            id="saved-traveler"
            value={selectedId}
            onChange={(event) => onSelect(event.target.value)}
            className="min-h-11 w-full rounded-lg border border-[#c8d4ca] bg-white px-3 text-sm text-[#1d2928] outline-none transition focus:border-[#377d62] focus:ring-2 focus:ring-[#377d62]/25"
          >
            <option value="">Enter new details</option>
            {travelers.map((traveler) => (
              <option key={traveler.id} value={traveler.id}>
                {travelerDisplayName(traveler)}
              </option>
            ))}
          </select>
        </div>
      )}

      <label className="flex items-start gap-2 text-xs leading-5 text-[#718078]">
        <input
          type="checkbox"
          checked={saveDetails}
          onChange={(event) => onSaveDetailsChange(event.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-[#a8b7aa] text-[#245943] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62]"
        />
        <span>
          Save these details for future bookings{authenticated ? "" : " on this device"}.
        </span>
      </label>

      {notice && <p aria-live="polite" className="mt-2 text-xs font-semibold text-[#377d62]">{notice}</p>}

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        <Link
          href={authenticated ? "/Account/travelers" : `/Login?callbackUrl=${encodeURIComponent("/Account/travelers")}`}
          className="font-bold text-[#245943] underline-offset-4 transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62]"
        >
          {authenticated ? "Manage saved travelers" : "Sign in to sync these details"}
        </Link>
      </div>
    </div>
  );
}
