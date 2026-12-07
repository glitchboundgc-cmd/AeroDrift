export type TicketPassenger = {
  name: string;
  email?: string;
};

export type TicketSeat = {
  designator: string;
  passengerIndex?: number;
};

export type TicketBag = {
  name: string;
  quantity?: number;
};

export type TicketPdfData = {
  bookingReference: string;
  orderId?: string;
  airline?: string;
  flightNumber?: string;
  route?: string;
  originCity?: string;
  destinationCity?: string;
  departureDate?: string;
  departureTime?: string;
  arrivalTime?: string;
  departureAt?: string;
  arrivalAt?: string;
  terminal?: string;
  gate?: string;
  boardingTime?: string;
  travelClass?: string;
  passengers: TicketPassenger[];
  seats?: TicketSeat[];
  bags?: TicketBag[];
  amount?: number;
  currency?: string;
  paymentProvider?: string;
  issuedAt?: string;
  expiresAt?: string;
};
