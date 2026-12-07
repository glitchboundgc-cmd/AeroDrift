import { getData } from "country-list";

export const COUNTRY_OPTIONS = getData()
  .filter((country) => /^[A-Z]{2}$/.test(country.code))
  .map((country) => ({ code: country.code, name: country.name }))
  .sort((a, b) => a.name.localeCompare(b.name));

export const COUNTRY_CODES = new Set(COUNTRY_OPTIONS.map((country) => country.code));

export const DESTINATION_OPTIONS = [
  "Amalfi Coast",
  "Barcelona",
  "Cape Town",
  "Copenhagen",
  "Dubai",
  "Edinburgh",
  "Istanbul",
  "Kyoto",
  "Lisbon",
  "London",
  "Marrakech",
  "Melbourne",
  "New York",
  "Paris",
  "Queenstown",
  "Rome",
  "Singapore",
  "Tokyo",
  "Vancouver",
  "Zanzibar",
] as const;

export const TRAVEL_STYLES = [
  {
    id: "slow-stays",
    label: "Slow stays",
    description: "Fewer stops and more time in each place",
    icon: "footprints",
  },
  {
    id: "city-weekends",
    label: "City weekends",
    description: "Neighborhoods, museums, and short breaks",
    icon: "building-2",
  },
  {
    id: "nature-trips",
    label: "Nature trips",
    description: "Trails, parks, and open landscapes",
    icon: "mountain-snow",
  },
  {
    id: "food-focused",
    label: "Food-focused trips",
    description: "Markets, restaurants, and local specialties",
    icon: "utensils",
  },
  {
    id: "coastal-rest",
    label: "Coastal rest",
    description: "Beaches, quiet stays, and unhurried days",
    icon: "waves",
  },
] as const;

export type TravelStyle = (typeof TRAVEL_STYLES)[number]["id"];

export const TRAVEL_STYLE_IDS = new Set<string>(TRAVEL_STYLES.map((style) => style.id));

export const getCountryName = (code: string | null | undefined) =>
  COUNTRY_OPTIONS.find((country) => country.code === code)?.name || code || "Not set";

export const getTravelStyleLabel = (style: string) =>
  TRAVEL_STYLES.find((option) => option.id === style)?.label || style;
