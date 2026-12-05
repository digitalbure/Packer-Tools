/**
 * Rental payment state and after-hire charges for gear reservations (gearBookings). Pure functions, shared by the
 * app (kiosk, manual check-out, Listings) and the server (kiosk API, Frilensa invoicing). No Firebase imports.
 *
 * Payment comes from Frilensa when the reservation is linked (booking.frilensa.stage, set by signed webhooks);
 * otherwise from the owner's own "Mark paid" (paymentStatus).
 */

export type PaymentState = 'paid' | 'part_paid' | 'unpaid' | 'free' | 'cancelled';

export interface BookingPayment {
  state: PaymentState;
  /** Short label, e.g. "Invoiced in Frilensa, not paid". */
  label: string;
  /** Amount still owed when Frilensa reports it. */
  balance?: number;
}

const STAGE_LABEL: Record<string, string> = {
  new: 'New request in Frilensa, no quote yet',
  quoted: 'Quoted in Frilensa, not accepted yet',
  quote_accepted: 'Quote accepted, not invoiced yet',
  invoiced: 'Invoiced in Frilensa, not paid',
};

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/** Where the money for one reservation stands. */
export function bookingPayment(b: any): BookingPayment {
  const stage = String(b?.frilensa?.stage || '');
  if (/cancel|declin|reject/i.test(`${b?.paymentStatus || ''} ${b?.status || ''}`) || stage === 'dismissed' || stage === 'cancelled') {
    return { state: 'cancelled', label: 'Reservation cancelled' };
  }
  if (stage) {
    if (stage === 'paid') return { state: 'paid', label: 'Paid in Frilensa' };
    const invoices: any[] = Array.isArray(b?.frilensa?.invoices) ? b.frilensa.invoices : [];
    const owed = invoices.reduce((s, i) => s + (num(i?.balance) ?? 0), 0);
    const balance = owed > 0 ? Math.round(owed * 100) / 100 : undefined;
    if (stage === 'part_paid') return { state: 'part_paid', label: 'Part paid in Frilensa', ...(balance ? { balance } : {}) };
    return { state: 'unpaid', label: STAGE_LABEL[stage] || 'Not paid in Frilensa', ...(balance ? { balance } : {}) };
  }
  if (b?.paymentStatus === 'Free') return { state: 'free', label: 'Free reservation' };
  if (b?.paymentStatus === 'Deposit Paid') return { state: 'paid', label: 'Marked paid' };
  return { state: 'unpaid', label: 'Not marked paid' };
}

const DAY = 86_400_000;
const dayMs = (v: unknown) => {
  const s = typeof v === 'string' ? v.slice(0, 10) : '';
  const t = /^\d{4}-\d{2}-\d{2}$/.test(s) ? Date.parse(`${s}T00:00:00Z`) : NaN;
  return Number.isFinite(t) ? t : NaN;
};
export const todayIso = (now = new Date()) => now.toISOString().slice(0, 10);

/**
 * The reservation an item is going out on today: same gear, not cancelled, and today falls between the day before
 * it starts (early pickup) and its end date. The one starting soonest wins.
 */
export function activeBookingFor(bookings: any[], gearId: string, today = todayIso()) {
  const t = dayMs(today);
  const hits = (bookings || []).filter(b => {
    if (!b || String(b.gearId) !== String(gearId) || bookingPayment(b).state === 'cancelled') return false;
    const s = dayMs(b.startDate), e = dayMs(b.endDate);
    return Number.isFinite(s) && Number.isFinite(e) && t >= s - DAY && t <= e;
  });
  return hits.sort((a, b) => dayMs(a.startDate) - dayMs(b.startDate))[0] || null;
}

/**
 * The reservation an item has just come back from: same gear, not cancelled, started on or before today and ended
 * no more than 30 days ago (late returns included). The most recent wins.
 */
export function recentBookingFor(bookings: any[], gearId: string, today = todayIso()) {
  const t = dayMs(today);
  const hits = (bookings || []).filter(b => {
    if (!b || String(b.gearId) !== String(gearId) || bookingPayment(b).state === 'cancelled') return false;
    const s = dayMs(b.startDate), e = dayMs(b.endDate);
    return Number.isFinite(s) && Number.isFinite(e) && s - DAY <= t && t <= e + 30 * DAY;
  });
  return hits.sort((a, b) => dayMs(b.startDate) - dayMs(a.startDate))[0] || null;
}

export interface CheckoutWarning {
  gearId: string;
  gearName: string;
  bookingId: string;
  clientName: string;
  startDate: string;
  endDate: string;
  payment: BookingPayment;
}

