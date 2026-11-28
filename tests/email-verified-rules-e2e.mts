/**
 * Email/password signups are unverified until the link is clicked, so anything granted by matching
 * request.auth.token.email (beta invites, org invitations, bookings, inventory collaborators) must
 * also require email_verified — otherwise anyone could register someone else's address and claim it.
 */
import { initializeApp } from "firebase/app";
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword } from "firebase/auth";
import { getFirestore, connectFirestoreEmulator, doc, getDoc } from "firebase/firestore";
import { admin, dbAdmin } from "../server/firebaseAdmin";

let pass = 0, failed = 0;
const check = (name: string, cond: boolean) => { cond ? pass++ : failed++; console.log(`${cond ? "PASS" : "FAIL"}  ${name}`); };
const denied = async (p: Promise<unknown>) => { try { await p; return false; } catch (e: any) { return /permission|PERMISSION/.test(String(e?.code || e?.message)); } };
const allowed = async (p: Promise<unknown>) => { try { await p; return true; } catch { return false; } };

const app = initializeApp({ apiKey: "x", projectId: "packer-tools" });
const auth = getAuth(app);
connectAuthEmulator(auth, `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`.replace("localhost", "127.0.0.1"), { disableWarnings: true });
const cfg = JSON.parse((await import("node:fs")).readFileSync("firebase-applet-config.json", "utf8"));
const [fh, fp] = process.env.FIRESTORE_EMULATOR_HOST!.split(":");
const fs = getFirestore(app, cfg.firestoreDatabaseId);
connectFirestoreEmulator(fs, fh, Number(fp));

const EMAIL = "claimer@verify.dev";
const cred = await createUserWithEmailAndPassword(auth, EMAIL, "password123");
const uid = cred.user.uid;
await dbAdmin.collection("users").doc(uid).set({ uid, email: EMAIL, plan: "free" });

await dbAdmin.collection("betaInvitations").doc(EMAIL).set({ email: EMAIL });
await dbAdmin.collection("invitations").doc("inv-org").set({ email: EMAIL, invitedBy: "someoneElse", status: "pending" });
await dbAdmin.collection("gearBookings").doc("bk1").set({ ownerId: "someoneElse", clientEmail: EMAIL, gearId: "g1" });
await dbAdmin.collection("inventories").doc("inv-shared").set({ ownerId: "someoneElse", name: "Shared", collaboratorEmails: [EMAIL], collaborators: [{ email: EMAIL, role: "viewer" }] });

const reads = {
  beta: () => getDoc(doc(fs, "betaInvitations", EMAIL)),
  invite: () => getDoc(doc(fs, "invitations", "inv-org")),
  booking: () => getDoc(doc(fs, "gearBookings", "bk1")),
  inventory: () => getDoc(doc(fs, "inventories", "inv-shared")),
};

check("claimed-but-unverified email cannot read the beta invitation", await denied(reads.beta()));
check("unverified email cannot read an org invitation addressed to it", await denied(reads.invite()));
check("unverified email cannot read bookings made under that address", await denied(reads.booking()));
check("unverified email cannot read an inventory shared with that address", await denied(reads.inventory()));

await admin.auth().updateUser(uid, { emailVerified: true });
await cred.user.getIdToken(true);

check("verified email can read its beta invitation", await allowed(reads.beta()));
check("verified email can read its org invitation", await allowed(reads.invite()));
check("verified email can read its bookings", await allowed(reads.booking()));
check("verified email can read the inventory shared with it", await allowed(reads.inventory()));

console.log(`\n${pass} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
