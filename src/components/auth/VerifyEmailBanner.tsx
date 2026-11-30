import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { toast } from 'sonner';
import { auth, resendVerification, authErrorMessage } from '../../firebase';

const DISMISS_KEY = 'packer_verify_banner_dismissed';

export default function VerifyEmailBanner() {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [dismissed, setDismissed] = useState(() => {
    try { return sessionStorage.getItem(DISMISS_KEY) === '1'; } catch { return false; }
  });
  const [sent, setSent] = useState(false);

  useEffect(() => onAuthStateChanged(auth, setUser), []);

  const needsVerify = !!user && !user.emailVerified && user.providerData.some((p) => p.providerId === 'password');
  if (!needsVerify || dismissed) return null;

  const dismiss = () => {
    try { sessionStorage.setItem(DISMISS_KEY, '1'); } catch { /* ignore */ }
    setDismissed(true);
  };

  const resend = async () => {
    try {
      await resendVerification();
      setSent(true);
      toast.success('Verification link sent.');
    } catch (e) {
      toast.error(authErrorMessage(e));
    }
  };

  return (
    <div
      role="status"
      className="mk"
      style={{ position: 'fixed', left: '1rem', bottom: '1rem', zIndex: 900, maxWidth: '22rem', background: '#fff', border: '2px solid var(--ink)', borderRadius: 4, boxShadow: '4px 4px 0 var(--ink)', padding: '.875rem 1rem', display: 'grid', gap: '.5rem', fontSize: '.875rem' }}
    >
      <span>Verify <strong>{user!.email}</strong> to claim invitations and shared items sent to this address.</span>
      <div style={{ display: 'flex', gap: '.5rem' }}>
        <button type="button" className="mk__btn" style={{ minHeight: '2rem', padding: '.25rem .75rem', fontSize: '.75rem' }} onClick={resend} disabled={sent}>
          {sent ? 'Link sent' : 'Resend link'}
        </button>
        <button type="button" className="mk__btn" style={{ minHeight: '2rem', padding: '.25rem .75rem', fontSize: '.75rem' }} onClick={dismiss}>
          Dismiss
        </button>
      </div>
    </div>
  );
}
