/**
 * Firestore rules for gear reservations (gearBookings): a renter's new reservation can't arrive already paid, free,
 * linked to Frilensa or carrying charges, because the check-out payment warning trusts those fields.
 * Needs the emulators started with firestore.rules loaded.
 */
import { initializeApp } from "firebase/app";
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword, signOut } from "firebase/auth";
import { getFirestore, connectFirestoreEmulator, doc, setDoc, getDoc, updateDoc } from "firebase/firestore";

let pass = 0, failed = 0;
const check = (name: string, cond: boolean) => { cond ? pass++ : failed++; console.log(`${cond ? "PASS" : "FAIL"}  ${name}`); };
const denied = async (p: Promise<unknown>) => { try { await p; return false; } catch (e: any) { return /permission|PERMISSION/.test(String(e?.code || e?.message)); } };

const [fh, fp] = process.env.FIRESTORE_EMULATOR_HOST!.split(":");
const app = initializeApp({ apiKey: "x", projectId: "packer-tools" });
const auth = getAuth(app); connectAuthEmulator(auth, `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`.replace("localhost", "127.0.0.1"), { disableWarnings: true });
const cfg = JSON.parse((await import("node:fs")).readFileSync("firebase-applet-config.json", "utf8"));
const fs = getFirestore(app, cfg.firestoreDatabaseId); connectFirestoreEmulator(fs, fh, Number(fp));

const owner = (await createUserWithEmailAndPassword(auth, "owner@gb.dev", "password123")).user.uid;
await signOut(auth);
await createUserWithEmailAndPassword(auth, "renter@gb.dev", "password123");
const base = { gearId: "cam", ownerId: owner, clientName: "Renter", clientEmail: "renter@gb.dev", startDate: "2026-12-10", endDate: "2026-12-12" };
const ref = (id: string) => doc(fs, "gearBookings", id);

await setDoc(ref("r1"), { ...base, paymentStatus: "Pending Deposit" });
check("a renter can request a reservation", true);
await setDoc(ref("r2"), { ...base, paymentStatus: "Awaiting owner confirmation" });
check("a marketplace request is allowed", true);
check("a renter can't create it already paid", await denied(setDoc(ref("r3"), { ...base, paymentStatus: "Deposit Paid" })));
check("a renter can't create it as free", await denied(setDoc(ref("r4"), { ...base, paymentStatus: "Free" })));
check("a renter can't create it with a Frilensa stage", await denied(setDoc(ref("r5"), { ...base, frilensa: { stage: "paid" } })));
check("a renter can't create it with a quote", await denied(setDoc(ref("r6"), { ...base, frilensaQuote: { number: "QT-1" } })));
check("a renter can't create it with charges", await denied(setDoc(ref("r7"), { ...base, charges: [] })));
check("a renter can't create it with charges invoices", await denied(setDoc(ref("r8"), { ...base, frilensaCharges: [] })));
check("a renter can't create it with return reports", await denied(setDoc(ref("r9"), { ...base, returnReports: [] })));
check("a renter can't mark it paid afterwards", await denied(updateDoc(ref("r1"), { paymentStatus: "Deposit Paid" })));

await signOut(auth);
const { signInWithEmailAndPassword } = await import("firebase/auth");
await signInWithEmailAndPassword(auth, "owner@gb.dev", "password123");
await setDoc(ref("o1"), { ...base, clientName: "Hold", paymentStatus: "Deposit Paid" });
await setDoc(ref("o2"), { ...base, clientName: "Hold", paymentStatus: "Free" });
check("the owner can create a paid or free hold", (await getDoc(ref("o1"))).exists() && (await getDoc(ref("o2"))).exists());
check("even the owner can't create one with Frilensa fields", await denied(setDoc(ref("o3"), { ...base, frilensa: { stage: "paid" } })));
await updateDoc(ref("r1"), { paymentStatus: "Deposit Paid", charges: [{ id: "chg_1", kind: "damage", amount: 50 }] });
check("the owner can mark a reservation paid and add charges", (await getDoc(ref("r1"))).data()?.charges?.length === 1);

console.log(`\n${pass} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
