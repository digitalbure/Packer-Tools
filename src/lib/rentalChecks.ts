import { addDoc, collection, doc, getDocs, query, runTransaction, updateDoc, where } from 'firebase/firestore';
import { db } from '../firebase';
import {
  checkoutWarnings, incidentTypeFor, newCharge, newReturnReport, recentBookingFor, todayIso, MAX_CHARGES, MAX_RETURN_REPORTS,
  type ChargeKind, type CheckoutWarning, type RentalCharge, type ReportKind, type ReturnReport,
} from './rentalPayment';

/** The owner's reservations for these gear ids (signed in as the owner; the rules only allow their own). */
export async function loadGearBookings(ownerUid: string, gearIds: string[]): Promise<any[]> {
  const ids = Array.from(new Set(gearIds.filter(Boolean)));
  const out: any[] = [];
  for (let i = 0; i < ids.length; i += 30) {
    const snap = await getDocs(query(collection(db, 'gearBookings'), where('ownerId', '==', ownerUid), where('gearId', 'in', ids.slice(i, i + 30))));
    snap.docs.forEach(d => out.push({ id: d.id, ...d.data() }));
  }
  return out;
}

/**
 * Payment warnings for items about to be checked out. Never throws: if the reservations can't be read (offline,
 * or a terminal signed in as someone else) it returns no warnings, and the check-out goes ahead as before.
 */
export async function rentalWarnings(ownerUid: string, items: { id: string; name?: string }[]): Promise<CheckoutWarning[]> {
  if (!ownerUid || !items.length) return [];
  try {
    return checkoutWarnings(await loadGearBookings(ownerUid, items.map(i => i.id)), items, todayIso());
  } catch {
    return [];
  }
}

// ---------- After-hire charges (owner only; the rules let the owner update their reservations) ----------

/**
 * Adds a charge to a reservation. Damage and missing items are also logged on the item's own history (incidents),
 * so the record stays with the gear after the rental is gone. Returns the charge, or throws with a message to show.
 */
export async function addRentalCharge(ownerUid: string, bookingId: string, input: { kind: ChargeKind; gearId: string; gearName: string; description: string; amount: number | string; reportId?: string }): Promise<RentalCharge> {
  const checked = newCharge({ ...input, createdBy: ownerUid });
  if (typeof checked === 'string') throw new Error(checked);
  let charge = checked;
  // A charge made from a reported problem keeps that report's history entry instead of adding a second one.
  if ((input.kind === 'damage' || input.kind === 'missing') && input.gearId && !input.reportId) {
    const now = new Date().toISOString();
    const incident = await addDoc(collection(db, 'users', ownerUid, 'gearLibrary', input.gearId, 'incidents'), {
      gearId: input.gearId, type: input.kind === 'missing' ? 'loss' : 'damage', description: charge.description,
      date: now.slice(0, 10), severity: 'medium', resolved: false, createdAt: now,
    }).catch(() => null); // the charge matters more than the history note; never lose it over this
    if (incident) charge = { ...charge, incidentId: incident.id };
  }
  const ref = doc(db, 'gearBookings', bookingId);
  await runTransaction(db, async tx => {
    const snap = await tx.get(ref);
    const b = snap.data();
    if (!b || b.ownerId !== ownerUid) throw new Error('Reservation not found.');
    const charges: RentalCharge[] = Array.isArray(b.charges) ? b.charges : [];
    if (charges.length >= MAX_CHARGES) throw new Error(`A reservation can have up to ${MAX_CHARGES} charges.`);
    const reports: ReturnReport[] = Array.isArray(b.returnReports) ? b.returnReports : [];
    const report = input.reportId ? reports.find(r => r.id === input.reportId) : undefined;
    if (report?.incidentId) charge = { ...charge, incidentId: report.incidentId };
    tx.update(ref, {
      charges: [...charges, charge],
      ...(report ? { returnReports: reports.map(r => (r.id === report.id ? { ...r, chargeId: charge.id } : r)) } : {}),
    });
  });
  return charge;
}

