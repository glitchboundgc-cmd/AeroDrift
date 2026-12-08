export type Flight = {
  id: string;
  airline: string;
  route: string;
  departure: string;
  arrival: string;
  departureAt?: string;
  arrivalAt?: string;
  departureDate?: string;
  arrivalDate?: string;
  duration: string;
  price: number;
  currency: string;
  availability?: "available";
  offerExpiresAt?: string;
  stops?: number;
  originCode?: string;
  destinationCode?: string;
  destinationCountry?: string;
  liveMode?: boolean;
};

export type FlightSearchMeta = {
  provider: string;
  liveMode: boolean;
  originCode?: string;
  destinationCode?: string;
};

export type FlightDateSuggestion = {
  date: string;
  flightCount: number;
  departureTimes: string[];
};
