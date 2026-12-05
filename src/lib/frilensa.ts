import { authenticatedFetch } from './api';

// Frilensa connection (invoicing and bookkeeping). The server holds the connection; see
// server/integrations/frilensa.ts and server/routes/frilensa.ts.

export interface FrilensaStatus {
  connected: boolean;
  frilensaUrl: string;
  connectedAt?: string;
  canCreateDrafts?: boolean;
  gearScope?: 'rentable' | 'all';
  lastSync?: { at: string; sent: number; removed: number; errors: number; services?: { created: number; updated: number; edited: string[] } } | null;
  account?: { name: string; email: string } | null;
  webhook?: { configured: boolean; url: string | null };
  message?: string;
}

/** An error from Frilensa or this app. Plan limits (402) carry Frilensa's fields: limit, max, used, upgrade. */
export class FrilensaApiError extends Error {
  constructor(message: string, public status: number, public details: Record<string, unknown> = {}) { super(message); }
}

async function json<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const { error, ...details } = body || {};
    throw new FrilensaApiError(error || `Request failed (${res.status}).`, res.status, details);
  }
  return body as T;
}
const send = (method: string, body?: unknown) => ({ method, headers: { 'Content-Type': 'application/json' }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });

export const frilensaStatus = () => authenticatedFetch('/api/integrations/frilensa').then(r => json<FrilensaStatus>(r));
export const connectFrilensa = () => authenticatedFetch('/api/integrations/frilensa/connect', send('POST', {})).then(r => json<{ url: string }>(r)).then(r => { window.location.href = r.url; });
export const setFrilensaGearScope = (gearScope: 'rentable' | 'all') => authenticatedFetch('/api/integrations/frilensa', send('PATCH', { gearScope })).then(r => json(r));
export const syncFrilensaGear = () => authenticatedFetch('/api/integrations/frilensa/sync', send('POST', {})).then(r => json<{ lastSync: NonNullable<FrilensaStatus['lastSync']> }>(r)).then(r => r.lastSync);
export const disconnectFrilensa = () => authenticatedFetch('/api/integrations/frilensa', send('DELETE')).then(r => json(r));
export interface FrilensaQuote { id: string; number: string; total: number | null; appUrl?: string }
export const quoteInFrilensa = (bookingId: string) =>
  authenticatedFetch('/api/integrations/frilensa/quote', send('POST', { bookingId })).then(r => json<{ quote: FrilensaQuote }>(r)).then(r => r.quote);
export interface FrilensaChargesInvoice { n: number; id: string; number: string; total: number | null; appUrl?: string; status?: string; amountPaid?: number; onlineUrl?: string }
/** Puts a rental's uninvoiced after-hire charges on a draft invoice in Frilensa (the user sends it from Frilensa). */
export const invoiceChargesInFrilensa = (bookingId: string) =>
  authenticatedFetch('/api/integrations/frilensa/charges', send('POST', { bookingId })).then(r => json<{ invoice: FrilensaChargesInvoice }>(r)).then(r => r.invoice);
export const saveFrilensaWebhookSecret = (secret: string) =>
  authenticatedFetch('/api/integrations/frilensa/webhook', send('PUT', { secret })).then(r => json<{ url: string }>(r));
export const sendFrilensaGearChanges = (upserts: string[], removes: string[]) =>
  authenticatedFetch('/api/integrations/frilensa/gear-changes', send('POST', { upserts, removes })).then(r => json(r));

/** The words a person sees for a failed Frilensa call. A plan limit is shown as Frilensa words it. */
export const frilensaMessage = (err: unknown) => (err instanceof Error ? err.message : 'Frilensa could not be reached. Try again.');

const STAGE_LABEL: Record<string, string> = {
  new: 'Requested', quoted: 'Quoted', quote_accepted: 'Quote accepted', invoiced: 'Invoiced', part_paid: 'Part paid', paid: 'Paid', dismissed: 'Declined', cancelled: 'Cancelled'
};
export const frilensaStageLabel = (stage?: string) => (stage && STAGE_LABEL[stage]) || '';

/**
 * Before a public rental request is saved: if the owner uses Frilensa, it checks the dates first. Resolves when the
 * request may go ahead (including when the owner doesn't use Frilensa); rejects with Frilensa's own message when the
 * dates are refused. `reference` becomes the booking's id, so Frilensa and Packer Tools talk about the same rental.
 */
export async function checkRentalWithFrilensa(input: {
  ownerId: string; gearId: string; reference: string; startDate: string; endDate: string; name: string; email: string; phone?: string;
}): Promise<void> {
  if (!input.ownerId || input.ownerId === 'platform_admin') return;
  let res: Response;
  try {
    res = await fetch('/api/public/frilensa/rental-request', { ...send('POST', input) });
  } catch {
    return; // Frilensa is optional: an unreachable server must not stop a rental request
  }
  if (res.ok) return;
  const body = await res.json().catch(() => ({}));
  // Only a refusal of the dates (409) stops the request. The owner's plan limit (402) is the owner's to deal with, not the renter's.
  if (res.status === 409) throw new FrilensaApiError(body?.error || 'Those dates are not available.', res.status, body);
}