/** Removes a charge that isn't on a Frilensa invoice yet. */
export async function removeRentalCharge(ownerUid: string, bookingId: string, chargeId: string): Promise<void> {
  const ref = doc(db, 'gearBookings', bookingId);
  await runTransaction(db, async tx => {
    const snap = await tx.get(ref);
    const b = snap.data();
    if (!b || b.ownerId !== ownerUid) throw new Error('Reservation not found.');
    const charges: RentalCharge[] = Array.isArray(b.charges) ? b.charges : [];
    const c = charges.find(x => x.id === chargeId);
    if (!c) return;
    if (c.invoice) throw new Error(`This charge is on Frilensa invoice ${c.invoice.number || ''}. Change it in Frilensa.`.replace('  ', ' '));
    const pending = b.frilensaChargesPending;
    if (pending && Array.isArray(pending.chargeIds) && pending.chargeIds.includes(chargeId)) throw new Error('This charge is being sent to Frilensa. Try again in a minute.');
    tx.update(ref, { charges: charges.filter(x => x.id !== chargeId) });
  });
}

/** The owner decides a reported problem needs no charge. It stays on the item's history. */
export async function dismissReturnReport(ownerUid: string, bookingId: string, reportId: string): Promise<void> {
  const ref = doc(db, 'gearBookings', bookingId);
  await runTransaction(db, async tx => {
    const b = (await tx.get(ref)).data();
    if (!b || b.ownerId !== ownerUid) throw new Error('Reservation not found.');
    const reports: ReturnReport[] = Array.isArray(b.returnReports) ? b.returnReports : [];
    tx.update(ref, { returnReports: reports.map(r => (r.id === reportId ? { ...r, dismissed: true } : r)) });
  });
}

export interface ReturnReportInput { gearId: string; gearName: string; kind: ReportKind; note: string; repair: boolean }

/**
 * Problems reported at kiosk check-in, for a kiosk signed in as the owner (paired kiosks use the server instead).
 * Each is logged on the item's history; repairs set the item to maintenance; the report goes on the reservation the
 * item came back from. Returns how many were logged and linked, or throws with a message to show.
 */
export async function logReturnReports(ownerUid: string, inputs: ReturnReportInput[], reportedBy: string): Promise<{ logged: number; linked: number }> {
  let logged = 0, linked = 0;
  const today = todayIso();
  for (const input of inputs) {
    const report = newReturnReport({ ...input, reportedBy });
    if (typeof report === 'string') throw new Error(report);
    const incident = await addDoc(collection(db, 'users', ownerUid, 'gearLibrary', report.gearId, 'incidents'), {
      gearId: report.gearId, type: incidentTypeFor(report.kind), description: report.note, date: today, severity: report.repair ? 'high' : 'medium',
      resolved: false, createdAt: report.reportedAt, reportedBy: report.reportedBy, reportedVia: 'kiosk',
    });
    const full: ReturnReport = { ...report, incidentId: incident.id };
    if (report.repair) await updateDoc(doc(db, 'users', ownerUid, 'gearLibrary', report.gearId), { status: 'maintenance', updatedAt: new Date().toISOString() });
    logged++;
    const booking = recentBookingFor(await loadGearBookings(ownerUid, [report.gearId]).catch(() => []), report.gearId, today);
    if (!booking) continue;
    const ref = doc(db, 'gearBookings', booking.id);
    const added = await runTransaction(db, async tx => {
      const b = (await tx.get(ref)).data();
      const list: ReturnReport[] = Array.isArray(b?.returnReports) ? b!.returnReports : [];
      if (!b || b.ownerId !== ownerUid || list.length >= MAX_RETURN_REPORTS) return false;
      tx.update(ref, { returnReports: [...list, full] });
      return true;
    }).catch(() => false);
    if (added) linked++;
  }
  return { logged, linked };
}
