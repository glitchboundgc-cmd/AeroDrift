"use client";

import type { BagAncillary, PassengerAncillaries } from "../../lib/duffel-ancillaries";
import { PlaneLoader } from "../ui/plane-loader";

type SeatAndBagSelectorProps = {
  passengerLabels: string[];
  status: "idle" | "loading" | "ready" | "error";
  passengers: PassengerAncillaries[];
  bags: BagAncillary[];
  selectedSeatIds: Record<number, string>;
  selectedBagQuantities: Record<string, number>;
  message: string;
  onSeatChange: (index: number, id: string) => void;
  onBagQuantityChange: (id: string, quantity: number) => void;
};

const positionLabel = (position: "window" | "aisle" | "middle") => {
  if (position === "window") return "Window";
  if (position === "aisle") return "Aisle";
  return "Middle";
};

const formatMoney = (amount: number, currency: string) => {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: currency || "USD" }).format(amount);
  } catch {
    return `${currency || "USD"} ${amount.toFixed(2)}`;
  }
};

const selectClass =
  "min-h-10 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink outline-none transition focus:border-forest focus:ring-2 focus:ring-forest/15 disabled:opacity-60";

export function SeatAndBagSelector({
  passengerLabels,
  status,
  passengers,
  bags,
  selectedSeatIds,
  selectedBagQuantities,
  message,
  onSeatChange,
  onBagQuantityChange,
}: SeatAndBagSelectorProps) {
  const travelerCount = Math.max(1, passengerLabels.length);

  const selectedDesignatorByIndex = new Map<number, string>();
  for (const passenger of passengers) {
    const selected = passenger.seats.find((seat) => seat.id === selectedSeatIds[passenger.index]);
    if (selected) selectedDesignatorByIndex.set(passenger.index, selected.designator);
  }

  return (
    <div className="mt-3 rounded-xl border border-line bg-paper p-4">
      {status === "loading" && (
        <div className="mb-2 flex justify-end">
          <PlaneLoader size={40} decorative />
        </div>
      )}

      {status === "error" ? (
        <p className="mt-3 text-xs font-semibold text-danger">{message || "Seats and bags could not be loaded."}</p>
      ) : status === "loading" ? (
        <p className="mt-3 text-xs leading-5 text-muted">Loading seats and bags for each traveler…</p>
      ) : (
        <>
          <div className="mt-4 space-y-3">
            {passengers.map((passenger) => {
              const selectedId = selectedSeatIds[passenger.index] || "";
              const takenByOthers = new Set(
                [...selectedDesignatorByIndex.entries()]
                  .filter(([index]) => index !== passenger.index)
                  .map(([, designator]) => designator),
              );
              const availableSeats = passenger.seats.filter(
                (seat) => !takenByOthers.has(seat.designator) || seat.id === selectedId,
              );

              return (
                <div key={passenger.index} className="rounded-lg border border-line bg-surface p-3">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`checkout-seat-${passenger.index}`}
                      className="text-xs font-bold text-ink"
                    >
                      {passengerLabels[passenger.index] || `Traveler ${passenger.index + 1}`}
                    </label>
                    {availableSeats.length > 0 && (
                      <span className="text-[11px] text-muted">{availableSeats.length} paid seats</span>
                    )}
                  </div>
                  {availableSeats.length === 0 ? (
                    <p className="mt-1.5 text-xs leading-5 text-muted">
                      No paid seats are available for this traveler. The airline will assign a free seat.
                    </p>
                  ) : (
                    <select
                      id={`checkout-seat-${passenger.index}`}
                      value={selectedId}
                      onChange={(event) => onSeatChange(passenger.index, event.target.value)}
                      className={`${selectClass} mt-2`}
                    >
                      <option value="">No paid seat</option>
                      {availableSeats.map((seat) => (
                        <option key={seat.id} value={seat.id}>
                          {seat.designator} — {positionLabel(seat.position)} (+{formatMoney(seat.amount, seat.currency)})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              );
            })}
          </div>

          {bags.length > 0 && (
            <div className="mt-4 space-y-2.5">
              <p className="text-xs font-bold text-ink">Extra bags</p>
              {bags.map((bag) => {
                const maximum = Math.min(bag.maximumQuantity, travelerCount);
                const quantity = Math.min(selectedBagQuantities[bag.id] || 0, maximum);
                return (
                  <div key={bag.id} className="flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-ink">{bag.name}</p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {formatMoney(bag.amount, bag.currency)} each
                        {quantity > 0 ? ` · ${formatMoney(bag.amount * quantity, bag.currency)} total` : ""}
                      </p>
                    </div>
                    <label htmlFor={`checkout-bag-${bag.id}`} className="sr-only">
                      {bag.name} quantity
                    </label>
                    <select
                      id={`checkout-bag-${bag.id}`}
                      value={quantity}
                      onChange={(event) => onBagQuantityChange(bag.id, Number(event.target.value))}
                      className="min-h-9 w-20 rounded-lg border border-line-strong bg-surface px-2 text-sm outline-none focus:border-forest focus:ring-2 focus:ring-forest/15"
                    >
                      {Array.from({ length: maximum + 1 }, (_, index) => (
                        <option key={index} value={index}>{index}</option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          )}

          {message && <p className="mt-3 text-xs leading-5 text-muted">{message}</p>}

          <p className="mt-2 text-[10px] leading-4 text-muted">
            Free seats are assigned by the airline. A seat can only be assigned to one traveler.
          </p>
        </>
      )}
    </div>
  );
}
