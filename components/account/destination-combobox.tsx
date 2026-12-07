"use client";

import { ChevronDown } from "lucide-react";
import { useId, useRef, useState } from "react";
import { DESTINATION_OPTIONS } from "../../lib/profile-options";
import { DestinationToken } from "./destination-token";

type DestinationComboboxProps = {
  id?: string;
  value: string[];
  onChange: (destinations: string[]) => void;
  error?: string;
};

const normalize = (value: string) => value.trim().replace(/\s+/g, " ");

export function DestinationCombobox({ id, value, onChange, error }: DestinationComboboxProps) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const listboxId = `${inputId}-listbox`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [announcement, setAnnouncement] = useState("");

  const suggestions = DESTINATION_OPTIONS.filter((destination) => {
    const matchesQuery = !query.trim() || destination.toLowerCase().includes(query.trim().toLowerCase());
    const alreadySelected = value.some((selected) => selected.toLowerCase() === destination.toLowerCase());
    return matchesQuery && !alreadySelected;
  });
  const activeSuggestion = suggestions[Math.min(activeIndex, Math.max(0, suggestions.length - 1))];

  const addDestination = (destination: string) => {
    const normalized = normalize(destination);
    if (!normalized) return;
    if (value.some((selected) => selected.toLowerCase() === normalized.toLowerCase())) {
      setAnnouncement(`${normalized} is already selected.`);
      return;
    }
    onChange([...value, normalized]);
    setQuery("");
    setOpen(false);
    setActiveIndex(0);
    setAnnouncement(`${normalized} added.`);
    inputRef.current?.focus();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((current) => suggestions.length === 0 ? 0 : (current + 1) % suggestions.length);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((current) => suggestions.length === 0 ? 0 : (current - 1 + suggestions.length) % suggestions.length);
      return;
    }
    if (event.key === "Enter" && open && activeSuggestion) {
      event.preventDefault();
      addDestination(activeSuggestion);
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      return;
    }
    if (event.key === "Backspace" && !query && value.length > 0) {
      onChange(value.slice(0, -1));
      setAnnouncement(`${value[value.length - 1]} removed.`);
    }
  };

  return (
    <div>
      <div
        className={`relative flex min-h-12 flex-wrap items-center gap-2 rounded-xl border bg-white px-3 py-2 transition-colors focus-within:ring-2 focus-within:ring-[#377d62]/25 ${error ? "border-red-400" : "border-[#c8d4ca] focus-within:border-[#377d62]"}`}
      >
        {value.map((destination) => (
          <DestinationToken
            key={destination}
            name={destination}
            onRemove={() => {
              onChange(value.filter((item) => item !== destination));
              setAnnouncement(`${destination} removed.`);
              inputRef.current?.focus();
            }}
          />
        ))}
        <div className="flex min-w-[12rem] flex-1 items-center gap-2">
          <input
            ref={inputRef}
            id={inputId}
            type="text"
            role="combobox"
            aria-label="Favorite destinations"
            aria-autocomplete="list"
            aria-controls={open ? listboxId : undefined}
            aria-expanded={open}
            aria-activedescendant={open && activeSuggestion ? `${listboxId}-${activeIndex}` : undefined}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${inputId}-error` : `${inputId}-help`}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={handleKeyDown}
            placeholder="Type a city or country"
            className="min-w-0 flex-1 bg-transparent py-1 text-sm text-[#1d2928] outline-none placeholder:text-[#a5b0aa]"
          />
          <ChevronDown aria-hidden="true" size={16} className={`shrink-0 text-[#718078] transition-transform ${open ? "rotate-180" : ""}`} />
        </div>
        {open && (
          <div id={listboxId} role="listbox" aria-label="Destination suggestions" className="absolute left-2 right-2 top-[calc(100%+8px)] z-30 max-h-60 overflow-y-auto rounded-xl border border-[#c8d4ca] bg-white p-1.5 shadow-xl">
            {suggestions.length > 0 ? suggestions.map((destination, index) => (
              <button
                key={destination}
                id={`${listboxId}-${index}`}
                type="button"
                role="option"
                aria-selected={index === activeIndex}
                onMouseEnter={() => setActiveIndex(index)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => addDestination(destination)}
                className={`flex min-h-11 w-full items-center rounded-lg px-3 py-2 text-left text-sm text-[#1d2928] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62] ${index === activeIndex ? "bg-[#eef5ed]" : "hover:bg-[#eef5ed]"}`}
              >
                {destination}
              </button>
            )) : (
              <p className="px-3 py-3 text-sm text-[#718078]">No destinations found</p>
            )}
          </div>
        )}
      </div>
      <p id={`${inputId}-help`} className="mt-2 text-xs leading-5 text-[#718078]">Choose a suggestion, then add another if you like.</p>
      {error && <p id={`${inputId}-error`} role="alert" className="mt-2 text-xs font-semibold leading-5 text-[#a34637]">{error}</p>}
      <p className="sr-only" aria-live="polite">{announcement}</p>
    </div>
  );
}
