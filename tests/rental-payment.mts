/**
 * Rental payment state, the check-out payment warning and after-hire charges (src/lib/rentalPayment.ts), plus the
 * kiosk's server-side check (server/kiosk/ops.ts rentalCheck) against the Firestore emulator.
 */
import {
  activeBookingFor, bookingPayment, chargesReference, chargesSummary, checkoutWarnings, describeWarning, newCharge,
  parseChargesReference, recentBookingFor, newReturnReport, openReturnReports, incidentTypeFor,
} from "../src/lib/rentalPayment";

let pass = 0, failed = 0;
const check = (name: string, cond: boolean, extra = "") => { cond ? pass++ : failed++; console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond ? "" : "  <- " + extra}`); };

// ---- payment state ----
check("not marked paid is unpaid", bookingPayment({ paymentStatus: "Pending Deposit" }).state === "unpaid");
check("a renter's request awaiting the owner is unpaid", bookingPayment({ paymentStatus: "Awaiting owner confirmation" }).state === "unpaid");
check("marked paid is paid", bookingPayment({ paymentStatus: "Deposit Paid" }).state === "paid");
check("a free reservation is free", bookingPayment({ paymentStatus: "Free" }).state === "free");
check("a cancelled reservation is cancelled", bookingPayment({ paymentStatus: "Pending Deposit", status: "cancelled" }).state === "cancelled");
check("Frilensa wins over the owner's own mark", bookingPayment({ paymentStatus: "Deposit Paid", frilensa: { stage: "invoiced" } }).state === "unpaid");
check("Frilensa paid", bookingPayment({ paymentStatus: "Pending Deposit", frilensa: { stage: "paid" } }).state === "paid");
const pp = bookingPayment({ frilensa: { stage: "part_paid", invoices: [{ balance: 0 }, { balance: 120.5 }] } });
check("part paid carries what is still owed", pp.state === "part_paid" && pp.balance === 120.5, JSON.stringify(pp));
check("Frilensa declined counts as cancelled", bookingPayment({ frilensa: { stage: "dismissed" } }).state === "cancelled");
check("each Frilensa stage reads plainly", bookingPayment({ frilensa: { stage: "quote_accepted" } }).label === "Quote accepted, not invoiced yet");

// ---- which reservation an item is going out on ----
const bookings = [
  { id: "b1", gearId: "cam", clientName: "Jo", startDate: "2026-12-05", endDate: "2026-12-07", paymentStatus: "Pending Deposit" },
  { id: "b2", gearId: "cam", clientName: "Ana", startDate: "2026-12-20", endDate: "2026-12-21", paymentStatus: "Deposit Paid" },
  { id: "b3", gearId: "lens", clientName: "Sam", startDate: "2026-12-05", endDate: "2026-12-06", paymentStatus: "Pending Deposit", status: "cancelled" },
  { id: "b4", gearId: "light", clientName: "Lu", startDate: "2026-12-04", endDate: "2026-12-08", frilensa: { stage: "paid" } },
];
check("today inside the dates", activeBookingFor(bookings, "cam", "2026-12-06")?.id === "b1");
check("the day before it starts counts (early pickup)", activeBookingFor(bookings, "cam", "2026-12-04")?.id === "b1");
check("two days before doesn't", activeBookingFor(bookings, "cam", "2026-12-03") === null);
check("after it ends doesn't", activeBookingFor(bookings, "cam", "2026-12-08") === null);
check("a cancelled reservation is ignored", activeBookingFor(bookings, "lens", "2026-12-05") === null);

const warnings = checkoutWarnings(bookings, [{ id: "cam", name: "FX6" }, { id: "light", name: "Aputure" }, { id: "lens" }, { id: "nothing" }], "2026-12-05");
check("only the unpaid item warns (paid, cancelled and unbooked items don't)", warnings.length === 1 && warnings[0].gearId === "cam" && warnings[0].bookingId === "b1", JSON.stringify(warnings));
check("the warning reads plainly", describeWarning(warnings[0]) === "FX6: Jo, 2026-12-05 to 2026-12-07. Not marked paid.", describeWarning(warnings[0]));
const partWarn = checkoutWarnings([{ id: "b5", gearId: "cam", startDate: "2026-12-05", endDate: "2026-12-05", frilensa: { stage: "part_paid", invoices: [{ balance: 80 }] } }], [{ id: "cam", name: "FX6" }], "2026-12-05");
check("part paid warns with the balance", partWarn.length === 1 && /80\.00 owed/.test(describeWarning(partWarn[0])), describeWarning(partWarn[0] || ({} as any)));

// ---- which reservation an item came back from ----
check("a return within the dates", recentBookingFor(bookings, "cam", "2026-12-07")?.id === "b1");
check("a late return still finds it", recentBookingFor(bookings, "cam", "2026-12-15")?.id === "b1");
check("the most recent one wins", recentBookingFor(bookings, "cam", "2026-12-21")?.id === "b2");
check("more than 30 days after the end, nothing", recentBookingFor([bookings[0]], "cam", "2027-01-10") === null);
check("a reservation that hasn't started isn't a return", recentBookingFor([bookings[1]], "cam", "2026-12-10") === null);

// ---- charges ----
const c = newCharge({ kind: "damage", gearId: "cam", gearName: " FX6 ", description: " Cracked LCD ", amount: "250.456" });
check("a charge is tidied", typeof c === "object" && c.amount === 250.46 && c.description === "Cracked LCD" && c.gearName === "FX6" && c.id.startsWith("chg_"), JSON.stringify(c));
check("no kind is refused", typeof newCharge({ kind: "fine", description: "x", amount: 5 }) === "string");
check("a zero or negative amount is refused", typeof newCharge({ kind: "late", description: "x", amount: 0 }) === "string" && typeof newCharge({ kind: "late", description: "x", amount: -4 }) === "string");
check("a missing description is refused", typeof newCharge({ kind: "late", description: "  ", amount: 5 }) === "string");
check("an absurd amount is refused", typeof newCharge({ kind: "late", description: "x", amount: 1e9 }) === "string");
const sum = chargesSummary({ charges: [{ amount: 100 }, { amount: 20.1, invoice: { n: 1 } }, { amount: 5.05 }] });
check("totals: all, and what still needs invoicing", sum.total === 125.15 && sum.pendingTotal === 105.05 && sum.pending.length === 2, JSON.stringify(sum));
check("charges references round-trip", JSON.stringify(parseChargesReference(chargesReference("Abc123", 3))) === JSON.stringify({ bookingId: "Abc123", n: 3 }));
check("a rental's own reference isn't a charges reference", parseChargesReference("Abc123") === null && parseChargesReference("a:b:charges:1") === null);

// ---- problems reported at check-in ----
const rp = newReturnReport({ gearId: "cam", gearName: " FX6 ", kind: "damage", note: " Cracked LCD ", repair: true, reportedBy: " Jo " });
check("a report is tidied", typeof rp === "object" && rp.note === "Cracked LCD" && rp.gearName === "FX6" && rp.repair === true && rp.reportedBy === "Jo" && rp.via === "kiosk" && rp.id.startsWith("rpt_"), JSON.stringify(rp));
check("a report needs a kind and a note", typeof newReturnReport({ gearId: "cam", kind: "fire", note: "x" }) === "string" && typeof newReturnReport({ gearId: "cam", kind: "damage", note: " " }) === "string");
check("a report needs a valid item id", typeof newReturnReport({ gearId: "a/b", kind: "damage", note: "x" }) === "string");
check("repair is only on when asked", typeof rp === "object" && (newReturnReport({ gearId: "cam", kind: "other", note: "x", repair: "yes" }) as any).repair === false);
check("open reports leave out charged and dismissed ones", openReturnReports({ returnReports: [{ id: "a" }, { id: "b", chargeId: "c" }, { id: "d", dismissed: true }] }).map(r => r.id).join() === "a");
check("missing parts go on the item's history as a loss", incidentTypeFor("missing") === "loss" && incidentTypeFor("damage") === "damage" && incidentTypeFor("cleaning") === "other");

// ---- kiosk: the server check ----
if (process.env.FIRESTORE_EMULATOR_HOST) {
  const { dbAdmin } = await import("../server/firebaseAdmin");
  const ops = await import("../server/kiosk/ops");
  const today = new Date().toISOString().slice(0, 10);
  const ctx = { ownerUid: "rpOwner", terminalId: "T1" };
  await dbAdmin.collection("gearBookings").doc("rpb1").set({ gearId: "rpCam", ownerId: "rpOwner", clientName: "Jo", startDate: today, endDate: today, paymentStatus: "Pending Deposit" });
  await dbAdmin.collection("gearBookings").doc("rpb2").set({ gearId: "rpLens", ownerId: "rpOwner", clientName: "Ana", startDate: today, endDate: today, frilensa: { stage: "paid" } });
  await dbAdmin.collection("gearBookings").doc("rpb3").set({ gearId: "rpCam", ownerId: "someoneElse", clientName: "X", startDate: today, endDate: today, paymentStatus: "Pending Deposit" });
  const out = await ops.rentalCheck(ctx, { items: [{ id: "rpCam", name: "FX6" }, { id: "rpLens", name: "Lens" }, { id: "bad/id" } as any] });
  check("kiosk: warns for the owner's unpaid reservation only", out.warnings.length === 1 && out.warnings[0].bookingId === "rpb1", JSON.stringify(out));
  check("kiosk: another owner's booking for the same id never counts", !out.warnings.some(w => w.bookingId === "rpb3"));
  // problems reported at check-in, through the paired kiosk
  const lib = dbAdmin.collection("users").doc("rpOwner").collection("gearLibrary");
  await lib.doc("rpCam").set({ name: "FX6", status: "available" });
  await lib.doc("rpLens").set({ name: "Lens", status: "available" });
  const logged = await ops.logReturnReports(ctx, { holder: { name: "Jo" }, reports: [
    { gearId: "rpCam", kind: "damage", note: "Cracked LCD", repair: true },
    { gearId: "rpLens", kind: "cleaning", note: "Sand in the case" },
    { gearId: "notMine", kind: "damage", note: "x" },
  ] });
  check("kiosk reports: logged for the owner's items, linked to reservations", logged.logged === 2 && logged.linked === 2, JSON.stringify(logged));
  const inc = await lib.doc("rpCam").collection("incidents").get();
  const incData = inc.docs[0]?.data();
  check("kiosk reports: on the item's history, marked as from the kiosk", inc.size === 1 && incData?.type === "damage" && incData?.description === "Cracked LCD" && incData?.reportedBy === "Jo" && incData?.reportedVia === "kiosk" && incData?.severity === "high");
  check("kiosk reports: needs repair sets the item to maintenance; others stay available", (await lib.doc("rpCam").get()).data()?.status === "maintenance" && (await lib.doc("rpLens").get()).data()?.status === "available");
  const rb1 = (await dbAdmin.collection("gearBookings").doc("rpb1").get()).data()!;
  check("kiosk reports: on the reservation, with the history id and who reported it", rb1.returnReports?.length === 1 && rb1.returnReports[0].incidentId === inc.docs[0].id && rb1.returnReports[0].gearName === "FX6" && rb1.returnReports[0].reportedBy === "Jo");
  check("kiosk reports: another owner's reservation for the same id gets nothing", !(await dbAdmin.collection("gearBookings").doc("rpb3").get()).data()?.returnReports);
  let bad = false;
  try { await ops.logReturnReports(ctx, { reports: [{ gearId: "rpCam", kind: "damage", note: "" }] }); } catch (e: any) { bad = e.status === 400; }
  check("kiosk reports: a report without a note is refused", bad);
  check("kiosk reports: a custom inventory logs nothing", (await ops.logReturnReports(ctx, { source: "inventory", inventoryId: "x", reports: [{ gearId: "rpCam", kind: "damage", note: "x" }] })).logged === 0);
  check("kiosk: a custom inventory has no reservations", (await ops.rentalCheck(ctx, { source: "inventory", inventoryId: "x", items: [{ id: "rpCam" }] })).warnings.length === 0);
}

console.log(`\n${pass} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
