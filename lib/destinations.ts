import { COUNTRY_OPTIONS, DESTINATION_OPTIONS } from './profile-options';

export type Destination = {
  country: string;
  region: string;
  tagline: string;
  price: string;
  rating: string;
  image: string;
  color: string;
  airportQuery?: string;
};

export type DestinationContent = {
  description: string;
  textSourceName: string;
  textSourceUrl: string;
  imageWarning: string;
  image: {
    url: string;
    sourceUrl: string;
    attribution: string;
    licenseName: string;
    licenseUrl: string;
  } | null;
};

const extraDestinationNames = [
  'Amalfi Coast',
  'Bali',
  'Reykjavík',
];

const knownDestinationNames = new Set([
  ...COUNTRY_OPTIONS.map(({ name }) => name),
  ...DESTINATION_OPTIONS,
  ...extraDestinationNames,
  'Marrakech',
  'Queenstown',
]);

export function isKnownDestinationName(value: string) {
  return knownDestinationNames.has(value.trim());
}
