import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import { bookingPayment, chargeKindForReport, chargeKindLabel, chargesSummary, openReturnReports, REPORT_KINDS } from '../lib/rentalPayment';
import { addRentalCharge, dismissReturnReport, removeRentalCharge } from '../lib/rentalChecks';
import { invoiceChargesInFrilensa } from '../lib/frilensa';
import RentalChargeFields, { emptyCharge, type ChargeDraft } from './RentalChargeFields';

const btnSm: React.CSSProperties = { minHeight: '2.25rem', padding: '.375rem .875rem', fontSize: '.75rem' };
const money = (n: unknown) => (Number(n) || 0).toFixed(2);
const INVOICE_STATUS: Record<string, string> = { draft: 'Draft, not sent', sent: 'Sent', part_paid: 'Part paid', paid: 'Paid', overdue: 'Overdue', void: 'Void' };

/**
 * After-hire charges on one reservation (Listings → Gear bookings): damage, missing items, late returns. The owner
 * adds them here or at check-in, then puts the uninvoiced ones on a draft invoice in Frilensa and sends it from there.
 */
export default function ReservationCharges({ booking, ownerUid }: { booking: any; ownerUid: string }) {
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<ChargeDraft>(emptyCharge());
  const [busy, setBusy] = useState<'' | 'add' | 'invoice' | string>('');
  // Set while the form is turning a problem reported at check-in into a charge.
  const [fromReport, setFromReport] = useState<string | null>(null);
  const reports = openReturnReports(booking);
  const { charges, pending, total, pendingTotal } = chargesSummary(booking);
  const invoices: any[] = Array.isArray(booking.frilensaCharges) ? booking.frilensaCharges : [];
  const payment = bookingPayment(booking);
  const done = payment.state === 'cancelled';

  const save = async () => {
    setBusy('add');
    try {
      await addRentalCharge(ownerUid, booking.id, { kind: draft.kind, gearId: String(booking.gearId || ''), gearName: String(booking.gearName || 'Item'), description: draft.description, amount: draft.amount, ...(fromReport ? { reportId: fromReport } : {}) });
      toast.success('Charge added.');
      setDraft(emptyCharge());
      setAdding(false);
      setFromReport(null);
    } catch (e: any) {
      toast.error(e?.message || 'The charge could not be saved.');
    } finally {
      setBusy('');
    }
  };

  const remove = async (chargeId: string) => {
    setBusy(chargeId);
    try {
      await removeRentalCharge(ownerUid, booking.id, chargeId);
    } catch (e: any) {
      toast.error(e?.message || 'The charge could not be removed.');
    } finally {
      setBusy('');
    }
  };

  const dismiss = async (reportId: string) => {
    setBusy(reportId);
    try {
      await dismissReturnReport(ownerUid, booking.id, reportId);
    } catch (e: any) {
      toast.error(e?.message || 'The report could not be dismissed.');
    } finally {
      setBusy('');
    }
  };

  const invoice = async () => {
    setBusy('invoice');
    try {
      const inv = await invoiceChargesInFrilensa(booking.id);
      toast.success(`Draft invoice ${inv.number} created in Frilensa. Check it and send it from Frilensa.`,
        inv.appUrl ? { action: { label: 'Review and send', onClick: () => window.open(inv.appUrl, '_blank', 'noopener,noreferrer') } } : undefined);
    } catch (e: any) {
      const notConnected = /connect frilensa/i.test(e?.message || '');
      toast.error(e?.message || 'Frilensa could not be reached. Try again.', notConnected ? { action: { label: 'Connect', onClick: () => navigate('/profile?tab=frilensa') } } : undefined);
    } finally {
      setBusy('');
    }
  };

  return (
    <div style={{ display: 'grid', gap: '.5rem', borderTop: '2px dashed var(--concrete)', paddingTop: '.5rem' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '.5rem' }}>
        <span style={{ color: 'var(--ink)', fontWeight: 700 }}>
          After-hire charges{charges.length ? `: ${money(total)}` : ''}
        </span>
        {!adding && !done && (
          <button type="button" className="mk__btn" style={btnSm} onClick={() => setAdding(true)}>Add charge</button>
        )}
      </div>

      {reports.map(r => (
        <div key={r.id} className="mk__note" style={{ display: 'grid', gap: '.5rem', borderColor: 'var(--hazard)' }}>
          <span>
            <strong style={{ color: 'var(--ink)' }}>Reported at return</strong> by {r.reportedBy}, {r.reportedAt.slice(0, 10)}: {REPORT_KINDS.find(k => k.value === r.kind)?.label}. {r.note}{r.repair ? ' Set to maintenance.' : ''}
          </span>
          {!done && (
            <div style={{ display: 'flex', gap: '.5rem' }}>
              <button type="button" className="mk__btn mk__btn--primary" style={btnSm} disabled={adding}
                onClick={() => { setFromReport(r.id); setDraft({ kind: chargeKindForReport(r.kind), description: r.note, amount: '' }); setAdding(true); }}>
                Charge for this
              </button>
              <button type="button" className="mk__btn" style={btnSm} disabled={busy === r.id} onClick={() => dismiss(r.id)}>No charge</button>
            </div>
          )}
        </div>
      ))}

      {charges.length === 0 && !adding && reports.length === 0 && (
        <p style={{ margin: 0 }}>None. Add damage, a missing item or a late return here, or when you check the gear in.</p>
      )}

      {charges.length > 0 && (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '.375rem' }}>
          {charges.map(c => (
            <li key={c.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '.5rem' }}>
              <span style={{ minWidth: 0 }}>
                <strong style={{ color: 'var(--ink)' }}>{chargeKindLabel(c.kind)}</strong>: {c.description} <strong style={{ color: 'var(--ink)' }}>{money(c.amount)}</strong>
              </span>
              {c.invoice ? (
                <span className="mk__tag" style={{ fontSize: '.6875rem' }}>On invoice {c.invoice.number || ''}</span>
              ) : (
                <button type="button" onClick={() => remove(c.id)} disabled={busy === c.id} className="mk__btn" style={{ ...btnSm, padding: '.375rem .625rem' }} title="Remove charge" aria-label={`Remove charge: ${c.description}`}>
                  <Trash2 size={14} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {adding && (
        <div className="mk__note" style={{ display: 'grid', gap: '.625rem' }}>
          <RentalChargeFields idPrefix={`charge-${booking.id}`} value={draft} onChange={setDraft} currency={booking.currency} inputClass="bk__input" labelClass="mk__label" />
          <div style={{ display: 'flex', gap: '.5rem' }}>
            <button type="button" className="mk__btn mk__btn--primary" style={btnSm} onClick={save} disabled={busy === 'add'}>{busy === 'add' ? 'Saving' : 'Save charge'}</button>
            <button type="button" className="mk__btn" style={btnSm} onClick={() => { setAdding(false); setDraft(emptyCharge()); setFromReport(null); }}>Cancel</button>
          </div>
        </div>
      )}

      {pending.length > 0 && (
        <button type="button" className="mk__btn" style={{ ...btnSm, justifySelf: 'start' }} onClick={invoice} disabled={busy === 'invoice'}>
          {busy === 'invoice' ? 'Creating invoice' : `Invoice ${pending.length === 1 ? 'charge' : `${pending.length} charges`} in Frilensa (${money(pendingTotal)})`}
        </button>
      )}

      {invoices.map(inv => (
        <div key={inv.n} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '.5rem' }}>
          <span className="mk__tag" style={{ fontSize: '.6875rem', ...(inv.status === 'paid' ? { background: 'var(--ok-bg)', borderColor: 'var(--ok)', color: 'var(--ok)' } : {}) }}>
            Charges invoice {inv.number || ''}: {INVOICE_STATUS[inv.status] || inv.status || 'Draft, not sent'}
          </span>
          {inv.appUrl && inv.status !== 'paid' && (
            <a href={inv.appUrl} target="_blank" rel="noopener noreferrer" className="mk__btn" style={btnSm}>Review and send in Frilensa</a>
          )}
        </div>
      ))}
    </div>
  );
}
