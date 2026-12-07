export type Airport = {
  iataCode: string;
  name: string;
  city: string;
  country: string;
  label: string;
};

export type DepartureResolution =
  | { state: 'manual' }
  | { state: 'consent-prompt' }
  | { state: 'locating' }
  | { state: 'single-airport'; airport: Airport }
  | { state: 'multiple-airports'; airports: Airport[]; selected?: Airport }
  | { state: 'location-unavailable'; message: string };
