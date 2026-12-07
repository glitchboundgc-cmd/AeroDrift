'use client';

import { Check, ChevronDown, MapPin } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import type { Airport, DepartureResolution } from '../../lib/airports';
import { AirportSelector } from './airport-selector';
import { PlaneLoader } from '../ui/plane-loader';

type DepartureAirportFieldProps = {
  value: string;
  resolution: DepartureResolution;
  airports: Airport[];
  isLookingUp: boolean;
  lookupError?: string;
  airportSelectorOpen: boolean;
  onAirportSelectorOpenChange: (open: boolean) => void;
  onChange: (value: string) => void;
  onSelect: (airport: Airport) => void;
  onManualSelect: (airport: Airport) => void;
  onChangeAirport: () => void;
};

export function DepartureAirportField({
  value,
  resolution,
  airports,
  isLookingUp,
  lookupError = '',
  airportSelectorOpen,
  onAirportSelectorOpenChange,
  onChange,
  onSelect,
  onManualSelect,
  onChangeAirport,
}: DepartureAirportFieldProps) {
  const listboxId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [manualMenuOpen, setManualMenuOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const activeOptionIndex = Math.min(activeIndex, Math.max(0, airports.length - 1));

  const manualState = resolution.state === 'manual' || resolution.state === 'consent-prompt' || resolution.state === 'location-unavailable';
  const showManualOptions = manualState && manualMenuOpen && value.trim().length > 1;

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showManualOptions || airports.length === 0) {
      if (event.key === 'ArrowDown' && airports.length > 0) setManualMenuOpen(true);
      if (event.key === 'Escape') setManualMenuOpen(false);
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((current) => (current + 1) % airports.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((current) => (current - 1 + airports.length) % airports.length);
    } else if (event.key === 'Enter' && airports[activeOptionIndex]) {
      event.preventDefault();
      onManualSelect(airports[activeOptionIndex]);
      setManualMenuOpen(false);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setManualMenuOpen(false);
    }
  };

  const handleManualChange = (nextValue: string) => {
    setManualMenuOpen(true);
    onChange(nextValue);
  };

  return (
    <>
      <label htmlFor="origin" className="mb-2 block text-[10px] font-bold uppercase tracking-[0.16em] text-muted">From</label>
      <div className="relative">
        {resolution.state === 'locating' && (
          <div
            aria-live="polite"
            className="flex min-h-11 items-center gap-2.5 rounded-lg border border-line-strong bg-surface px-3 py-2.5 text-sm text-muted"
          >
            <MapPin aria-hidden="true" size={15} className="shrink-0 text-muted" />
            <span>Finding nearby airports…</span>
            <PlaneLoader size={26} decorative className="ml-auto" />
          </div>
        )}

        {resolution.state === 'single-airport' && (
          <div className="flex min-h-11 items-center gap-2.5 rounded-lg border border-line-strong bg-surface px-3 py-2">
            <MapPin aria-hidden="true" size={15} className="shrink-0 text-muted" />
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-2">
                <span className="truncate text-sm font-semibold text-ink">{resolution.airport.label}</span>
                <span className="shrink-0 route-code text-forest">{resolution.airport.iataCode}</span>
              </div>
              <span className="mt-0.5 flex items-center gap-1 text-[10px] font-semibold text-success"><Check aria-hidden="true" size={12} />Departure detected</span>
            </div>
            <button
              type="button"
              onClick={onChangeAirport}
              className="shrink-0 text-[11px] font-bold text-forest underline-offset-4 transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2"
            >
              Change
            </button>
          </div>
        )}

        {resolution.state === 'multiple-airports' && !resolution.selected && (
          <AirportSelector
            airports={resolution.airports}
            selectedAirport={resolution.selected || null}
            triggerLabel={value || undefined}
            open={airportSelectorOpen}
            onOpenChange={onAirportSelectorOpenChange}
            onSelect={onSelect}
          />
        )}

        {manualState && (
          <>
            <div className="flex min-h-11 items-center gap-2.5 rounded-lg border border-line-strong bg-surface px-3 py-2.5 focus-within:border-forest focus-within:ring-2 focus-within:ring-forest/15">
              <MapPin aria-hidden="true" size={15} className="shrink-0 text-muted" />
              <input
                ref={inputRef}
                id="origin"
                role="combobox"
                aria-autocomplete="list"
                aria-controls={showManualOptions ? listboxId : undefined}
                aria-expanded={showManualOptions}
                aria-activedescendant={showManualOptions && airports[activeOptionIndex] ? `${listboxId}-${airports[activeOptionIndex].iataCode}` : undefined}
                value={value}
                onChange={(event) => handleManualChange(event.target.value)}
                onFocus={() => { if (value.trim().length > 1 && airports.length > 0) setManualMenuOpen(true); }}
                onKeyDown={handleInputKeyDown}
                placeholder="Search your departure airport"
                className="w-full bg-transparent text-sm outline-none placeholder:text-[#9aa59d]"
              />
              {isLookingUp && <PlaneLoader size={22} decorative />}
              <ChevronDown aria-hidden="true" size={14} className="shrink-0 text-muted" />
            </div>
            {showManualOptions && (
              <div id={listboxId} role="listbox" aria-label="Airport suggestions" className="absolute left-0 right-0 top-[52px] z-50 max-h-[280px] overflow-y-auto rounded-xl border border-line bg-surface p-1.5 shadow-xl">
                {isLookingUp && airports.length === 0 && <p aria-live="polite" className="p-3 text-sm text-[#718078]">Finding airports…</p>}
                {lookupError && <p role="alert" className="p-3 text-sm text-[#a34637]">{lookupError}</p>}
                {!isLookingUp && !lookupError && airports.length === 0 && <p className="p-3 text-sm text-[#718078]">No airports found.</p>}
                {airports.map((airport, index) => (
                  <button
                    key={airport.iataCode}
                    id={`${listboxId}-${airport.iataCode}`}
                    type="button"
                    role="option"
                    aria-selected={false}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => { onManualSelect(airport); setManualMenuOpen(false); inputRef.current?.focus(); }}
                    className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest ${index === activeOptionIndex ? 'bg-surface-muted' : 'hover:bg-surface-muted'}`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-ink">{airport.label}</span>
                      <span className="mt-0.5 block route-code text-forest">{airport.iataCode}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {resolution.state === 'multiple-airports' && !resolution.selected && (
        <p aria-live="polite" className="mt-2 text-xs text-[#718078]">Several nearby airports were found.</p>
      )}
      {resolution.state === 'location-unavailable' && (
        <p aria-live="polite" className="mt-2 text-xs font-medium text-[#a34637]">{resolution.message}</p>
      )}
    </>
  );
}