/** Items in a check-out whose reservation isn't paid (or only part paid). Items with no reservation are left alone. */
export function checkoutWarnings(bookings: any[], items: { id: string; name?: string }[], today = todayIso()): CheckoutWarning[] {
  const out: CheckoutWarning[] = [];
  for (const it of items || []) {
    const b = activeBookingFor(bookings, it.id, today);
    if (!b) continue;
    const payment = bookingPayment(b);
    if (payment.state !== 'unpaid' && payment.state !== 'part_paid') continue;
    out.push({
      gearId: String(it.id), gearName: String(it.name || b.gearName || 'Item'), bookingId: String(b.id || ''),
      clientName: String(b.clientName || ''), startDate: String(b.startDate || '').slice(0, 10), endDate: String(b.endDate || '').slice(0, 10), payment,
    });
  }
  return out;
}

/** One line of a warning, e.g. "FX6: Jo Bloggs, 2026-12-05 to 2026-12-07. Invoiced in Frilensa, not paid (120.00 owed)." */
export function describeWarning(w: CheckoutWarning): string {
  const who = [w.clientName, w.startDate && w.endDate ? `${w.startDate} to ${w.endDate}` : ''].filter(Boolean).join(', ');
  const owed = w.payment.balance ? ` (${w.payment.balance.toFixed(2)} owed)` : '';
  return `${w.gearName}${who ? `: ${who}` : ''}. ${w.payment.label}${owed}.`;
}

// ---------- After-hire charges ----------

export type ChargeKind = 'damage' | 'missing' | 'late' | 'cleaning' | 'other';
export const CHARGE_KINDS: { value: ChargeKind; label: string }[] = [
  { value: 'damage', label: 'Damage' },
  { value: 'missing', label: 'Missing item' },
  { value: 'late', label: 'Late return' },
  { value: 'cleaning', label: 'Cleaning' },
  { value: 'other', label: 'Other' },
];
export const chargeKindLabel = (k: unknown) => CHARGE_KINDS.find(c => c.value === k)?.label || 'Charge';

export interface RentalCharge {
  id: string;
  kind: ChargeKind;
  gearId: string;
  gearName: string;
  description: string;
  amount: number;
  createdAt: string;
  createdBy?: string;
  incidentId?: string;
  /** Set once the charge is on a Frilensa invoice. */
  invoice?: { n: number; id: string; number: string };
}

export const MAX_CHARGES = 50;
export const MAX_CHARGE_AMOUNT = 1_000_000;

/** Checks and tidies a new charge; returns an error message instead when it isn't valid. */
export function newCharge(input: { kind?: unknown; gearId?: unknown; gearName?: unknown; description?: unknown; amount?: unknown; createdBy?: unknown; incidentId?: unknown }, now = new Date()): RentalCharge | string {
  const kind = CHARGE_KINDS.some(c => c.value === input.kind) ? (input.kind as ChargeKind) : null;
  if (!kind) return 'Choose what the charge is for.';
  const amount = Math.round(Number(input.amount) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0) return 'Enter an amount above 0.';
  if (amount > MAX_CHARGE_AMOUNT) return 'That amount is too large.';
  const description = String(input.description ?? '').trim().slice(0, 300);
  if (!description) return 'Say what happened, for example "Cracked LCD screen".';
  return {
    id: `chg_${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
    kind, gearId: String(input.gearId ?? '').slice(0, 128), gearName: String(input.gearName ?? '').trim().slice(0, 120) || 'Item',
    description, amount, createdAt: now.toISOString(),
    ...(input.createdBy ? { createdBy: String(input.createdBy).slice(0, 128) } : {}),
    ...(input.incidentId ? { incidentId: String(input.incidentId).slice(0, 128) } : {}),
  };
}

/** Totals for a reservation's charges: everything, what is on an invoice, and what still needs invoicing. */
export function chargesSummary(b: any) {
  const charges: RentalCharge[] = Array.isArray(b?.charges) ? b.charges : [];
  const round = (n: number) => Math.round(n * 100) / 100;
  const pending = charges.filter(c => !c.invoice);
  return {
    charges, pending,
    total: round(charges.reduce((s, c) => s + (Number(c.amount) || 0), 0)),
    pendingTotal: round(pending.reduce((s, c) => s + (Number(c.amount) || 0), 0)),
  };
}

/** Frilensa reference for the n-th charges invoice of a rental. Booking ids never contain ":". */
export const chargesReference = (bookingId: string, n: number) => `${bookingId}:charges:${n}`;
export function parseChargesReference(ref: unknown): { bookingId: string; n: number } | null {
  const m = String(ref ?? '').match(/^([^:]{1,160}):charges:(\d{1,4})$/);
  return m ? { bookingId: m[1], n: Number(m[2]) } : null;
}
