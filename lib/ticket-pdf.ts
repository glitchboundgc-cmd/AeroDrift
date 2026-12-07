import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import QRCode from "qrcode";
import type { TicketPdfData } from "./ticket-types";
import { getTicketExpiryDate } from "./ticket-validity";

const PAGE_WIDTH = 842;
const PAGE_HEIGHT = 595;
const CARD_X = 32;
const CARD_Y = 32;
const CARD_WIDTH = 778;
const CARD_HEIGHT = 531;
const CARD_TOP = CARD_Y + CARD_HEIGHT;
const HEADER_HEIGHT = 88;
const HEADER_BOTTOM = CARD_TOP - HEADER_HEIGHT;
const CONTENT_X = 196;
const CONTENT_RIGHT = 790;

// AeroDrift palette from app/globals.css so printed tickets match the app.
const colors = {
  canvas: rgb(0.957, 0.945, 0.906),
  paper: rgb(0.984, 0.976, 0.949),
  ink: rgb(0.11, 0.165, 0.137),
  muted: rgb(0.435, 0.482, 0.447),
  line: rgb(0.886, 0.894, 0.855),
  forest: rgb(0.125, 0.294, 0.235),
  forestDeep: rgb(0.09, 0.216, 0.173),
  softMint: rgb(0.898, 0.937, 0.886),
  coral: rgb(0.875, 0.408, 0.294),
  coralDeep: rgb(0.773, 0.322, 0.216),
  white: rgb(1, 1, 1),
};

const clean = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const formatDate = (value?: string) => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "SEE TICKET";
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day))).toUpperCase();
};

const formatTime = (value?: string) => {
  if (!value) return "TBA";
  const time = clean(value.replace(/^Approx\.\s*/i, ""));
  return time.replace(/^~/, "") || "TBA";
};

const formatArrivalTime = (data: TicketPdfData) => {
  const time = formatTime(data.arrivalTime);
  const departureDate = data.departureAt?.slice(0, 10) || data.departureDate;
  const arrivalDate = data.arrivalAt?.slice(0, 10);
  if (!departureDate || !arrivalDate || departureDate === arrivalDate) return time;
  return `${time} (${formatDate(arrivalDate)})`;
};

const formatAmount = (amount?: number, currency = "USD") =>
  typeof amount === "number" && Number.isFinite(amount)
    ? `${currency.toUpperCase()} ${amount.toFixed(2)}`
    : "";

const parseRoute = (value?: string) => {
  const parts = clean(value || "").split(/\s*->\s*/).filter(Boolean);
  const extractCity = (part: string) => part.replace(/\s*\([A-Z]{3}\)\s*/g, "").trim();
  const extractCode = (part: string) => part.match(/\(([A-Z]{3})\)/)?.[1] || (/^[A-Z]{3}$/.test(part) ? part : "");

  return {
    from: extractCity(parts[0] || "Departure"),
    to: extractCity(parts[parts.length - 1] || "Arrival"),
    fromCode: extractCode(parts[0] || ""),
    toCode: extractCode(parts[parts.length - 1] || ""),
  };
};

