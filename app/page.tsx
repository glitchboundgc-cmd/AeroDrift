'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  CalendarDays,
  ChevronDown,
  Minus,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import { useSession } from 'next-auth/react';
import { BookingConfirmationDialog, type ConfirmationDetails } from '../components/checkout/booking-confirmation-dialog';
import { CheckoutDialog, type CheckoutBilling, type CheckoutPaymentMethod } from '../components/checkout/checkout-dialog';
import { FlightResultsView } from '../components/travel/flight-results-view';
import { BookingRequirementsDialog, type BookingPassenger } from '../components/travel/booking-requirements-dialog';
import { DepartureAirportField } from '../components/travel/departure-airport-field';
import { DestinationCard } from '../components/travel/destination-card';
import { ItineraryFeatureCard } from '../components/travel/itinerary-feature-card';
import { LocationConsentNotice } from '../components/travel/location-consent-notice';
import { TravelHeroSlideshow } from '../components/travel/travel-hero-slideshow';
import { SiteFooter } from '../components/ui/site-footer';
import { SiteHeader } from '../components/ui/site-header';
import type { Airport, DepartureResolution } from '../lib/airports';
import type { Destination } from '../lib/destinations';
import { normalizeCountrySearch } from '../lib/destination-search';
import { downloadTicketPdf } from '../lib/download-ticket-pdf';
import { getTicketExpiryDate } from '../lib/ticket-validity';
import { redirectToBookingMessage } from '../lib/booking-messages';
import type { BagAncillary, PassengerAncillaries } from '../lib/duffel-ancillaries';
import type { Flight, FlightDateSuggestion, FlightSearchMeta } from '../lib/flight-types';
import { getAreaCode } from '../lib/phone';
import { COUNTRY_OPTIONS } from '../lib/profile-options';
import { readDeviceTravelers, upsertDeviceTraveler } from '../lib/saved-travelers-client';
import {
  buildIdentityDocument,
  EMPTY_BOOKING_REQUIREMENTS,
  fromPassenger,
  validateSavedTraveler,
  type BookingRequirements,
  type SavedTravelerRecord,
} from '../lib/traveler-records';

type AirportLookupRequest = {
  query?: string;
  city?: string;
  country?: string;
  countryCode?: string;
};

type AirportLookupResponse = {
  airports?: Airport[];
  error?: string;
};

type AirportLookupResult = {
  airports: Airport[];
  error?: string;
};

const cacheBust = (url: string) => `${url}${url.includes('?') ? '&' : '?'}_=${Date.now()}`;
const PENDING_BOOKING_KEY = 'aerodrift-pending-booking';

const lookupAirports = async (
  requestBody: AirportLookupRequest,
  signal?: AbortSignal,
): Promise<AirportLookupResult> => {
  try {
    const response = await fetch(cacheBust('/api/airports'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
      cache: 'no-store',
      signal,
    });
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.toLowerCase().includes('json')) {
      return {
        airports: [],
        error: response.status === 404
          ? 'Airport search API was not found (404). Confirm the latest app deployment is active.'
          : `Airport search returned an invalid response (HTTP ${response.status}).`,
      };
    }

    let result: AirportLookupResponse;
    try {
      result = await response.json() as AirportLookupResponse;
    } catch {
      return { airports: [], error: 'Airport search returned invalid JSON.' };
    }
    if (!response.ok) {
      return { airports: [], error: result.error || 'Airport search failed.' };
    }
    if (!Array.isArray(result.airports)) {
      return { airports: [], error: 'Airport search returned invalid results.' };
    }
    return { airports: result.airports };
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return { airports: [] };
    return {
      airports: [],
      error: error instanceof Error ? error.message : 'Airport search is temporarily unavailable.',
    };
  }
};

const lookupAirport = async (query: string): Promise<Airport | null> => {
  if (!query.trim()) return null;
  const result = await lookupAirports({ query });
  if (result.error) throw new Error(result.error);
  return result.airports[0] || null;
};

type LocationResponse = {
  city?: string;
  country?: string;
  countryName?: string;
  region?: string;
};

type PaymentMethod = CheckoutPaymentMethod;

type BookingConfirmation = ConfirmationDetails;

type BookingDraft = {
  passengers?: { title?: string; given_name: string; family_name: string; email: string }[];
  flight?: Flight;
  paymentProvider?: string;
  amount?: number;
  currency?: string;
  departureDate?: string;
  ancillarySnapshot?: ConfirmationDetails["ancillarySnapshot"];
};

type OrderResponse = {
  orderId?: string;
  bookingReference?: string;
  departureAt?: string;
  arrivalAt?: string;
  departureDate?: string;
  departure?: string;
  arrival?: string;
  documents?: { url?: string; download_url?: string }[];
  error?: string;
};

type PendingBookingIntent = {
  flight: Flight;
  date: string;
  travelers: number;
  originLabel?: string;
  destinationLabel?: string;
  originCode?: string;
  destinationCode?: string;
};

const emptyPassenger = (): BookingPassenger => ({
  title: 'mr',
  given_name: '',
  family_name: '',
  gender: 'm',
  born_on: '',
  email: '',
  phone_number: '',
});

const emptyRequirements = (): BookingRequirements => ({ ...EMPTY_BOOKING_REQUIREMENTS });

const buildBookingConfirmation = (order: OrderResponse, draft: BookingDraft): BookingConfirmation => {
  const documents = Array.isArray(order.documents) ? order.documents : [];
  const document = documents.find((item) => item.url || item.download_url);

  return {
    bookingReference: order.bookingReference || order.orderId || '',
    orderId: order.orderId || '',
    airline: draft.flight?.airline || 'Airline',
    route: draft.flight?.route || 'Confirmed itinerary',
    departure: order.departure || draft.flight?.departure || 'See booking documents',
    arrival: order.arrival || draft.flight?.arrival || 'See booking documents',
    passengerName: `${draft.passengers?.[0]?.given_name || ''} ${draft.passengers?.[0]?.family_name || ''}`.trim(),
    email: draft.passengers?.[0]?.email || '',
    documentsAvailable: documents.length > 0,
    officialDocumentUrl: document?.url || document?.download_url || '',
    paymentProvider: draft.paymentProvider || '',
    destinationCountry: draft.flight?.destinationCountry || '',
    passengers: draft.passengers?.map((passenger) => ({
      title: passenger.title,
      given_name: passenger.given_name,
      family_name: passenger.family_name,
      email: passenger.email,
    })),
    amount: draft.amount,
    currency: draft.currency,
    departureDate: order.departureDate || draft.departureDate,
    departureAt: order.departureAt,
    arrivalAt: order.arrivalAt,
    ancillarySnapshot: draft.ancillarySnapshot || null,
  };
};

const applePayPaymentMethod: PaymentMethod = {
  id: 'applepay',
  provider: 'Apple Pay',
  label: 'Apple Pay wallet',
  detail: 'Via Stripe Checkout on compatible Apple devices',
};

const paymentMethodsByRegion: Record<string, PaymentMethod[]> = {
  africa: [
    { id: 'flutterwave', provider: 'Flutterwave', label: 'Card or mobile money', detail: 'Popular across Africa' },
    { id: 'paystack', provider: 'Paystack', label: 'Card, bank, or transfer', detail: 'Popular in West Africa' },
    { id: 'stripe', provider: 'Stripe', label: 'Credit or debit card', detail: 'Available internationally' },
    applePayPaymentMethod,
  ],
  asia: [
    { id: 'stripe', provider: 'Stripe', label: 'Credit or debit card', detail: 'Available internationally' },
    applePayPaymentMethod,
    { id: 'paypal', provider: 'PayPal', label: 'PayPal wallet', detail: 'Fast and familiar' },
    { id: 'grabpay', provider: 'GrabPay', label: 'GrabPay wallet', detail: 'Popular in Southeast Asia' },
  ],
  europe: [
    { id: 'stripe', provider: 'Stripe', label: 'Card or bank payment', detail: 'Secure international checkout' },
    applePayPaymentMethod,
    { id: 'paypal', provider: 'PayPal', label: 'PayPal wallet', detail: 'Fast and familiar' },
    { id: 'klarna', provider: 'Klarna', label: 'Pay later', detail: 'Available in selected countries' },
  ],
  india: [
    { id: 'razorpay', provider: 'Razorpay', label: 'UPI, card, or net banking', detail: 'Built for India' },
    { id: 'payu', provider: 'PayU', label: 'UPI, card, or wallet', detail: 'Popular in India' },
    { id: 'stripe', provider: 'Stripe', label: 'Credit or debit card', detail: 'Available internationally' },
    applePayPaymentMethod,
  ],
  middleEast: [
    { id: 'stripe', provider: 'Stripe', label: 'Credit or debit card', detail: 'Available internationally' },
    applePayPaymentMethod,
    { id: 'paypal', provider: 'PayPal', label: 'PayPal wallet', detail: 'Fast and familiar' },
    { id: 'checkout', provider: 'Checkout.com', label: 'Local cards and wallets', detail: 'Regional coverage' },
  ],
  default: [
    { id: 'stripe', provider: 'Stripe', label: 'Credit or debit card', detail: 'Available internationally' },
    applePayPaymentMethod,
    { id: 'paypal', provider: 'PayPal', label: 'PayPal wallet', detail: 'Fast and familiar' },
  ],
};

