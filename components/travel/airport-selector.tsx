'use client';

import { Check, ChevronDown, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import type { Airport } from '../../lib/airports';

type AirportSelectorProps = {
  airports: Airport[];
  selectedAirport: Airport | null;
  triggerLabel?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (airport: Airport) => void;
};

export function AirportSelector({
  airports,
  selectedAirport,
  triggerLabel,
  open,
  onOpenChange,
  onSelect,
}: AirportSelectorProps) {
  const listboxId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [activeIndex, setActiveIndex] = useState(0);

  const selectedIndex = selectedAirport
    ? airports.findIndex((airport) => airport.iataCode === selectedAirport.iataCode)
    : -1;
  const activeOptionIndex = selectedIndex >= 0
    ? selectedIndex
    : Math.min(activeIndex, Math.max(0, airports.length - 1));

  useEffect(() => {
    if (!open || airports.length === 0) return;
    const timer = window.setTimeout(() => optionRefs.current[activeOptionIndex]?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [activeOptionIndex, airports.length, open]);

  const closeSelector = () => {
    onOpenChange(false);
    window.setTimeout(() => triggerRef.current?.focus(), 0);
  };

  const selectAirport = (airport: Airport) => {
    onSelect(airport);
    closeSelector();
  };

  const moveActive = (direction: 1 | -1) => {
    if (airports.length === 0) return;
    setActiveIndex((current) => (current + direction + airports.length) % airports.length);
  };

  const handleListboxKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      moveActive(1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveActive(-1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setActiveIndex(Math.max(0, airports.length - 1));
    } else if ((event.key === 'Enter' || event.key === ' ') && airports[activeOptionIndex]) {
      event.preventDefault();
      selectAirport(airports[activeOptionIndex]);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      closeSelector();
    }
  };

  const airportOptions = (mobile = false) => (
    <div
      id={mobile ? `${listboxId}-mobile` : listboxId}
      role="listbox"
      aria-label="Departure airports"
      tabIndex={-1}
      onKeyDown={handleListboxKeyDown}
      className={`max-h-[280px] overflow-y-auto p-2 ${mobile ? '' : 'rounded-[14px] border border-[#e3e9e1] bg-white shadow-xl'}`}
    >
      {airports.map((airport, index) => {
        const isSelected = selectedAirport?.iataCode === airport.iataCode;
        return (
          <button
            key={airport.iataCode}
            ref={(element) => { optionRefs.current[index] = element; }}
            type="button"
            role="option"
            aria-selected={isSelected}
            tabIndex={index === activeOptionIndex ? 0 : -1}
            onMouseEnter={() => setActiveIndex(index)}
            onClick={() => selectAirport(airport)}
            className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62] focus-visible:ring-offset-1 ${isSelected ? 'bg-[#eef5ed]' : 'hover:bg-[#eef5ed]'}`}
          >
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-[#1d2928]">{airport.label}</span>
              <span className="mt-0.5 block font-mono text-[11px] text-[#377d62]">{airport.iataCode}</span>
            </span>
            {isSelected && <Check aria-hidden="true" size={16} className="shrink-0 text-[#377d62]" />}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        onClick={() => onOpenChange(!open)}
        className="flex min-h-[50px] w-full items-center gap-3 rounded-xl border border-[#e3e9e1] bg-white px-4 py-3 text-left text-sm text-[#718078] transition hover:border-[#a8c4ad] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62] focus-visible:ring-offset-2"
      >
        <span className="min-w-0 flex-1 truncate">{triggerLabel || 'Choose a departure airport'}</span>
        <ChevronDown aria-hidden="true" size={16} className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && <div className="absolute left-0 right-0 top-full z-50 mt-2 hidden md:block">{airportOptions()}</div>}

      {open && (
        <div
          className="fixed inset-0 z-[70] flex items-end bg-[#1d2928]/50 md:hidden"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeSelector();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${listboxId}-title`}
            className="w-full rounded-t-[28px] bg-[#f8f7f1] p-4"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 id={`${listboxId}-title`} className="text-xl font-bold tracking-[-0.04em] text-[#1d2928]">Choose a departure airport</h2>
              <button
                type="button"
                aria-label="Close airport choices"
                onClick={closeSelector}
                className="rounded-full p-2 text-[#1d2928] transition hover:bg-[#eef5ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62]"
              >
                <X aria-hidden="true" size={18} />
              </button>
            </div>
            {airportOptions(true)}
          </div>
        </div>
      )}
    </div>
  );
}
