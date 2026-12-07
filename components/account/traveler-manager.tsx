"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import type { SavedTravelerRecord } from "../../lib/traveler-records";
import { MAX_SAVED_TRAVELERS, travelerDisplayName } from "../../lib/traveler-records";
import { getCountryName } from "../../lib/profile-options";
import { TravelerEditor } from "./traveler-editor";
import { PlaneLoader } from "../ui/plane-loader";

type TravelerManagerProps = {
  initialTravelers: SavedTravelerRecord[];
  loadFailed?: boolean;
};

const sortTravelers = (travelers: SavedTravelerRecord[]) =>
  [...travelers].sort((left, right) => Number(right.isDefault) - Number(left.isDefault));

export function TravelerManager({ initialTravelers, loadFailed = false }: TravelerManagerProps) {
  const [travelers, setTravelers] = useState<SavedTravelerRecord[]>(initialTravelers);
  const [editing, setEditing] = useState<SavedTravelerRecord | "new" | null>(null);
  const [removeConfirm, setRemoveConfirm] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState("");
  const [error, setError] = useState("");

  const handleSaved = (traveler: SavedTravelerRecord) => {
    setTravelers((current) => {
      const next = current.filter((item) => item.id !== traveler.id);
      if (traveler.isDefault) {
        for (const item of next) item.isDefault = false;
      }
      return sortTravelers([...next, traveler]);
    });
    setEditing(null);
    setError("");
  };

  const handleRemove = async (traveler: SavedTravelerRecord) => {
    setRemovingId(traveler.id);
    setError("");

    try {
      const response = await fetch(`/api/account/travelers/${traveler.id}`, { method: "DELETE" });
      const result = await response.json().catch(() => ({})) as { error?: string };

      if (!response.ok) throw new Error(result.error || "Traveler could not be removed.");

      const refreshed = await fetch("/api/account/travelers", { cache: "no-store" });
      const data = await refreshed.json() as { travelers?: SavedTravelerRecord[] };
      setTravelers(sortTravelers(data.travelers || []));
      setRemoveConfirm(null);
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "Traveler could not be removed.");
    } finally {
      setRemovingId("");
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-[-0.05em] text-[#1d2928] md:text-4xl">Saved travelers</h1>
          <p className="mt-2 max-w-lg text-sm leading-6 text-[#718078]">
            These details fill the booking form: legal name, contact, passport, and travel preferences. Card numbers and payment credentials are never stored.
          </p>
        </div>
        {travelers.length < MAX_SAVED_TRAVELERS && !editing && (
          <button
            type="button"
            onClick={() => { setError(""); setEditing("new"); }}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#e76f51] px-4 text-sm font-bold text-white transition hover:bg-[#d85f43] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62] focus-visible:ring-offset-2"
          >
            <Plus aria-hidden="true" size={16} />
            Add traveler
          </button>
        )}
      </div>

      {loadFailed && (
        <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          Saved travelers could not be loaded. Check the database connection and refresh.
        </p>
      )}

      {error && (
        <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {editing && (
        <TravelerEditor
          initial={editing === "new" ? null : editing}
          onSaved={handleSaved}
          onCancel={() => setEditing(null)}
        />
      )}

      {travelers.length > 0 ? (
        <ul className="mt-6 divide-y divide-[#dfe6db] border-y border-[#dfe6db]">
          {travelers.map((traveler) => (
            <li key={traveler.id} className="flex min-h-[72px] flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-bold text-[#1d2928]">{travelerDisplayName(traveler)}</p>
                  {traveler.isDefault && (
                    <span className="rounded-full bg-[#eef5ed] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#245943]">
                      Default
                    </span>
                  )}
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#718078]">
                  <span>{traveler.givenName} {traveler.familyName}</span>
                  <span className="break-all">{traveler.email}</span>
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#718078]">
                  <span>Nationality {getCountryName(traveler.nationality)}</span>
                  <span>Residence {getCountryName(traveler.countryOfResidence)}</span>
                  <span>{traveler.phone}</span>
                </p>
              </div>

              {removeConfirm === traveler.id ? (
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className="font-semibold text-[#1d2928]">Remove {travelerDisplayName(traveler)}?</span>
                  <span className="text-[#718078]">Earlier bookings keep their details.</span>
                  <button
                    type="button"
                    onClick={() => setRemoveConfirm(null)}
                    className="min-h-9 rounded-full px-3 font-bold text-[#245943] underline-offset-4 transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemove(traveler)}
                    disabled={removingId === traveler.id}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 font-bold text-red-700 transition hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 disabled:cursor-wait disabled:opacity-60"
                  >
                    {removingId === traveler.id && <PlaneLoader size={20} decorative />}
                    Remove
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => { setError(""); setEditing(traveler); }}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-bold text-[#245943] transition hover:bg-[#eef5ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62]"
                  >
                    <Pencil aria-hidden="true" size={14} />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setRemoveConfirm(traveler.id)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-bold text-[#718078] transition hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                  >
                    <Trash2 aria-hidden="true" size={14} />
                    Remove
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        !editing && (
          <div className="mt-6 rounded-2xl bg-[#eef5ed] p-6">
            <p className="text-sm font-bold text-[#1d2928]">No saved travelers</p>
            <p className="mt-1 max-w-md text-sm leading-6 text-[#718078]">
              Add the details once and reuse them at checkout on any device.
            </p>
            <button
              type="button"
              onClick={() => { setError(""); setEditing("new"); }}
              className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#e76f51] px-4 text-sm font-bold text-white transition hover:bg-[#d85f43] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62] focus-visible:ring-offset-2"
            >
              <Plus aria-hidden="true" size={16} />
              Add traveler
            </button>
          </div>
        )
      )}

      <p className="mt-5 text-xs text-[#718078]">
        {travelers.length} of {MAX_SAVED_TRAVELERS} saved
      </p>
    </div>
  );
}