const destinations: Destination[] = [
  { country: 'Amalfi Coast', region: 'Italy', tagline: 'Cliffside villages, lemon groves, and blue-water days.', price: '$1,240', rating: '4.9', image: 'https://images.unsplash.com/photo-1533105079780-92b9be482077?auto=format&fit=crop&w=1000&q=85', color: '#f2c78e', airportQuery: 'Naples, Italy' },
  { country: 'Kyoto', region: 'Japan', tagline: 'Quiet temples, lantern-lit lanes, and matcha mornings.', price: '$1,680', rating: '4.8', image: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1000&q=85', color: '#d4a47c', airportQuery: 'Kyoto, Japan' },
  { country: 'Marrakech', region: 'Morocco', tagline: 'Rose-colored riads, souks, and desert horizons.', price: '$980', rating: '4.7', image: 'https://images.pexels.com/photos/17649841/pexels-photo-17649841.jpeg?auto=compress&cs=tinysrgb&w=900&q=80', color: '#d28d6d', airportQuery: 'Marrakech, Morocco' },
  { country: 'Queenstown', region: 'New Zealand', tagline: 'Alpine air, wild trails, and lake-blue stillness.', price: '$1,920', rating: '4.9', image: 'https://images.unsplash.com/photo-1530656131887-4765f003e900?auto=format&fit=crop&w=900&q=80', color: '#91b9b2', airportQuery: 'Queenstown, New Zealand' },
  { country: 'Bali', region: 'Indonesia', tagline: 'Rice terraces, warm water, and temple mornings.', price: '$1,140', rating: '4.8', image: 'https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1000&q=85', color: '#a9c4a1', airportQuery: 'Denpasar, Indonesia' },
  { country: 'Lisbon', region: 'Portugal', tagline: 'Tiled streets, river light, and late dinners.', price: '$760', rating: '4.7', image: 'https://images.unsplash.com/photo-1555881400-74d7acaacd8b?auto=format&fit=crop&w=1000&q=85', color: '#e2b58c', airportQuery: 'Lisbon, Portugal' },
  { country: 'Cape Town', region: 'South Africa', tagline: 'Mountain walks, cold water, and long summer evenings.', price: '$1,320', rating: '4.9', image: 'https://images.unsplash.com/photo-1580060839134-75a5edca2e99?auto=format&fit=crop&w=1000&q=85', color: '#b7c8b0', airportQuery: 'Cape Town, South Africa' },
  { country: 'Reykjavík', region: 'Iceland', tagline: 'Black sand, hot springs, and clear northern skies.', price: '$890', rating: '4.6', image: 'https://images.unsplash.com/photo-1504893524553-b855bce32c67?auto=format&fit=crop&w=1000&q=85', color: '#b9c8cb', airportQuery: 'Reykjavik, Iceland' },
];

const travelStories = [
  {
    image: '/travel-stories/beach-together.jpg',
    alt: 'Two friends sharing a joyful day by the ocean',
    title: 'A beach day worth the journey',
    description: 'Trade the routine for warm sand, sea air, and time together.',
  },
  {
    image: '/travel-stories/coastal-walk.jpg',
    alt: 'Friends walking a peaceful coastal path',
    title: 'Slow down by the shore',
    description: 'Take the scenic path, find a seaside café, and enjoy the day at your own pace.',
  },
  {
    image: '/travel-stories/lakeside-escape.jpg',
    alt: 'Travelers sharing a map beside a calm alpine lake',
    title: 'Make room for a new view',
    description: 'Discover a lakeside town, share a long lunch, and bring home a story.',
  },
  {
    image: '/travel-stories/hiking-together.jpg',
    alt: 'Two hikers exploring a rugged coastal trail beneath distant hills',
    title: 'Find your next great trail',
    description: 'Fly somewhere new, lace up your boots, and let the open trail set the pace.',
  },
] as const;

const countryNames = COUNTRY_OPTIONS.map(({ name }) => name);

destinations.push(...countryNames.filter((country) => !destinations.some((destination) => destination.region === country)).map((country) => ({
  country,
  region: 'Explore the world',
  tagline: `Build your next story in ${country}.`,
  price: 'Plan your trip',
  rating: 'New',
  image: '/globe.png.png',
  color: '#dce9de',
})));

const countries = [...new Set(countryNames)];
const DESTINATION_REFRESH_MS = 60 * 60 * 1000;
const FEATURED_DESTINATION_COUNT = 4;
const FEATURED_DESTINATION_CYCLES = Math.ceil(destinations.length / FEATURED_DESTINATION_COUNT);


export default function AeroDrift() {
  const [originQuery, setOriginQuery] = useState('');
  const [selectedOrigin, setSelectedOrigin] = useState('');
  const [selectedOriginAirport, setSelectedOriginAirport] = useState<Airport | null>(null);
  const [departureResolution, setDepartureResolution] = useState<DepartureResolution>({ state: 'consent-prompt' });
  const [departureAirports, setDepartureAirports] = useState<Airport[]>([]);
  const [isAirportLookup, setIsAirportLookup] = useState(false);
  const [airportLookupError, setAirportLookupError] = useState('');
  const [airportSelectorOpen, setAirportSelectorOpen] = useState(false);
  const [locationConsent, setLocationConsent] = useState<'unknown' | 'granted' | 'declined'>('unknown');
  const [isLocating, setIsLocating] = useState(false);
  const suppressOriginLookup = useRef(false);
  const handleUseLocationRef = useRef<() => Promise<void>>(() => Promise.resolve());
  const [query, setQuery] = useState('');
  const [selectedCountry, setSelectedCountry] = useState('');
  const [activeDestinationIndex, setActiveDestinationIndex] = useState(0);
  const [selectedDestinationAirport, setSelectedDestinationAirport] = useState<Airport | null>(null);
  const [destinationAirports, setDestinationAirports] = useState<Airport[]>([]);
  const [isDestinationAirportLookup, setIsDestinationAirportLookup] = useState(false);
  const [destinationLookupError, setDestinationLookupError] = useState('');
  const [date, setDate] = useState('');
  const [dateInput, setDateInput] = useState('');
  const [dateError, setDateError] = useState('');
  const [travelers, setTravelers] = useState(1);
  const [departureWindow, setDepartureWindow] = useState<'any' | 'early' | 'morning' | 'afternoon' | 'evening'>('any');
  const [favorites, setFavorites] = useState<string[]>([]);
  const [showAllDestinations, setShowAllDestinations] = useState(false);
  const [featuredDestinationCycle, setFeaturedDestinationCycle] = useState(0);
  const [flightSearchContainer, setFlightSearchContainer] = useState<HTMLDivElement | null>(null);
  const [showPeople, setShowPeople] = useState(false);
  const [showDate, setShowDate] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [selectedFlight, setSelectedFlight] = useState<Flight | null>(null);
  const [showCheckout, setShowCheckout] = useState(false);
  const [paymentMethods, setPaymentMethods] = useState(paymentMethodsByRegion.default);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState('');
  const [paymentRegion, setPaymentRegion] = useState('your region');
  const [locationStatus, setLocationStatus] = useState('Using international payment methods');
  const [travelerLocation, setTravelerLocation] = useState({ city: '', country: '', countryName: '' });
  const [availableFlights, setAvailableFlights] = useState<Flight[]>([]);
  const [dateSuggestions, setDateSuggestions] = useState<FlightDateSuggestion[]>([]);
  const [suggestionWarning, setSuggestionWarning] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [flightError, setFlightError] = useState('');
  const [searchError, setSearchError] = useState('');
  const [paypalLoading, setPaypalLoading] = useState(false);
  const [paypalError, setPaypalError] = useState('');
  const [bookingConfirmation, setBookingConfirmation] = useState<BookingConfirmation | null>(null);
  const [isDownloadingTicket, setIsDownloadingTicket] = useState(false);
  const [ticketDownloadError, setTicketDownloadError] = useState("");
  const [showPassengerForm, setShowPassengerForm] = useState(false);
  const [pendingBookingGate, setPendingBookingGate] = useState(false);
  const [bookingDetailsComplete, setBookingDetailsComplete] = useState(false);
  const [passengers, setPassengers] = useState<BookingPassenger[]>([emptyPassenger()]);
  const [requirements, setRequirements] = useState<BookingRequirements[]>([emptyRequirements()]);
  const [activeTravelerIndex, setActiveTravelerIndex] = useState(0);
  const [billingAddress, setBillingAddress] = useState<CheckoutBilling>({ line1: '', line2: '', city: '', postalCode: '', country: '' });
  const [bookingError, setBookingError] = useState('');
  const [billingError, setBillingError] = useState('');
  const [ancillaryPassengers, setAncillaryPassengers] = useState<PassengerAncillaries[]>([]);
  const [bagOptions, setBagOptions] = useState<BagAncillary[]>([]);
  const [selectedSeatIds, setSelectedSeatIds] = useState<Record<number, string>>({});
  const [selectedBagQuantities, setSelectedBagQuantities] = useState<Record<string, number>>({});
  const [ancillaryStatus, setAncillaryStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [ancillaryMessage, setAncillaryMessage] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [isCompletingOrder, setIsCompletingOrder] = useState(false);
  const [stripeLoading, setStripeLoading] = useState(false);
  const [flightSearchMeta, setFlightSearchMeta] = useState<FlightSearchMeta | null>(null);
  const { data: session, status: sessionStatus } = useSession();
  const [savedTravelers, setSavedTravelers] = useState<SavedTravelerRecord[]>([]);
  const [savedTravelerIds, setSavedTravelerIds] = useState<string[]>(['']);
  const [saveTravelerDetails, setSaveTravelerDetails] = useState(true);
  const [travelerSaveNotice, setTravelerSaveNotice] = useState('');
  const shouldPrefillTraveler = useRef(true);
  const paypalReturnProcessed = useRef(false);

  const focusOrigin = () => {
    window.setTimeout(() => document.getElementById('origin')?.focus(), 0);
  };

  const handleChooseManually = () => {
    setLocationConsent('declined');
    suppressOriginLookup.current = false;
    setAirportLookupError('');
    setDepartureResolution({ state: 'manual' });
    setAirportSelectorOpen(false);
    focusOrigin();
  };

  const selectDepartureAirport = (airport: Airport) => {
    setOriginQuery(airport.label);
    setSelectedOrigin(airport.label);
    setSelectedOriginAirport(airport);
    setDepartureAirports([airport]);
    setAirportLookupError('');
    setDepartureResolution({ state: 'single-airport', airport });
    setAirportSelectorOpen(false);
  };

  const changeDepartureAirport = () => {
    setSelectedOriginAirport(null);
    setSelectedOrigin('');
    setOriginQuery('');
    suppressOriginLookup.current = false;
    setDepartureAirports([]);
    setAirportLookupError('');
    setAirportSelectorOpen(false);
    setDepartureResolution({ state: 'manual' });
    focusOrigin();
  };

  const handleOriginChange = (value: string) => {
    suppressOriginLookup.current = false;
    setOriginQuery(value);
    setSelectedOrigin(value);
    setSelectedOriginAirport(null);
    setDepartureAirports([]);
    setIsAirportLookup(false);
    setAirportLookupError('');
    setDepartureResolution({ state: 'manual' });
    setAirportSelectorOpen(false);
  };

  const selectDestinationAirport = (airport: Airport) => {
    setQuery(airport.label);
    setSelectedCountry(airport.country || airport.iataCode);
    setSelectedDestinationAirport(airport);
    setDestinationAirports([]);
    setIsDestinationAirportLookup(false);
    setDestinationLookupError('');
    setActiveDestinationIndex(0);
  };

  const selectDestinationCountry = (country: string) => {
    setQuery(country);
    setSelectedCountry(country);
    setSelectedDestinationAirport(null);
    setDestinationAirports([]);
    setIsDestinationAirportLookup(false);
    setDestinationLookupError('');
    setActiveDestinationIndex(0);
  };

  const handleUseLocation = async () => {
    if (isLocating) return;

    setLocationConsent('granted');
    setIsLocating(true);
    setAirportSelectorOpen(false);
    setDepartureResolution({ state: 'locating' });
    setDepartureAirports([]);
    suppressOriginLookup.current = true;
    const locationController = new AbortController();
    const locationTimeout = window.setTimeout(() => locationController.abort(), 8000);

    try {
      const locationResponse = await fetch('/api/location', { cache: 'no-store', signal: locationController.signal });
      if (!locationResponse.ok) throw new Error('Location lookup failed.');
      const location = await locationResponse.json() as LocationResponse;
      const city = location.city || '';
      const country = location.country || '';
      const countryName = location.countryName || '';
      const detectedCountry = countryName || country;

      if (!detectedCountry) throw new Error('Country detection failed.');

      setTravelerLocation({ city, country, countryName });
      setOriginQuery(detectedCountry);
      setSelectedOrigin(detectedCountry);
      setSelectedOriginAirport(null);
      setPaymentMethods(paymentMethodsByRegion[location.region || 'default'] || paymentMethodsByRegion.default);
      setPaymentRegion(detectedCountry);
      setLocationStatus('Methods suggested for your location');

      const lookup = await lookupAirports({ country: countryName, countryCode: country });
      if (lookup.error) {
        setDepartureAirports([]);
        setAirportLookupError(lookup.error);
        setDepartureResolution({
          state: 'location-unavailable',
          message: 'Your country was detected, but airport search failed. Choose an airport manually.',
        });
        focusOrigin();
        return;
      }
      const airports = lookup.airports;
      setDepartureAirports(airports);
      if (airports.length === 1) {
        selectDepartureAirport(airports[0]);
      } else if (airports.length > 1) {
        setDepartureResolution({ state: 'multiple-airports', airports });
      } else {
        setDepartureResolution({ state: 'location-unavailable', message: 'We couldn’t identify airports in your country. Choose one manually.' });
        focusOrigin();
      }
    } catch {
      setDepartureAirports([]);
      setAirportLookupError('');
      setDepartureResolution({ state: 'location-unavailable', message: 'We couldn’t detect your country. Choose a departure airport manually.' });
      setLocationStatus('Using international payment methods');
      focusOrigin();
    } finally {
      window.clearTimeout(locationTimeout);
      setIsLocating(false);
    }
  };
  useEffect(() => {
    handleUseLocationRef.current = handleUseLocation;
  });

  useEffect(() => {
    if (sessionStatus === "loading" || paypalReturnProcessed.current) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('planFlight') === '1') {
      const destination = params.get('destination')?.trim() || '';
      const departureDate = params.get('departureDate') || '';
      const travelerCount = Number(params.get('travelers'));
      if (destination && /^\d{4}-\d{2}-\d{2}$/.test(departureDate)) {
        selectDestinationCountry(destination);
        setDate(departureDate);
        setDateInput(formatDateForInput(departureDate));
        setTravelers(Number.isInteger(travelerCount) ? Math.min(12, Math.max(1, travelerCount)) : 1);
        setShowResults(false);
        params.delete('planFlight');
        params.delete('destination');
        params.delete('departureDate');
        params.delete('travelers');
        const useLocation = params.get('useLocation') === '1';
        params.delete('useLocation');
        const query = params.toString();
        window.history.replaceState({}, '', `${window.location.pathname}${query ? `?${query}` : ''}`);
        window.setTimeout(() => {
          document.getElementById('flight-search-title')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          if (useLocation) void handleUseLocationRef.current();
        }, 0);
      }
    }
    if (params.get('personalized') === '1') {
      window.setTimeout(() => document.getElementById('destinations')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
    }
    if (params.get('paypal') === 'cancelled') {
      paypalReturnProcessed.current = true;
      redirectToBookingMessage({
        status: "cancelled",
        title: "PayPal checkout cancelled",
        body: "Checkout was cancelled before your flight booking was confirmed.",
        scope: session?.user?.email || "anonymous",
      });
      return;
    }

    if (params.get('paypal') !== 'success' || !params.get('token')) return;

    paypalReturnProcessed.current = true;
    setPaypalLoading(true);
    fetch(cacheBust('/api/paypal/capture-order'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify({ orderId: params.get('token') }),
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Payment capture failed.');
        const draft = sessionStorage.getItem('aerodrift-booking');
        if (!draft) {
          redirectToBookingMessage({
            status: "attention",
            title: "Payment captured; booking needs checking",
            body: "PayPal captured the payment, but the flight booking details were unavailable to confirm the ticket. Check Bookings before trying again.",
            reference: result.captureId || result.orderId,
            scope: session?.user?.email || "anonymous",
          });
          return;
        }
        const bookingResponse = await fetch('/api/duffel/order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: draft,
        });
        const booking = await bookingResponse.json();
        if (!bookingResponse.ok) throw new Error(`Booking unsuccessful: ${booking.error || 'Payment succeeded, but ticket booking failed.'}`);
        const savedBooking = JSON.parse(draft) as BookingDraft;
        setBookingConfirmation(buildBookingConfirmation(booking as OrderResponse, savedBooking));
        sessionStorage.removeItem('aerodrift-booking');
        redirectToBookingMessage({
          status: "success",
          title: "Flight booking confirmed",
          body: "Your PayPal payment and flight booking were successful. View Bookings for your ticket.",
          route: savedBooking.flight?.route,
          reference: booking.bookingReference || booking.orderId,
          scope: session?.user?.email || "anonymous",
        });
      })
      .catch((error) => {
        redirectToBookingMessage({
          status: "failed",
          title: "Flight booking was not completed",
          body: error instanceof Error ? error.message : "Payment capture or flight booking failed.",
          scope: session?.user?.email || "anonymous",
        });
      })
      .finally(() => setPaypalLoading(false));
  }, [session?.user?.email, sessionStatus]);

  const filteredCountries = useMemo(() => {
    const normalizedQuery = normalizeCountrySearch(query);
    if (!normalizedQuery) return [];

    const matchingCountryNames = countries.filter((country) => normalizeCountrySearch(country).includes(normalizedQuery));
    if (normalizedQuery.length >= 2) {
      const codeMatches = COUNTRY_OPTIONS
        .filter(({ code }) => code.toLowerCase() === normalizedQuery)
        .map(({ name }) => name);
      return [...new Set([...codeMatches, ...matchingCountryNames])];
    }
    return matchingCountryNames;
  }, [query]);

  useEffect(() => {
    if (suppressOriginLookup.current) {
      suppressOriginLookup.current = false;
      setIsAirportLookup(false);
      setAirportLookupError('');
      return;
    }

    if (!originQuery.trim() || selectedOriginAirport) {
      setDepartureAirports([]);
      setIsAirportLookup(false);
      setAirportLookupError('');
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsAirportLookup(true);
      setAirportLookupError('');
      const lookup = await lookupAirports({ query: originQuery }, controller.signal);
      if (controller.signal.aborted) return;
      setDepartureAirports(lookup.airports);
      setAirportLookupError(lookup.error || '');
      setIsAirportLookup(false);
    }, 300);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [originQuery, selectedOriginAirport]);

  useEffect(() => {
    if (selectedCountry || selectedDestinationAirport || query.trim().length < 2) {
      setDestinationAirports([]);
      setIsDestinationAirportLookup(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsDestinationAirportLookup(true);
      const lookup = await lookupAirports({ query }, controller.signal);
      if (controller.signal.aborted) return;
      setDestinationAirports(lookup.airports);
      setDestinationLookupError(lookup.error || '');
      setIsDestinationAirportLookup(false);
    }, 300);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, selectedCountry, selectedDestinationAirport]);

  useEffect(() => {
    const refreshFeaturedDestinations = () => {
      const currentHour = Math.floor(Date.now() / DESTINATION_REFRESH_MS);
      setFeaturedDestinationCycle(currentHour % FEATURED_DESTINATION_CYCLES);
    };

    refreshFeaturedDestinations();

    const msUntilNextHour = DESTINATION_REFRESH_MS - (Date.now() % DESTINATION_REFRESH_MS);
    let hourlyInterval: number | undefined;
    const nextHourTimeout = window.setTimeout(() => {
      refreshFeaturedDestinations();
      hourlyInterval = window.setInterval(refreshFeaturedDestinations, DESTINATION_REFRESH_MS);
    }, msUntilNextHour);

    return () => {
      window.clearTimeout(nextHourTimeout);
      if (hourlyInterval !== undefined) window.clearInterval(hourlyInterval);
    };
  }, []);

  const firstDestination = featuredDestinationCycle * FEATURED_DESTINATION_COUNT;
  const visibleDestinations = showAllDestinations
    ? destinations
    : destinations.slice(firstDestination, firstDestination + FEATURED_DESTINATION_COUNT);
  const destinationSuggestionCount = filteredCountries.length + destinationAirports.length;

  const formatDate = (value: string) => {
    const [year, month, day] = value.split('-').map(Number);
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(year, month - 1, day)));
  };

  const formatDateForInput = (value: string) => {
    if (!value) return '';
    const [year, month, day] = value.split('-').map(Number);
    return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
  };

  const handleDateInput = (value: string) => {
    const digitsOnly = value.replace(/\D/g, '').slice(0, 8);
    let nextValue = digitsOnly;

    if (digitsOnly.length > 2) {
      nextValue = `${digitsOnly.slice(0, 2)}/${digitsOnly.slice(2)}`;
    }
    if (digitsOnly.length > 4) {
      nextValue = `${nextValue.slice(0, 5)}/${nextValue.slice(5)}`;
    }

    setDateInput(nextValue.slice(0, 10));
    setDateError('');
  };

  const commitDateInput = () => {
    setDateError('');
    const match = dateInput.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!match) {
      if (dateInput.length > 0) {
        const maybeDate = dateInput.match(/^\d{1,2}(?:\/\d{1,2})?(?:\/\d{1,4})?$/);
        if (maybeDate) {
          const segments = dateInput.split('/');
          const day = Number(segments[0] || 0);
          const month = Number(segments[1] || 0);
          const year = Number(segments[2] || 0);

          if (segments.length === 3 && (year > 9999 || day > 31 || month > 12 || year <= 0 || day <= 0 || month <= 0)) {
            setDateError('Incorrect date');
            return;
          }
        }
      }
      return;
    }

    const day = Number(match[1]);
    const month = Number(match[2]);
    const year = Number(match[3]);
    const currentYear = new Date().getFullYear();

    if (year > 9999 || day > 31 || month > 12 || day <= 0 || month <= 0 || year <= 0) {
      setDateError('Incorrect date');
      return;
    }

    if (year < currentYear) {
      setDateError('Incorrect date');
      return;
    }

    const parsedDate = new Date(Date.UTC(year, month - 1, day));

    const today = new Date();
    const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
    if (parsedDate.getTime() < todayUtc) {
      setDateError('Incorrect date');
      return;
    }

    if (parsedDate.getUTCFullYear() !== year || parsedDate.getUTCMonth() !== month - 1 || parsedDate.getUTCDate() !== day) {
      setDateError('Incorrect date');
      return;
    }

    const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    setDate(isoDate);
    setDateInput(formatDateForInput(isoDate));
    setShowDate(false);
  };

  const toggleFavorite = (country: string) => {
    setFavorites((current) => current.includes(country) ? current.filter((item) => item !== country) : [...current, country]);
  };

  const searchTrips = async (dateOverride?: string, windowOverride?: typeof departureWindow) => {
    const searchDate = dateOverride ?? date;
    const searchWindow = windowOverride ?? departureWindow;
    if (departureResolution.state === 'multiple-airports' && !selectedOriginAirport) {
      setSearchError('Choose a departure airport before searching.');
      return;
    }
    if (!query.trim() || !searchDate || travelers < 1 || !(selectedOrigin || originQuery || travelerLocation.country)) {
      setSearchError('Please fill in From, To, date, and travelers before searching.');
      return;
    }
    setSearchError('');
    const selectedDate = new Date(`${searchDate}T00:00:00`);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (selectedDate < today) {
      setDateError('Incorrect date');
      setShowDate(true);
      return;
    }
    if (isSearching) return;
    if (flightError) setFlightError('');

    if (dateOverride) {
      setDate(searchDate);
      setDateInput(formatDateForInput(searchDate));
    }
    if (windowOverride) setDepartureWindow(windowOverride);
    setShowResults(true);
    setSelectedFlight(null);
    setShowCheckout(false);
    setFlightError('');
    setFlightSearchMeta(null);
    setAvailableFlights([]);
    setDateSuggestions([]);
    setSuggestionWarning('');
    setIsSearching(true);
    document.getElementById('destinations')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

    try {
      const response = await fetch(cacheBust('/api/flights'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({
          destination: selectedDestinationAirport?.iataCode || selectedCountry || query,
          destinationLabel: selectedDestinationAirport?.label || selectedCountry || query,
          destinationAirportCode: selectedDestinationAirport?.iataCode,
          departureDate: searchDate,
          departureTimestamp: `${searchDate}T00:00:00.000Z`,
          departureTimezoneOffset: new Date().getTimezoneOffset(),
          departureWindow: searchWindow,
          travelers,
          originQuery: selectedOriginAirport?.iataCode || selectedOrigin || originQuery || travelerLocation.city || travelerLocation.country,
          originLabel: selectedOriginAirport?.label || selectedOrigin || originQuery || travelerLocation.countryName || travelerLocation.country,
          originAirportCode: selectedOriginAirport?.iataCode,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Flight search failed.');
      setAvailableFlights(result.flights || []);
      setSelectedFlight(result.flights?.[0] || null);
      const availableDateSuggestions: FlightDateSuggestion[] = Array.isArray(result.dateSuggestions)
        ? result.dateSuggestions
        : [];
      setDateSuggestions(availableDateSuggestions);
      setSuggestionWarning(typeof result.suggestionWarning === 'string' ? result.suggestionWarning : '');
      setFlightSearchMeta({
        provider: typeof result.provider === 'string' ? result.provider : 'duffel',
        liveMode: result.liveMode === true,
        originCode: typeof result.originCode === 'string' ? result.originCode : undefined,
        destinationCode: typeof result.destinationCode === 'string' ? result.destinationCode : undefined,
      });
      if (!result.flights?.length) {
        setFlightError(availableDateSuggestions.length > 0
          ? 'No flights matched that date and time. Review the nearby date and departure-time suggestions below.'
          : searchWindow === 'any'
            ? 'No flights were found for those fields.'
            : 'No flights matched that departure-time preference. Try another time window.');
      }
    } catch (error) {
      setAvailableFlights([]);
      setDateSuggestions([]);
      setSuggestionWarning('');
      setFlightSearchMeta(null);
      setFlightError(error instanceof Error ? error.message : 'Flight search failed.');
    } finally {
      setIsSearching(false);
    }
  };

  const redirectToSignInForBooking = useCallback(() => {
    if (!selectedFlight) return;

    const intent: PendingBookingIntent = {
      flight: selectedFlight,
      date,
      travelers,
      originLabel: selectedOriginAirport?.label
        || selectedOrigin
        || originQuery
        || travelerLocation.countryName
        || travelerLocation.country
        || "Departure",
      destinationLabel: selectedDestinationAirport?.label || selectedCountry || query || "Destination",
      originCode: flightSearchMeta?.originCode || selectedOriginAirport?.iataCode,
      destinationCode: flightSearchMeta?.destinationCode || selectedDestinationAirport?.iataCode,
    };

    try {
      sessionStorage.setItem(PENDING_BOOKING_KEY, JSON.stringify(intent));
    } catch {
      // Private browsing can block storage; the sign-in redirect still works.
    }

    const callbackUrl = `${window.location.pathname}?resumeBooking=1`;
    window.location.assign(`/Login?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  }, [
    date,
    flightSearchMeta,
    originQuery,
    query,
    selectedCountry,
    selectedDestinationAirport,
    selectedFlight,
    selectedOrigin,
    selectedOriginAirport,
    travelerLocation,
    travelers,
  ]);

  const beginBooking = useCallback(() => {
    if (!selectedFlight) return;

    if (sessionStatus === "loading") {
      setPendingBookingGate(true);
      return;
    }

    if (sessionStatus !== "authenticated") {
      redirectToSignInForBooking();
      return;
    }

    setShowCheckout(false);
    setShowPassengerForm(true);
  }, [redirectToSignInForBooking, selectedFlight, sessionStatus]);

  const planCuratedTrip = async (destination: Destination) => {
    setSearchError('');
    setFlightError('');

    const destinationQuery = destination.airportQuery || (destination.region === 'Explore the world'
      ? destination.country
      : `${destination.country}, ${destination.region}`);
    let destinationAirport: Airport | null;
    try {
      destinationAirport = await lookupAirport(destinationQuery);
    } catch (error) {
      setQuery(destination.country);
      setSelectedCountry(destination.country);
      setSelectedDestinationAirport(null);
      setDestinationLookupError('');
      setSearchError(error instanceof Error ? error.message : 'Destination airport search failed.');
      return;
    }

    if (destinationAirport) {
      setQuery(destinationAirport.label);
      setSelectedDestinationAirport(destinationAirport);
    } else {
      setQuery(destination.country);
      setSelectedDestinationAirport(null);
      setSearchError(`We could not find an airport for ${destination.country}. Please choose a destination manually.`);
    }
    setSelectedCountry(destination.country);
    setShowResults(false);
    setSelectedFlight(null);

    window.setTimeout(() => {
      document.getElementById('origin')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 0);
  };

  const suggestedAreaCode = useMemo(() => getAreaCode(travelerLocation.country), [travelerLocation.country]);

  const applySavedTraveler = useCallback((traveler: SavedTravelerRecord, index = 0) => {
    setPassengers((current) => {
      const next = [...current];
      next[index] = {
        title: traveler.title,
        given_name: traveler.givenName,
        family_name: traveler.familyName,
        gender: traveler.gender,
        born_on: traveler.dateOfBirth,
        email: traveler.email,
        phone_number: traveler.phone,
      };
      return next;
    });
    setRequirements((current) => {
      const next = [...current];
      next[index] = {
        nationality: traveler.nationality,
        countryOfResidence: traveler.countryOfResidence,
        passportNumber: traveler.passportNumber,
        passportExpiry: traveler.passportExpiry,
        passportIssuingCountry: traveler.passportIssuingCountry,
        knownTravelerNumber: traveler.knownTravelerNumber,
        seatPreference: traveler.seatPreference,
        baggagePreference: traveler.baggagePreference,
        loyaltyProgram: traveler.loyaltyProgram,
        loyaltyNumber: traveler.loyaltyNumber,
      };
      return next;
    });
    setSavedTravelerIds((current) => {
      const next = [...current];
      next[index] = traveler.id;
      return next;
    });
    setTravelerSaveNotice('');
    setBookingDetailsComplete(false);
    setBookingError('');
  }, []);

  const handleSavedTravelerSelect = (id: string) => {
    const index = Math.max(0, Math.min(activeTravelerIndex, passengers.length - 1));
    setSavedTravelerIds((current) => {
      const next = [...current];
      next[index] = id;
      return next;
    });
    const traveler = savedTravelers.find((item) => item.id === id);
    if (traveler) applySavedTraveler(traveler, index);
  };

  const updatePassenger = (index: number, patch: Partial<BookingPassenger>) => {
    setPassengers((current) => {
      const next = [...current];
      next[index] = { ...(next[index] || emptyPassenger()), ...patch };
      return next;
    });
  };

  const updateRequirements = (index: number, patch: Partial<BookingRequirements>) => {
    setRequirements((current) => {
      const next = [...current];
      next[index] = { ...(next[index] || emptyRequirements()), ...patch };
      return next;
    });
  };

  const copySharedDetails = (index: number) => {
    if (index <= 0) return;
    const leadRequirements = requirements[0] || emptyRequirements();
    const leadPassenger = passengers[0];
    setRequirements((current) => {
      const next = [...current];
      next[index] = {
        ...(next[index] || emptyRequirements()),
        nationality: leadRequirements.nationality,
        countryOfResidence: leadRequirements.countryOfResidence,
        passportIssuingCountry: leadRequirements.passportIssuingCountry,
        seatPreference: leadRequirements.seatPreference,
        baggagePreference: leadRequirements.baggagePreference,
        loyaltyProgram: leadRequirements.loyaltyProgram,
        loyaltyNumber: leadRequirements.loyaltyNumber,
      };
      return next;
    });
    setPassengers((current) => {
      const next = [...current];
      next[index] = {
        ...(next[index] || emptyPassenger()),
        email: next[index]?.email || leadPassenger?.email || '',
        phone_number: next[index]?.phone_number || leadPassenger?.phone_number || '',
      };
      return next;
    });
  };

  useEffect(() => {
    setPassengers((current) => Array.from({ length: travelers }, (_, index) => current[index] || emptyPassenger()));
    setRequirements((current) => Array.from({ length: travelers }, (_, index) => current[index] || emptyRequirements()));
    setSavedTravelerIds((current) => Array.from({ length: travelers }, (_, index) => current[index] || ''));
    setActiveTravelerIndex((current) => Math.min(current, travelers - 1));
    setSelectedSeatIds({});
    setSelectedBagQuantities({});
  }, [travelers]);

  useEffect(() => {
    if (sessionStatus === 'authenticated') {
      const controller = new AbortController();
      fetch('/api/account/travelers', { cache: 'no-store', signal: controller.signal })
        .then((response) => (response.ok ? response.json() : null))
        .then((data: { travelers?: SavedTravelerRecord[] } | null) => {
          if (data?.travelers) setSavedTravelers(data.travelers);
        })
        .catch(() => {});
      return () => controller.abort();
    }

    if (sessionStatus === 'unauthenticated') {
      setSavedTravelers(readDeviceTravelers());
      // Passport details are sensitive; guests opt in before saving to this device.
      setSaveTravelerDetails(false);
    }
  }, [sessionStatus]);

  useEffect(() => {
    if (sessionStatus === "loading") return;

    const url = new URL(window.location.href);
    if (url.searchParams.get("resumeBooking") !== "1") return;
    if (sessionStatus !== "authenticated") return;

    let intent: PendingBookingIntent | null = null;
    try {
      const raw = sessionStorage.getItem(PENDING_BOOKING_KEY);
      if (raw) intent = JSON.parse(raw) as PendingBookingIntent;
      sessionStorage.removeItem(PENDING_BOOKING_KEY);
    } catch {
      intent = null;
    }

    url.searchParams.delete("resumeBooking");
    window.history.replaceState({}, "", `${url.pathname}${url.search}`);

    if (!intent?.flight) return;

    setSelectedFlight(intent.flight);
    setAvailableFlights([intent.flight]);
    setDate(intent.date || "");
    setTravelers(intent.travelers || 1);
    setOriginQuery(intent.originLabel || "");
    setSelectedOrigin(intent.originLabel || "");
    setSelectedCountry(intent.destinationLabel || "");
    setQuery(intent.destinationLabel || "");
    setFlightSearchMeta({
      provider: "duffel",
      liveMode: true,
      originCode: intent.originCode,
      destinationCode: intent.destinationCode,
    });
    setShowResults(true);
    setShowCheckout(false);
    setShowPassengerForm(true);
  }, [sessionStatus]);

  useEffect(() => {
    if (!pendingBookingGate || sessionStatus === "loading") return;

    setPendingBookingGate(false);
    if (sessionStatus === "authenticated") {
      setShowCheckout(false);
      setShowPassengerForm(true);
      return;
    }

    redirectToSignInForBooking();
  }, [pendingBookingGate, redirectToSignInForBooking, sessionStatus]);

  useEffect(() => {
    if (!showPassengerForm) shouldPrefillTraveler.current = true;
    else setBookingError('');
  }, [showPassengerForm]);

  useEffect(() => {
    if (!showPassengerForm || !shouldPrefillTraveler.current || savedTravelers.length === 0) return;

    shouldPrefillTraveler.current = false;
    const preferred = savedTravelers.find((traveler) => traveler.isDefault) || savedTravelers[0];
    applySavedTraveler(preferred, 0);
  }, [applySavedTraveler, savedTravelers, showPassengerForm]);

  const persistTravelerDetails = useCallback(async () => {
    if (!saveTravelerDetails) return;

    const leadPassenger = passengers[0];
    const leadRequirements = requirements[0];
    if (!leadPassenger || !leadRequirements) return;

    const input = fromPassenger(leadPassenger, leadRequirements);
    if (!input.givenName || !input.familyName || !input.email || !input.phone) return;

    setTravelerSaveNotice('Saving traveler details…');

    try {
      if (sessionStatus === 'authenticated') {
        const existingId = savedTravelerIds[0] || '';
        const existing = savedTravelers.find((traveler) => traveler.id === existingId && traveler.source === 'account');
        const response = await fetch(
          existing ? `/api/account/travelers/${existing.id}` : '/api/account/travelers',
          {
            method: existing ? 'PUT' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...input,
              label: existing?.label || (passengers.length > 1 ? 'Traveler 1' : ''),
              isDefault: existing?.isDefault || savedTravelers.length === 0,
            }),
          },
        );
        const result = await response.json() as { traveler?: SavedTravelerRecord; error?: string };

        if (!response.ok || !result.traveler) {
          setTravelerSaveNotice(result.error || 'Could not save these details.');
          return;
        }

        const saved = result.traveler;
        setSavedTravelers((current) => {
          const next = current
            .filter((traveler) => traveler.id !== saved.id)
            .map((traveler) => (saved.isDefault ? { ...traveler, isDefault: false } : traveler));
          return [...next, saved].sort((left, right) => Number(right.isDefault) - Number(left.isDefault));
        });
        setSavedTravelerIds((current) => {
          const next = [...current];
          next[0] = saved.id;
          return next;
        });
        setTravelerSaveNotice('Traveler 1 saved for future bookings.');
        return;
      }

      const deviceId = savedTravelerIds[0] || '';
      const { travelers: nextTravelers } = upsertDeviceTraveler(
        input,
        deviceId.startsWith('device-') ? deviceId : undefined,
      );
      setSavedTravelers(nextTravelers);
      setTravelerSaveNotice('Traveler 1 saved on this device.');
    } catch {
      setTravelerSaveNotice('Could not save these details.');
    }
  }, [passengers, requirements, saveTravelerDetails, savedTravelerIds, savedTravelers, sessionStatus]);

  const selectedSeatEntries = ancillaryPassengers.flatMap((ancillary) => {
    const seat = ancillary.seats.find((option) => option.id === selectedSeatIds[ancillary.index]);
    return seat ? [{ passengerIndex: ancillary.index, seat }] : [];
  });
  const selectedBagEntries = bagOptions
    .map((bag) => ({ ...bag, quantity: selectedBagQuantities[bag.id] || 0 }))
    .filter((bag) => bag.quantity > 0);
  const ancillaryTotal = selectedSeatEntries.reduce((sum, entry) => sum + entry.seat.amount, 0)
    + selectedBagEntries.reduce((sum, bag) => sum + bag.amount * bag.quantity, 0);
  const orderTotal = (selectedFlight?.price || 0) + ancillaryTotal;
  const orderCurrency = selectedFlight?.currency || 'USD';
  const passengerValidationResults = useMemo(
    () => passengers.map((passenger, index) => validateSavedTraveler(fromPassenger(
      passenger,
      requirements[index] || emptyRequirements(),
      { label: '', isDefault: index === 0 && savedTravelers.length === 0 },
    ))),
    [passengers, requirements, savedTravelers.length],
  );
  const passengerDetailsReady = passengerValidationResults.every((result) => result.ok);
  const paymentNotice = selectedPaymentMethod === 'applepay'
    ? 'Apple Pay appears on Stripe Checkout when your Apple device, browser, and Wallet card are eligible.'
    : selectedPaymentMethod === 'stripe'
      ? 'Stripe Checkout opens on a secure hosted page. Apple Pay may appear on compatible Apple devices.'
      : selectedPaymentMethod === 'paypal'
        ? 'PayPal opens its sandbox approval page.'
        : 'This method creates the airline order in Duffel test mode; no card is charged.';

  useEffect(() => {
    if (!showCheckout || !selectedFlight) return;

    const controller = new AbortController();
    setAncillaryStatus('loading');
    setAncillaryMessage('');
    setAncillaryPassengers([]);
    setBagOptions([]);
    setSelectedSeatIds({});
    setSelectedBagQuantities({});

    fetch(cacheBust('/api/duffel/ancillaries'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify({
        offerId: selectedFlight.id,
        passengers: requirements.map((requirement) => ({
          seatPreference: requirement.seatPreference,
          baggagePreference: requirement.baggagePreference,
        })),
      }),
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json() as {
          passengers?: PassengerAncillaries[];
          bags?: BagAncillary[];
          recommendedBagIds?: string[];
          message?: string;
          error?: string;
        };

        if (!response.ok) throw new Error(data.error || 'Seats and bags could not be loaded.');

        setAncillaryPassengers(data.passengers || []);
        setBagOptions(data.bags || []);
        setSelectedSeatIds(Object.fromEntries(
          (data.passengers || [])
            .filter((passenger) => passenger.recommendedSeatId)
            .map((passenger) => [passenger.index, passenger.recommendedSeatId as string]),
        ));
        setSelectedBagQuantities(Object.fromEntries(
          (data.recommendedBagIds || []).map((bagId) => [bagId, 1]),
        ));
        setAncillaryMessage(data.message || '');
        setAncillaryStatus('ready');
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setAncillaryStatus('error');
        setAncillaryMessage('Seats and bags could not be loaded. You can continue without them.');
      });

    return () => controller.abort();
  }, [requirements, selectedFlight, showCheckout, travelers]);

  const buildBookingDraft = useCallback((paymentProvider: string) => {
    if (!selectedFlight) return null;

    const countryValue = selectedCountry.trim() || selectedDestinationAirport?.country?.trim() || "";
    const destinationCountry = COUNTRY_OPTIONS.find(
      (country) => country.code === countryValue.toUpperCase(),
    )?.name || countryValue || undefined;
    const services = [
      ...selectedSeatEntries.map((entry) => ({ id: entry.seat.id, quantity: 1 })),
      ...selectedBagEntries.map((bag) => ({ id: bag.id, quantity: bag.quantity })),
    ];
    const total = Math.round((
      selectedFlight.price
      + selectedSeatEntries.reduce((sum, entry) => sum + entry.seat.amount, 0)
      + selectedBagEntries.reduce((sum, bag) => sum + bag.amount * bag.quantity, 0)
    ) * 100) / 100;

    return {
      offerId: selectedFlight.id,
      flight: {
        ...selectedFlight,
        destinationCountry,
      },
      departureDate: date,
      passengers: passengers.map((traveler, index) => ({
        ...traveler,
        identity_document: buildIdentityDocument(requirements[index] || emptyRequirements()) || undefined,
      })),
      requirements: requirements[0] || emptyRequirements(),
      billingAddress,
      services,
      ancillarySnapshot: {
        seats: selectedSeatEntries.map((entry) => ({
          passengerIndex: entry.passengerIndex,
          designator: entry.seat.designator,
          position: entry.seat.position,
          amount: entry.seat.amount,
          currency: entry.seat.currency,
        })),
        bags: selectedBagEntries.map((bag) => ({
          id: bag.id,
          name: bag.name,
          amount: bag.amount,
          currency: bag.currency,
          quantity: bag.quantity,
        })),
      },
      amount: total,
      currency: selectedFlight.currency || 'USD',
      paymentProvider,
    };
  }, [
    billingAddress,
    date,
    passengers,
    requirements,
    selectedBagEntries,
    selectedCountry,
    selectedDestinationAirport,
    selectedSeatEntries,
    selectedFlight,
  ]);

  const startPayPalCheckout = useCallback(async () => {
    if (!selectedFlight) return;
    setPaypalError('');
    setCheckoutError('');
    setPaypalLoading(true);

    try {
      const draft = buildBookingDraft('paypal');
      if (!draft) return;

      sessionStorage.setItem('aerodrift-booking', JSON.stringify(draft));
      const response = await fetch(cacheBust('/api/paypal/create-order'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({
          amount: draft.amount,
          currency: draft.currency,
          description: `${selectedFlight.airline} - ${selectedFlight.route}`,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not start PayPal checkout.');
      window.location.assign(result.approvalUrl);
    } catch (error) {
      setPaypalError(error instanceof Error ? error.message : 'Could not start PayPal checkout.');
      setPaypalLoading(false);
    }
  }, [buildBookingDraft, selectedFlight]);

  const startStripeCheckout = useCallback(async () => {
    if (!selectedFlight) return;

    setCheckoutError('');
    setStripeLoading(true);

    try {
      const draft = buildBookingDraft('stripe');
      if (!draft) return;

      const response = await fetch(cacheBust('/api/stripe/create-session'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ draft }),
      });
      const result = await response.json() as {
        url?: string;
        error?: string;
        identityVerificationRequired?: boolean;
      };

      if (response.status === 428 && result.identityVerificationRequired) {
        const verificationResponse = await fetch('/api/stripe/identity/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          cache: 'no-store',
          body: JSON.stringify({ draft }),
        });
        const verification = await verificationResponse.json() as { verificationUrl?: string; error?: string };
        if (!verificationResponse.ok || !verification.verificationUrl) {
          throw new Error(verification.error || 'Could not start passport verification.');
        }
        window.location.assign(verification.verificationUrl);
        return;
      }

      if (!response.ok || !result.url) {
        throw new Error(result.error || 'Could not start Stripe Checkout.');
      }

      window.location.assign(result.url);
    } catch (error) {
      setCheckoutError(error instanceof Error ? error.message : 'Could not start Stripe Checkout.');
      setStripeLoading(false);
    }
  }, [buildBookingDraft, selectedFlight]);

  const completeSandboxOrder = async () => {
    if (!selectedFlight || !selectedPaymentMethod) return;

    setCheckoutError('');
    setIsCompletingOrder(true);

    try {
      const draft = buildBookingDraft(selectedPaymentMethod);
      if (!draft) return;

      const response = await fetch(cacheBust('/api/duffel/order'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify(draft),
      });
      const order = await response.json() as OrderResponse;

      if (!response.ok) throw new Error(order.error || 'Booking could not be completed.');

      setBookingConfirmation(buildBookingConfirmation(order, draft));
      sessionStorage.removeItem('aerodrift-booking');
      setShowCheckout(false);
      redirectToBookingMessage({
        status: "success",
        title: "Flight booking confirmed",
        body: "Your flight booking was successful. View Bookings for your ticket.",
        route: draft.flight?.route,
        reference: order.bookingReference || order.orderId,
        scope: session?.user?.email || "anonymous",
      });
    } catch (error) {
      redirectToBookingMessage({
        status: "failed",
        title: "Flight booking was not completed",
        body: error instanceof Error ? error.message : "Booking could not be completed.",
        route: selectedFlight.route,
        scope: session?.user?.email || "anonymous",
      });
    } finally {
      setIsCompletingOrder(false);
    }
  };

  const submitBookingDetails = () => {
    if (!selectedFlight) return;
    setBookingError('');

    for (let index = 0; index < passengers.length; index += 1) {
      const input = fromPassenger(passengers[index], requirements[index] || emptyRequirements(), {
        label: '',
        isDefault: index === 0 && savedTravelers.length === 0,
      });
      const validated = validateSavedTraveler(input);

      if (!validated.ok) {
        setActiveTravelerIndex(index);
        const firstError = Object.values(validated.fieldErrors)[0];
        setBookingError(firstError || `Please complete traveler ${index + 1} details.`);
        return;
      }
    }

    void persistTravelerDetails();
    setBookingDetailsComplete(true);
    setShowPassengerForm(false);
    setShowCheckout(true);
  };

  const handleCheckoutContinue = () => {
    if (!selectedPaymentMethod || !paymentMethods.some((method) => method.id === selectedPaymentMethod)) return;

    const invalidPassengerIndex = passengerValidationResults.findIndex((result) => !result.ok);
    if (invalidPassengerIndex !== -1) {
      const invalidPassenger = passengerValidationResults[invalidPassengerIndex];
      const firstError = invalidPassenger && !invalidPassenger.ok
        ? Object.values(invalidPassenger.fieldErrors)[0]
        : "";
      setShowCheckout(false);
      setBookingDetailsComplete(false);
      setActiveTravelerIndex(invalidPassengerIndex);
      setBookingError(firstError
        ? `Traveler ${invalidPassengerIndex + 1}: ${firstError}`
        : `Review traveler ${invalidPassengerIndex + 1} details before payment.`);
      setShowPassengerForm(true);
      return;
    }

    const missing = [billingAddress.line1, billingAddress.city, billingAddress.postalCode, billingAddress.country]
      .some((value) => !value.trim());

    if (missing) {
      setBillingError('Enter the billing address before continuing.');
      return;
    }

    setBillingError('');
    setCheckoutError('');

    if (selectedPaymentMethod === 'paypal') {
      void startPayPalCheckout();
      return;
    }

    if (selectedPaymentMethod === 'stripe' || selectedPaymentMethod === 'applepay') {
      void startStripeCheckout();
      return;
    }

    void completeSandboxOrder();
  };

  useEffect(() => {
    if (showCheckout && !bookingDetailsComplete && !showPassengerForm) setShowPassengerForm(true);
  }, [bookingDetailsComplete, showCheckout, showPassengerForm]);

  useEffect(() => {
    if (!showCheckout || showPassengerForm) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setShowCheckout(false);
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showCheckout, showPassengerForm]);

  const downloadTicket = async () => {
    if (!bookingConfirmation || isDownloadingTicket) return;
    setTicketDownloadError("");
    setIsDownloadingTicket(true);

    try {
      await downloadTicketPdf({
        bookingReference: bookingConfirmation.bookingReference,
        orderId: bookingConfirmation.orderId,
        airline: bookingConfirmation.airline,
        route: bookingConfirmation.route,
        departureDate: bookingConfirmation.departureDate,
        departureAt: bookingConfirmation.departureAt,
        arrivalAt: bookingConfirmation.arrivalAt,
        departureTime: bookingConfirmation.departure,
        arrivalTime: bookingConfirmation.arrival,
        passengers: bookingConfirmation.passengers?.length
          ? bookingConfirmation.passengers.map((passenger) => ({
              name: `${passenger.title === "ms" ? "Ms" : "Mr"} ${passenger.given_name} ${passenger.family_name}`.trim(),
              email: passenger.email,
            }))
          : [{ name: bookingConfirmation.passengerName, email: bookingConfirmation.email }],
        seats: bookingConfirmation.ancillarySnapshot?.seats,
        bags: bookingConfirmation.ancillarySnapshot?.bags,
        amount: bookingConfirmation.amount,
        currency: bookingConfirmation.currency || "USD",
        paymentProvider: bookingConfirmation.paymentProvider,
        issuedAt: new Date().toISOString().slice(0, 10),
        expiresAt: getTicketExpiryDate(bookingConfirmation.departureDate),
      });
    } catch (error) {
      setTicketDownloadError(error instanceof Error ? error.message : "The ticket PDF could not be downloaded.");
    } finally {
      setIsDownloadingTicket(false);
    }
  };

  const confirmationDialog = (
    <BookingConfirmationDialog
      open={Boolean(bookingConfirmation)}
      confirmation={bookingConfirmation}
      onClose={() => {
        setBookingConfirmation(null);
        setTicketDownloadError("");
      }}
      onDownload={() => { void downloadTicket(); }}
      isDownloading={isDownloadingTicket}
      downloadError={ticketDownloadError}
    />
  );

    return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <SiteHeader active={showResults ? "results" : "search"} />

      <BookingRequirementsDialog
        open={showPassengerForm && Boolean(selectedFlight)}
        onClose={() => {
          setShowPassengerForm(false);
          setShowCheckout(false);
        }}
        onSubmit={submitBookingDetails}
        passengers={passengers}
        requirements={requirements}
        activeIndex={activeTravelerIndex}
        onActiveIndexChange={setActiveTravelerIndex}
        onPassengerChange={(patch) => updatePassenger(activeTravelerIndex, patch)}
        onRequirementsChange={(patch) => updateRequirements(activeTravelerIndex, patch)}
        onCopyFromFirst={() => copySharedDetails(activeTravelerIndex)}
        savedTravelers={savedTravelers}
        selectedTravelerId={savedTravelerIds[activeTravelerIndex] || ""}
        onSelectTraveler={handleSavedTravelerSelect}
        authenticated={sessionStatus === "authenticated"}
        saveDetails={saveTravelerDetails}
        onSaveDetailsChange={setSaveTravelerDetails}
        notice={travelerSaveNotice}
        error={bookingError}
        isSubmitting={false}
        suggestedAreaCode={suggestedAreaCode}
      />

      {showResults ? (
        <FlightResultsView
          flights={availableFlights}
          meta={flightSearchMeta}
          isSearching={isSearching}
          error={flightError}
          dateSuggestions={dateSuggestions}
          suggestionWarning={suggestionWarning}
          originCode={flightSearchMeta?.originCode || selectedOriginAirport?.iataCode}
          destinationCode={flightSearchMeta?.destinationCode || selectedDestinationAirport?.iataCode}
          originLabel={
            selectedOriginAirport?.label ||
            selectedOrigin ||
            originQuery ||
            travelerLocation.countryName ||
            travelerLocation.country ||
            "Departure"
          }
          destinationLabel={selectedDestinationAirport?.label || selectedCountry || query || "Destination"}
          dateLabel={date ? formatDate(date) : "Selected date"}
          departureWindow={departureWindow}
          travelers={travelers}
          selectedFlight={selectedFlight}
          onSelect={(flight) => {
            setSelectedFlight(flight);
            setShowCheckout(false);
          }}
          onContinue={() => {
            beginBooking();
          }}
          onEditSearch={() => {
            setShowResults(false);
            setSelectedFlight(null);
            setShowCheckout(false);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onRetry={() => {
            void searchTrips();
          }}
          onSearchSuggestedDate={(suggestedDate) => {
            void searchTrips(suggestedDate, 'any');
          }}
        />
      ) : (
        <main className="flex-1">
          <TravelHeroSlideshow onSearchFlights={focusOrigin} />
          <ItineraryFeatureCard />
          {flightSearchContainer && createPortal(
            <section aria-labelledby="flight-search-title" className="animate-fade mx-auto w-full max-w-[1240px] px-5 pb-10 pt-12 sm:px-8 sm:pt-16">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="eyebrow">Flights</p>
                <h1 id="flight-search-title" className="mt-2 font-display text-[40px] font-bold leading-none tracking-[-0.06em] text-ink sm:text-[48px]">
                  Search flights
                </h1>
                <p className="mt-3 max-w-xl text-sm leading-6 text-muted">
                  Compare fares and book seats in one place. Search a route, choose a fare, then add seats and bags.
                </p>
              </div>
              <span className="tag">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-success" />
                Duffel fares
              </span>
            </div>

            {searchError && (
              <p role="alert" className="mt-5 rounded-xl border border-danger/25 bg-[#fbeeea] px-4 py-3 text-sm font-medium text-danger">
                {searchError}
              </p>
            )}

            <div className="relative mt-7 rounded-2xl border border-line bg-paper p-4 shadow-[0_12px_35px_rgba(23,55,44,0.05)] sm:p-5">
              <div className="grid gap-3 lg:grid-cols-[1.15fr_1.15fr_0.85fr_0.8fr_0.9fr_auto] lg:items-end">
                <div className="min-w-0">
                  <DepartureAirportField
                    value={originQuery}
                    resolution={departureResolution}
                    airports={departureAirports}
                    isLookingUp={isAirportLookup}
                    lookupError={airportLookupError}
                    airportSelectorOpen={airportSelectorOpen}
                    onAirportSelectorOpenChange={setAirportSelectorOpen}
                    onChange={handleOriginChange}
                    onSelect={selectDepartureAirport}
                    onManualSelect={selectDepartureAirport}
                    onChangeAirport={changeDepartureAirport}
                  />
                </div>

                <div className="relative min-w-0">
                  <label htmlFor="destination" className="mb-2 block text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
                    To
                  </label>
                  <div className="relative">
                    <Search aria-hidden="true" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                    <input
                      id="destination"
                      role="combobox"
                      aria-autocomplete="list"
                      aria-expanded={Boolean(query.trim() && !selectedCountry)}
                      aria-controls={query.trim() && !selectedCountry ? 'destination-listbox' : undefined}
                      aria-activedescendant={query.trim() && !selectedCountry && destinationSuggestionCount > 0 ? `destination-option-${Math.min(activeDestinationIndex, destinationSuggestionCount - 1)}` : undefined}
                      value={query}
                      onChange={(event) => {
                        setQuery(event.target.value);
                        setSelectedCountry("");
                        setSelectedDestinationAirport(null);
                        setDestinationAirports([]);
                        setIsDestinationAirportLookup(false);
                        setDestinationLookupError('');
                        setActiveDestinationIndex(0);
                      }}
                      onKeyDown={(event) => {
                        if (!query.trim() || selectedCountry || destinationSuggestionCount === 0) return;
                        const activeIndex = Math.min(activeDestinationIndex, destinationSuggestionCount - 1);
                        if (event.key === 'ArrowDown') {
                          event.preventDefault();
                          const nextIndex = (activeIndex + 1) % destinationSuggestionCount;
                          setActiveDestinationIndex(nextIndex);
                          window.requestAnimationFrame(() => document.getElementById(`destination-option-${nextIndex}`)?.scrollIntoView({ block: 'nearest' }));
                        } else if (event.key === 'ArrowUp') {
                          event.preventDefault();
                          const nextIndex = (activeIndex - 1 + destinationSuggestionCount) % destinationSuggestionCount;
                          setActiveDestinationIndex(nextIndex);
                          window.requestAnimationFrame(() => document.getElementById(`destination-option-${nextIndex}`)?.scrollIntoView({ block: 'nearest' }));
                        } else if (event.key === 'Enter') {
                          event.preventDefault();
                          const normalizedQuery = normalizeCountrySearch(query);
                          const exactMatch = filteredCountries.find((country) => normalizeCountrySearch(country) === normalizedQuery);
                          const selectedIndex = activeIndex === 0 && exactMatch
                            ? filteredCountries.indexOf(exactMatch)
                            : activeIndex;
                          if (selectedIndex < filteredCountries.length) {
                            selectDestinationCountry(filteredCountries[selectedIndex]);
                          } else {
                            const airport = destinationAirports[selectedIndex - filteredCountries.length];
                            if (airport) selectDestinationAirport(airport);
                          }
                        }
                      }}
                      placeholder="City, airport, or country"
                      className="field-control pl-9"
                      autoComplete="off"
                    />
                  </div>
                  {query.trim() && !selectedCountry && (
                    <div id="destination-listbox" role="listbox" aria-label="Destination suggestions" className="absolute left-0 right-0 top-[68px] z-40 max-h-56 overflow-y-auto rounded-xl border border-line bg-surface p-1.5 shadow-xl">
                      {filteredCountries.map((country, index) => (
                        <button
                          key={country}
                          id={`destination-option-${index}`}
                          type="button"
                          role="option"
                          aria-selected={index === activeDestinationIndex}
                          onMouseEnter={() => setActiveDestinationIndex(index)}
                          onClick={() => selectDestinationCountry(country)}
                          className={`block w-full rounded-lg px-3 py-2 text-left text-sm text-ink transition ${index === activeDestinationIndex ? 'bg-surface-muted' : 'hover:bg-surface-muted'}`}
                        >
                          {country}
                        </button>
                      ))}
                      {destinationAirports.map((airport, index) => {
                        const optionIndex = filteredCountries.length + index;
                        return (
                          <button
                            key={airport.iataCode}
                            id={`destination-option-${optionIndex}`}
                            type="button"
                            role="option"
                            aria-selected={optionIndex === activeDestinationIndex}
                            onMouseEnter={() => setActiveDestinationIndex(optionIndex)}
                            onClick={() => selectDestinationAirport(airport)}
                            className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm text-ink transition ${optionIndex === activeDestinationIndex ? 'bg-surface-muted' : 'hover:bg-surface-muted'}`}
                          >
                            <span className="min-w-0 truncate">{airport.label}</span>
                            <span className="shrink-0 font-mono text-[11px] text-forest">{airport.iataCode}</span>
                          </button>
                        );
                      })}
                      {isDestinationAirportLookup && (
                        <p aria-live="polite" className="px-3 py-2 text-sm text-muted">Searching airports…</p>
                      )}
                      {destinationLookupError && (
                        <p role="alert" className="px-3 py-2 text-sm text-danger">Airport suggestions unavailable: {destinationLookupError}</p>
                      )}
                      {filteredCountries.length === 0 && destinationAirports.length === 0 && !isDestinationAirportLookup && !destinationLookupError && (
                        <p className="px-3 py-2 text-sm text-muted">No destinations found</p>
                      )}
                    </div>
                  )}
                </div>

                <div className="relative min-w-0">
                  <label className="mb-2 block text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
                    Departure
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDate(!showDate);
                      if (!showDate) setDateInput(date ? formatDateForInput(date) : "");
                      setDateError("");
                    }}
                    className="field-control flex items-center gap-2 text-left"
                  >
                    <CalendarDays aria-hidden="true" size={15} className="shrink-0 text-muted" />
                    <span className="truncate">{date ? formatDate(date) : "Choose a date"}</span>
                    <ChevronDown aria-hidden="true" size={14} className="ml-auto shrink-0 text-muted" />
                  </button>
                  {showDate && (
                    <div className="absolute left-0 z-40 mt-2 w-56 rounded-xl border border-line bg-surface p-3 shadow-xl">
                      <label htmlFor="departure-date" className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                        Date
                      </label>
                      <input
                        id="departure-date"
                        type="text"
                        inputMode="numeric"
                        placeholder="DD/MM/YYYY"
                        value={dateInput}
                        onChange={(event) => handleDateInput(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            commitDateInput();
                          }
                        }}
                        className="field-control"
                      />
                      <p className="mt-1 text-[10px] leading-4 text-muted">Choose today or any future date.</p>
                      {dateError && <p className="mt-2 text-xs font-medium text-danger">Incorrect date</p>}
                      <button
                        type="button"
                        onClick={commitDateInput}
                        className="btn-primary mt-3 w-full justify-center"
                      >
                        Use date
                      </button>
                    </div>
                  )}
                </div>

                <div className="relative min-w-0">
                  <label className="mb-2 block text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
                    Travelers
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPeople(!showPeople)}
                    className="field-control flex items-center gap-2 text-left"
                  >
                    <Users aria-hidden="true" size={15} className="shrink-0 text-muted" />
                    <span className="truncate">{travelers} {travelers === 1 ? "traveler" : "travelers"}</span>
                    <ChevronDown aria-hidden="true" size={14} className="ml-auto shrink-0 text-muted" />
                  </button>
                  {showPeople && (
                    <div className="absolute right-0 z-40 mt-2 flex w-48 items-center justify-between rounded-xl border border-line bg-surface p-3 shadow-xl">
                      <span className="text-xs font-semibold text-ink">Travelers</span>
                      <span className="flex items-center gap-2">
                        <button
                          type="button"
                          aria-label="Remove traveler"
                          onClick={() => setTravelers(Math.max(1, travelers - 1))}
                          className="flex h-7 w-7 items-center justify-center rounded-md border border-line-strong text-ink transition hover:bg-surface-muted"
                        >
                          <Minus aria-hidden="true" size={13} />
                        </button>
                        <span className="w-5 text-center text-sm tabular-nums">{travelers}</span>
                        <button
                          type="button"
                          aria-label="Add traveler"
                          onClick={() => setTravelers(Math.min(12, travelers + 1))}
                          className="flex h-7 w-7 items-center justify-center rounded-md border border-line-strong text-ink transition hover:bg-surface-muted"
                        >
                          <Plus aria-hidden="true" size={13} />
                        </button>
                      </span>
                    </div>
                  )}
                </div>

                <div className="min-w-0">
                  <label htmlFor="departure-window" className="mb-2 block text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
                    Preferred time
                  </label>
                  <select
                    id="departure-window"
                    className="field-control"
                    value={departureWindow}
                    onChange={(event) => {
                      const value = event.target.value;
                      if (value === 'any' || value === 'early' || value === 'morning' || value === 'afternoon' || value === 'evening') {
                        setDepartureWindow(value);
                      }
                    }}
                  >
                    <option value="any">Any time</option>
                    <option value="early">Early · 00:00–06:00</option>
                    <option value="morning">Morning · 06:00–12:00</option>
                    <option value="afternoon">Afternoon · 12:00–18:00</option>
                    <option value="evening">Evening · 18:00–24:00</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => { void searchTrips(); }}
                  disabled={isSearching}
                  className="btn-primary h-11 w-full lg:w-auto"
                >
                  {isSearching ? "Searching…" : "Search trips"}
                  {!isSearching && <ArrowRight aria-hidden="true" size={15} />}
                </button>
              </div>

              {locationConsent === "unknown" && departureResolution.state !== "locating" && (
                <LocationConsentNotice
                  onUseLocation={handleUseLocation}
                  onChooseManually={handleChooseManually}
                  disabled={isLocating}
                />
              )}
            </div>
            </section>,
            flightSearchContainer,
          )}

          <section aria-labelledby="travel-stories-title" className="animate-rise mx-auto w-full max-w-[1240px] px-5 pb-14 sm:px-8">
            <div className="flex flex-wrap items-end justify-between gap-5 border-t border-line pt-10">
              <div className="max-w-2xl">
                <p className="eyebrow">Go make the memories</p>
                <h2 id="travel-stories-title" className="mt-2 font-display text-[32px] font-bold leading-tight tracking-[-0.05em] text-ink sm:text-[36px]">
                  The best trips bring us closer.
                </h2>
                <p className="mt-3 text-sm leading-6 text-muted">
                  A reunion by the sea, a walk along a new coast, a quiet afternoon by the lake—choose a place and make the journey part of the story.
                </p>
              </div>
              <button type="button" onClick={focusOrigin} className="btn-secondary">
                Find your flight
                <ArrowRight aria-hidden="true" size={14} />
              </button>
            </div>

            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {travelStories.map((story) => (
                <article key={story.title} className="panel-white group overflow-hidden transition duration-300 hover:-translate-y-1 hover:shadow-[0_16px_38px_rgba(23,55,44,0.1)]">
                  <div className="relative aspect-[4/3] overflow-hidden bg-surface-muted">
                    <Image
                      src={story.image}
                      alt={story.alt}
                      fill
                      sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 33vw"
                      className="object-cover transition duration-500 group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="p-5">
                    <h3 className="font-display text-xl font-bold tracking-[-0.035em] text-ink">{story.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-muted">{story.description}</p>
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section id="destinations" className="animate-rise mx-auto w-full max-w-[1240px] scroll-mt-16 px-5 pb-16 sm:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4 border-t border-line pt-10">
              <div>
                <p className="eyebrow">Destinations · New inspiration every hour</p>
                <h2 className="mt-2 font-display text-[32px] font-bold leading-none tracking-[-0.05em] text-ink sm:text-[36px]">
                  Where to next
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowAllDestinations((current) => !current)}
                className="btn-quiet text-xs"
              >
                {showAllDestinations ? "Show fewer" : "View all"}
                <ArrowRight aria-hidden="true" size={14} />
              </button>
            </div>

            <div
              key={showAllDestinations ? 'all-destinations' : `featured-${featuredDestinationCycle}`}
              aria-live="polite"
              className="animate-fade mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4"
            >
              {visibleDestinations.map((destination) => (
                <DestinationCard
                  key={`${destination.country}-${destination.region}`}
                  destination={destination}
                  isFavorite={favorites.includes(destination.country)}
                  onToggleFavorite={() => toggleFavorite(destination.country)}
                  onPlan={() => { void planCuratedTrip(destination); }}
                />
              ))}
            </div>
          </section>
          <div id="flight-search" ref={setFlightSearchContainer} className="scroll-mt-16" />
        </main>
      )}

      <SiteFooter savedCount={favorites.length} />

      {paypalError && (
        <div
          role="alert"
          className="fixed bottom-5 right-5 z-[90] w-[calc(100%-2.5rem)] max-w-sm animate-toast rounded-xl border border-line bg-paper p-4 shadow-[0_18px_50px_rgba(23,55,44,0.16)]"
        >
          <p className="text-xs font-bold text-danger">Payment update</p>
          <p className="mt-1 text-xs leading-5 text-muted">{paypalError}</p>
        </div>
      )}

      {selectedFlight && (
        <CheckoutDialog
          open={showCheckout && !showPassengerForm}
          flight={selectedFlight}
          dateLabel={date ? formatDate(date) : "Selected date"}
          passengers={passengers}
          documentReady={passengerDetailsReady}
          passengerLabels={passengers.map((traveler, index) =>
            `${traveler.given_name || "Traveler"} ${traveler.family_name || index + 1}`.trim(),
          )}
          ancillaryStatus={ancillaryStatus}
          ancillaryPassengers={ancillaryPassengers}
          bagOptions={bagOptions}
          selectedSeatIds={selectedSeatIds}
          selectedBagQuantities={selectedBagQuantities}
          ancillaryMessage={ancillaryMessage}
          onSeatChange={(index, id) => setSelectedSeatIds((current) => ({ ...current, [index]: id }))}
          onBagQuantityChange={(id, quantity) =>
            setSelectedBagQuantities((current) => ({ ...current, [id]: quantity }))
          }
          baseFare={selectedFlight.price}
          ancillaryTotal={ancillaryTotal}
          orderTotal={orderTotal}
          currency={orderCurrency}
          selectedSeatDesignators={selectedSeatEntries.map((entry) => entry.seat.designator)}
          selectedBagCount={selectedBagEntries.reduce((sum, bag) => sum + bag.quantity, 0)}
          billing={billingAddress}
          onBillingChange={setBillingAddress}
          billingError={billingError}
          paymentMethods={paymentMethods}
          selectedPaymentMethod={selectedPaymentMethod}
          onSelectPaymentMethod={setSelectedPaymentMethod}
          locationStatus={locationStatus}
          paymentRegion={paymentRegion}
          paymentNotice={paymentNotice}
          checkoutError={checkoutError}
          isPaying={paypalLoading || isCompletingOrder || stripeLoading}
          actionLabel={
            paypalLoading
              ? "Connecting to PayPal…"
              : stripeLoading
                ? "Opening Stripe Checkout…"
                : isCompletingOrder
                  ? "Creating booking…"
                  : `Continue with ${
                      selectedPaymentMethod
                        ? paymentMethods.find((method) => method.id === selectedPaymentMethod)?.provider || "payment"
                        : "payment"
                    }`
          }
          onClose={() => setShowCheckout(false)}
          onContinue={handleCheckoutContinue}
          onEditPassengers={() => {
            setShowCheckout(false);
            setBookingDetailsComplete(false);
            setActiveTravelerIndex(0);
            setShowPassengerForm(true);
          }}
        />
      )}

      {confirmationDialog}
    </div>
  );
}
