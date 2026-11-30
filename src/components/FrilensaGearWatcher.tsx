import { useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { frilensaStatus, sendFrilensaGearChanges } from '../lib/frilensa';

/**
 * Keeps Frilensa's copy of the gear in step while the app is open: when gear is added, edited or deleted anywhere in
 * the app, the change is sent a few seconds later (several changes go together). It does nothing unless the user has
 * connected Frilensa with draft access, and never shows an error: "Send gear to Frilensa" in Profile does the full sync.
 */
const DELAY_MS = 4000;

export default function FrilensaGearWatcher() {
  useEffect(() => {
    let stopSnapshot: (() => void) | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const upserts = new Set<string>();
    const removes = new Set<string>();
    let uid = '';

    const flush = async () => {
      timer = null;
      const u = [...upserts].slice(0, 50), r = [...removes].slice(0, 50);
      u.forEach(x => upserts.delete(x)); r.forEach(x => removes.delete(x));
      if (!u.length && !r.length) return;
      try { await sendFrilensaGearChanges(u, r); } catch (e) { console.warn('[Frilensa] gear change not sent', e); }
      if (upserts.size || removes.size) timer = setTimeout(flush, DELAY_MS);
    };

    const watch = async (user: string) => {
      stopSnapshot?.(); stopSnapshot = null;
      let connected = false;
      try { const s = await frilensaStatus(); connected = s.connected && !!s.canCreateDrafts; } catch { connected = false; }
      if (!connected || uid !== user) return;
      let first = true;
      stopSnapshot = onSnapshot(collection(db, 'users', user, 'gearLibrary'), snap => {
        if (first) { first = false; return; } // what was already there is the full sync's job
        snap.docChanges().forEach(c => {
          if (c.type === 'removed') { upserts.delete(c.doc.id); removes.add(c.doc.id); }
          else { removes.delete(c.doc.id); upserts.add(c.doc.id); }
        });
        if (!timer) timer = setTimeout(flush, DELAY_MS);
      }, () => { /* no access: nothing to watch */ });
    };

    const unsubAuth = onAuthStateChanged(auth, u => {
      uid = u?.uid || '';
      stopSnapshot?.(); stopSnapshot = null;
      if (u) watch(u.uid);
    });
    // Connecting happens on another page load, so look again when the tab comes back to the front.
    const onVisible = () => { if (document.visibilityState === 'visible' && uid && !stopSnapshot) watch(uid); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { unsubAuth(); stopSnapshot?.(); if (timer) clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, []);
  return null;
}
