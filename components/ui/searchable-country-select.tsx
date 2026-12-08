"use client";

import { ChevronDown, Search } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { normalizeCountrySearch } from "../../lib/destination-search";
import { COUNTRY_OPTIONS } from "../../lib/profile-options";

type SearchableCountrySelectProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  className: string;
  error?: string;
  ariaDescribedBy?: string;
  required?: boolean;
};

export function SearchableCountrySelect({
  id,
  label,
  value,
  onChange,
  className,
  error,
  ariaDescribedBy,
  required = false,
}: SearchableCountrySelectProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const selectedCountry = COUNTRY_OPTIONS.find((country) => country.code === value);
  const normalizedQuery = normalizeCountrySearch(query);
  const filteredCountries = useMemo(
    () => COUNTRY_OPTIONS.filter((country) => (
      normalizeCountrySearch(country.name).includes(normalizedQuery)
      || normalizeCountrySearch(country.code).includes(normalizedQuery)
    )),
    [normalizedQuery],
  );
  const options = useMemo(() => [
    ...(!required && value ? [{ code: "", name: "Clear selection" }] : []),
    ...filteredCountries,
  ], [filteredCountries, required, value]);
  const currentActiveIndex = Math.min(activeIndex, Math.max(options.length - 1, 0));

  useEffect(() => {
    inputRef.current?.setCustomValidity(
      required && !COUNTRY_OPTIONS.some((country) => country.code === value)
        ? "Choose a country."
        : "",
    );
  }, [required, value]);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
        setQuery("");
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [isOpen]);

  const selectCountry = (code: string, name: string) => {
    onChange(code);
    setQuery(name);
    setIsOpen(false);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      setIsOpen(false);
      setQuery("");
      return;
    }

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        setQuery("");
        setActiveIndex(0);
        return;
      }
      if (options.length > 0) {
        setActiveIndex((index) => (
          event.key === "ArrowDown"
            ? (index + 1) % options.length
            : (index - 1 + options.length) % options.length
        ));
      }
      return;
    }

    if (event.key === "Enter" && isOpen && options[currentActiveIndex]) {
      event.preventDefault();
      const option = options[currentActiveIndex];
      selectCountry(option.code, option.name);
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <input
        ref={inputRef}
        id={id}
        type="text"
        role="combobox"
        autoComplete="off"
        value={isOpen ? query : selectedCountry?.name ?? ""}
        placeholder="Search countries or codes"
        onFocus={() => {
          setQuery("");
          setIsOpen(true);
          const selectedIndex = filteredCountries.findIndex((country) => country.code === value);
          const clearOptionOffset = !required && value ? 1 : 0;
          setActiveIndex(selectedIndex >= 0 ? selectedIndex + clearOptionOffset : 0);
        }}
        onChange={(event) => {
          const nextQuery = event.target.value;
          setQuery(nextQuery);
          setIsOpen(true);
          setActiveIndex(0);
          if (value) onChange("");
        }}
        onBlur={() => {
          window.setTimeout(() => {
            if (!rootRef.current?.contains(document.activeElement)) {
              setIsOpen(false);
              setQuery("");
            }
          }, 0);
        }}
        onKeyDown={handleKeyDown}
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        aria-activedescendant={isOpen && options.length ? `${listboxId}-${currentActiveIndex}` : undefined}
        aria-invalid={Boolean(error)}
        aria-describedby={ariaDescribedBy}
        required={required}
        className={`${className} pr-10`}
      />
      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-muted" aria-hidden="true">
        {isOpen ? <Search size={15} /> : <ChevronDown size={15} />}
      </span>
      {isOpen && (
        <div
          className="absolute left-0 right-0 top-[calc(100%+4px)] z-[100] max-h-64 overflow-y-auto rounded-xl border border-line bg-white p-1.5 shadow-xl"
        >
          <div id={listboxId} role="listbox" aria-label={`${label} options`}>
            {options.map((country, index) => (
              <button
                key={country.code || "clear"}
                id={`${listboxId}-${index}`}
                type="button"
                role="option"
                aria-selected={country.code === value}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => selectCountry(country.code, country.name)}
                className={`flex min-h-10 w-full items-center rounded-lg px-3 text-left text-sm transition ${
                  index === currentActiveIndex ? "bg-forest/10 text-forest" : "text-ink hover:bg-paper"
                }`}
              >
                {country.name}
              </button>
            ))}
          </div>
          {options.length === 0 && (
            <p role="status" className="px-3 py-3 text-sm text-muted">No countries found.</p>
          )}
        </div>
      )}
    </div>
  );
}