export async function buildTicketPdf(data: TicketPdfData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const monoBold = await doc.embedFont(StandardFonts.CourierBold);
  const route = parseRoute(data.route);
  const expiryDate = data.expiresAt || getTicketExpiryDate(data.departureDate);
  const passengers = data.passengers.length > 0 ? data.passengers : [{ name: "Traveler" }];
  const totalPassengers = passengers.length;

  const drawText = (
    page: PDFPage,
    value: string,
    x: number,
    top: number,
    options: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb> } = {},
  ) => {
    const text = clean(value);
    if (!text) return;
    page.drawText(text, {
      x,
      y: top,
      size: options.size ?? 10,
      font: options.font ?? regular,
      color: options.color ?? colors.ink,
    });
  };

  const drawFittedText = (
    page: PDFPage,
    value: string,
    x: number,
    top: number,
    maxWidth: number,
    options: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb> } = {},
  ) => {
    const text = clean(value);
    if (!text) return;
    const font = options.font ?? bold;
    let size = options.size ?? 12;

    while (size > 7 && font.widthOfTextAtSize(text, size) > maxWidth) size -= 0.5;

    if (font.widthOfTextAtSize(text, size) > maxWidth) {
      let clipped = text;
      while (clipped.length > 3 && font.widthOfTextAtSize(`${clipped}...`, size) > maxWidth) {
        clipped = clipped.slice(0, -1);
      }
      page.drawText(`${clipped}...`, { x, y: top, size, font, color: options.color ?? colors.ink });
      return;
    }

    page.drawText(text, { x, y: top, size, font, color: options.color ?? colors.ink });
  };

  const drawRightText = (
    page: PDFPage,
    value: string,
    right: number,
    top: number,
    options: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb> } = {},
  ) => {
    const text = clean(value);
    if (!text) return;
    const font = options.font ?? regular;
    const size = options.size ?? 10;
    page.drawText(text, {
      x: right - font.widthOfTextAtSize(text, size),
      y: top,
      size,
      font,
      color: options.color ?? colors.ink,
    });
  };

  const drawQr = async (page: PDFPage, value: string, x: number, y: number, size: number) => {
    try {
      const dataUrl = await QRCode.toDataURL(value, {
        margin: 0,
        width: 320,
        errorCorrectionLevel: "M",
        color: { dark: "#111111", light: "#ffffff" },
      });
      const base64 = dataUrl.split(",")[1];
      const image = await doc.embedPng(Buffer.from(base64, "base64"));
      page.drawRectangle({
        x: x - 4,
        y: y - 4,
        width: size + 8,
        height: size + 8,
        color: colors.white,
      });
      page.drawImage(image, { x, y, width: size, height: size });
    } catch {
      page.drawRectangle({ x, y, width: size, height: size, color: colors.ink });
      drawText(page, "SCAN", x + 24, y + size / 2 - 4, { size: 8, font: bold, color: colors.white });
    }
  };

  const drawTicketPage = async (passengerIndex: number) => {
    const passenger = passengers[passengerIndex];
    const page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    const seat = data.seats?.find((item) => item.passengerIndex === passengerIndex)
      || (data.seats?.length === passengers.length ? data.seats[passengerIndex] : undefined);
    const seatDesignator = seat?.designator || "TBA";
    const bags = data.bags?.filter((bag) => bag.name) || [];
    const amount = formatAmount(data.amount, data.currency);
    const flightValue = data.flightNumber || data.airline || "SEE AIRLINE";
    const flightLabel = data.flightNumber ? "FLIGHT" : "AIRLINE";

    page.drawRectangle({ x: 0, y: 0, width: PAGE_WIDTH, height: PAGE_HEIGHT, color: colors.canvas });
    page.drawRectangle({
      x: CARD_X + 5,
      y: CARD_Y - 5,
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
      color: colors.forestDeep,
      opacity: 0.12,
    });
    page.drawRectangle({
      x: CARD_X,
      y: CARD_Y,
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
      color: colors.paper,
    });

    // Forest ticket header.
    page.drawRectangle({
      x: CARD_X,
      y: HEADER_BOTTOM,
      width: CARD_WIDTH,
      height: HEADER_HEIGHT,
      color: colors.forest,
    });
    page.drawRectangle({
      x: CARD_X,
      y: HEADER_BOTTOM,
      width: CARD_WIDTH,
      height: 5,
      color: colors.forestDeep,
    });
    // Small paper-plane mark.
    page.drawSvgPath("M 0 0 L 31 10 L 0 20 L 7 10 Z", {
      x: 54,
      y: HEADER_BOTTOM + 46,
      color: colors.white,
    });
    drawText(page, "AIRLINE TICKET", 94, HEADER_BOTTOM + 54, { size: 21, font: bold, color: colors.white });
    drawText(page, "AERODRIFT", 95, HEADER_BOTTOM + 36, { size: 7.5, font: bold, color: colors.softMint });
    drawRightText(page, `TICKET ${passengerIndex + 1} OF ${totalPassengers}`, CONTENT_RIGHT, HEADER_BOTTOM + 54, {
      size: 7.5,
      font: monoBold,
      color: colors.softMint,
    });
    drawRightText(page, `REF ${data.bookingReference}`, CONTENT_RIGHT, HEADER_BOTTOM + 36, {
      size: 8,
      font: monoBold,
      color: colors.white,
    });

    // Perforated tear line on the right.
    page.drawLine({
      start: { x: 800, y: CARD_Y + 52 },
      end: { x: 800, y: HEADER_BOTTOM - 10 },
      thickness: 0.8,
      color: colors.line,
      dashArray: [4, 5],
    });
    for (let notchY = CARD_Y + 64; notchY < HEADER_BOTTOM - 16; notchY += 22) {
      page.drawCircle({ x: 800, y: notchY, size: 1.8, color: colors.canvas });
    }

    // Barcode / scan column.
    await drawQr(
      page,
      JSON.stringify({
        ref: data.bookingReference,
        passenger: passenger.name,
        route: `${route.fromCode || route.from}-${route.toCode || route.to}`,
        seat: seatDesignator,
        date: data.departureDate,
        expiresAt: expiryDate,
      }),
      58,
      274,
      96,
    );
    drawText(page, "BOARDING CODE", 59, 252, { size: 6.5, font: bold, color: colors.muted });
    drawText(page, data.bookingReference, 59, 238, { size: 8, font: monoBold, color: colors.ink });
    drawText(page, "SCAN AT CHECK-IN", 59, 222, { size: 6, font: bold, color: colors.muted });
    page.drawLine({
      start: { x: 174, y: CARD_Y + 58 },
      end: { x: 174, y: HEADER_BOTTOM - 22 },
      thickness: 0.8,
      color: colors.line,
      dashArray: [4, 4],
    });

    // Route.
    drawText(page, "FROM", CONTENT_X, 436, { size: 7, font: bold, color: colors.coralDeep });
    drawFittedText(page, data.originCity || route.from, CONTENT_X, 403, 222, {
      size: 25,
      font: bold,
      color: colors.ink,
    });
    drawText(page, route.fromCode || "DEPARTURE", CONTENT_X, 388, { size: 8, font: monoBold, color: colors.muted });

    page.drawSvgPath("M 0 0 L 25 8 L 0 16 L 6 8 Z", {
      x: 425,
      y: 401,
      color: colors.coral,
    });

    drawText(page, "TO", 472, 436, { size: 7, font: bold, color: colors.coralDeep });
    drawFittedText(page, data.destinationCity || route.to, 472, 403, 300, {
      size: 25,
      font: bold,
      color: colors.ink,
    });
    drawText(page, route.toCode || "ARRIVAL", 472, 388, { size: 8, font: monoBold, color: colors.muted });

    page.drawLine({
      start: { x: CONTENT_X, y: 374 },
      end: { x: CONTENT_RIGHT, y: 374 },
      thickness: 0.8,
      color: colors.line,
    });

    // Ticket metadata.
    drawText(page, "NAME OF PASSENGER", CONTENT_X, 350, { size: 7, font: bold, color: colors.muted });
    drawFittedText(page, passenger.name, CONTENT_X, 327, 238, { size: 13, font: bold, color: colors.ink });

    drawText(page, flightLabel, 454, 350, { size: 7, font: bold, color: colors.muted });
    drawFittedText(page, flightValue, 454, 327, 100, { size: 11, font: bold, color: colors.ink });

    drawText(page, "DATE", 568, 350, { size: 7, font: bold, color: colors.muted });
    drawFittedText(page, formatDate(data.departureDate), 568, 327, 100, { size: 10, font: bold, color: colors.ink });

    drawText(page, "TERMINAL", 680, 350, { size: 7, font: bold, color: colors.muted });
    drawFittedText(page, data.terminal || "TBA", 680, 327, 96, { size: 11, font: bold, color: colors.ink });

    drawText(page, "GATE", CONTENT_X, 294, { size: 7, font: bold, color: colors.muted });
    drawFittedText(page, data.gate || "TBA", CONTENT_X, 271, 84, { size: 11, font: bold, color: colors.ink });

    drawText(page, "SEAT", 294, 294, { size: 7, font: bold, color: colors.muted });
    drawFittedText(page, seatDesignator, 294, 271, 78, { size: 11, font: bold, color: colors.ink });

    drawText(page, "DEPARTS", 384, 294, { size: 7, font: bold, color: colors.muted });
    drawFittedText(page, formatTime(data.boardingTime || data.departureTime), 384, 271, 100, {
      size: 12,
      font: bold,
      color: colors.ink,
    });

    drawText(page, "ARRIVES", 496, 294, { size: 7, font: bold, color: colors.muted });
    drawFittedText(page, formatArrivalTime(data), 496, 271, 120, { size: 11, font: bold, color: colors.ink });

    drawText(page, "CLASS", 632, 294, { size: 7, font: bold, color: colors.muted });
    drawFittedText(page, data.travelClass || "ECONOMY", 632, 271, 138, { size: 11, font: bold, color: colors.ink });

    // Extras and payment context.
    if (bags.length > 0) {
      drawText(page, "BAGS", CONTENT_X, 238, { size: 7, font: bold, color: colors.muted });
      drawFittedText(
        page,
        bags.map((bag) => `${bag.name}${bag.quantity && bag.quantity > 1 ? ` x ${bag.quantity}` : ""}`).join(", "),
        CONTENT_X + 55,
        238,
        450,
        { size: 8, color: colors.ink },
      );
    }

    page.drawLine({
      start: { x: CONTENT_X, y: 144 },
      end: { x: CONTENT_RIGHT, y: 144 },
      thickness: 0.8,
      color: colors.line,
    });
    drawText(page, amount ? "AMOUNT PAID" : "BOOKING REFERENCE", CONTENT_X, 122, {
      size: 7,
      font: bold,
      color: colors.muted,
    });
    drawFittedText(page, amount || data.bookingReference, CONTENT_X, 104, 220, {
      size: 13,
      font: bold,
      color: colors.ink,
    });
    drawRightText(page, "aerodrift.app", CONTENT_RIGHT, 112, { size: 8, font: monoBold, color: colors.forest });
    drawText(page, "Present this ticket and your passport at airline check-in.", CONTENT_X, 80, {
      size: 7,
      color: colors.muted,
    });
    drawText(page, "This is an AeroDrift itinerary and payment receipt, not an airline-issued boarding pass.", CONTENT_X, 68, {
      size: 6.5,
      color: colors.muted,
    });
    if (expiryDate) {
      drawText(page, `COPY EXPIRES AT 00:00 LOCAL TIME ON ${formatDate(expiryDate)}`, CONTENT_X, 54, {
        size: 6.5,
        font: bold,
        color: colors.coralDeep,
      });
    }

    // Forest tear-off edge.
    page.drawRectangle({
      x: CARD_X,
      y: CARD_Y,
      width: CARD_WIDTH,
      height: 10,
      color: colors.forest,
    });
  };

  for (let index = 0; index < passengers.length; index += 1) {
    await drawTicketPage(index);
  }

  doc.setTitle(`AeroDrift ticket ${data.bookingReference}`);
  doc.setAuthor("AeroDrift");
  doc.setSubject(`Flight ticket for ${route.from} to ${route.to}`);
  doc.setCreator("AeroDrift");

  return doc.save();
}
