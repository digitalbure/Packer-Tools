import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { auth, signInWithGoogle, signInWithEmail, registerWithEmail, sendPasswordReset, resendVerification, authErrorMessage } from '../../firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { useLandingFonts } from '../landing/useLandingFonts';
import PackerLogo from '../PackerLogo';
import { SIGN_IN_EVENT } from './openSignIn';
import '../../booking/booking.css';
import '../../marketplace/brand.css';

type View = 'signin' | 'register' | 'reset' | 'verify' | 'reset-sent';

export default function SignInModalHost() {
  useLandingFonts();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [resent, setResent] = useState(false);
  const holdOpen = useRef(false);

  useEffect(() => {
    const onOpen = (e: Event) => {
      const tab = (e as CustomEvent).detail?.tab === 'register' ? 'register' : 'signin';
      setView(tab);
      setError('');
      setOpen(true);
    };
    window.addEventListener(SIGN_IN_EVENT, onOpen);
    return () => window.removeEventListener(SIGN_IN_EVENT, onOpen);
  }, []);

  // Close once signed in, except on the "check your inbox" screen shown right after registering.
  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      if (u && !holdOpen.current) setOpen(false);
    });
  }, []);

  if (!open) return null;

  const close = () => { holdOpen.current = false; setOpen(false); setPassword(''); setError(''); setResent(false); };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try { await fn(); } catch (e: any) { setError(authErrorMessage(e)); } finally { setBusy(false); }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (view === 'signin') run(async () => { await signInWithEmail(email, password); close(); });
    else if (view === 'register') {
      if (password.length < 8) { setError(authErrorMessage({ code: 'auth/weak-password' })); return; }
      run(async () => { holdOpen.current = true; try { await registerWithEmail(email, password, name); } catch (err) { holdOpen.current = false; throw err; } setView('verify'); });
    } else if (view === 'reset') run(async () => { await sendPasswordReset(email); setView('reset-sent'); });
  };

  const title = view === 'register' ? 'Create your account'
    : view === 'reset' ? 'Reset your password'
    : view === 'verify' ? 'Check your inbox'
    : view === 'reset-sent' ? 'Reset link sent'
    : 'Sign in';

  return (
    <div>
      <div className="mk-modal__backdrop" onClick={close} />
      <div className="mk-modal__wrap">
        <div className="mk-modal__panel mk" role="dialog" aria-modal="true" aria-label={title} style={{ maxWidth: '26rem' }}>
          <div className="mk-modal__head">
            <div style={{ display: 'flex', alignItems: 'center', gap: '.625rem' }}>
              <PackerLogo variant="symbol-only" size={28} />
              <h3 className="mk-modal__title" style={{ margin: 0 }}>{title}</h3>
            </div>
            <button type="button" className="mk-modal__close" onClick={close} aria-label="Close"><X size={14} /></button>
          </div>

          <div className="mk-modal__body">
            {view === 'verify' && (
              <div style={{ display: 'grid', gap: '1rem' }}>
                <p className="mk__lede" style={{ margin: 0 }}>
                  We sent a verification link to <strong>{email}</strong>. You can use Packer Tools now; verifying unlocks invitations and shared items sent to this address.
                </p>
                <div style={{ display: 'flex', gap: '.75rem', flexWrap: 'wrap' }}>
                  <button type="button" className="mk__btn mk__btn--primary" onClick={close}>Continue</button>
                  <button
                    type="button"
                    className="mk__btn"
                    disabled={busy || resent}
                    onClick={() => run(async () => { await resendVerification(); setResent(true); })}
                  >
                    {resent ? 'Link sent again' : 'Resend link'}
                  </button>
                </div>
                {error && <p role="alert" style={{ color: 'var(--bad)', margin: 0, fontSize: '.875rem' }}>{error}</p>}
              </div>
            )}

            {view === 'reset-sent' && (
              <div style={{ display: 'grid', gap: '1rem' }}>
                <p className="mk__lede" style={{ margin: 0 }}>If an account exists for <strong>{email}</strong>, a reset link is on its way.</p>
                <button type="button" className="mk__btn" onClick={() => { setView('signin'); setError(''); }}>Back to sign in</button>
              </div>
            )}

            {(view === 'signin' || view === 'register' || view === 'reset') && (
              <>
                {view !== 'reset' && (
                  <>
                    <button
                      type="button"
                      className="mk__btn"
                      disabled={busy}
                      onClick={() => { setError(''); signInWithGoogle().then((r) => { if (r) close(); }).catch(() => undefined); }}
                    >
                      Continue with Google
                    </button>
                    <div className="mk__footer-note">or use your email</div>
                  </>
                )}

                <form onSubmit={submit} style={{ display: 'grid', gap: '.875rem' }} noValidate>
                  {view === 'register' && (
                    <div className="bk__field">
                      <label className="bk__label" htmlFor="auth-name">Name</label>
                      <input id="auth-name" className="bk__input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
                    </div>
                  )}
                  <div className="bk__field">
                    <label className="bk__label" htmlFor="auth-email">Email</label>
                    <input id="auth-email" className="bk__input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!error} />
                  </div>
                  {view !== 'reset' && (
                    <div className="bk__field">
                      <label className="bk__label" htmlFor="auth-password">Password</label>
                      <input
                        id="auth-password"
                        className="bk__input"
                        type="password"
                        autoComplete={view === 'register' ? 'new-password' : 'current-password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        aria-invalid={!!error}
                      />
                      {view === 'register' && <span className="mk__label" style={{ textTransform: 'none' }}>At least 8 characters.</span>}
                    </div>
                  )}

                  {error && <p role="alert" style={{ color: 'var(--bad)', margin: 0, fontSize: '.875rem' }}>{error}</p>}

                  <button type="submit" className="mk__btn mk__btn--primary" disabled={busy || !email || (view !== 'reset' && !password)}>
                    {view === 'register' ? 'Create account' : view === 'reset' ? 'Send reset link' : 'Sign in'}
                  </button>
                </form>

                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '.5rem' }}>
                  {view === 'signin' && (
                    <>
                      <button type="button" className="mk__label" style={{ background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline', textTransform: 'none' }} onClick={() => { setView('register'); setError(''); }}>
                        Create an account
                      </button>
                      <button type="button" className="mk__label" style={{ background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline', textTransform: 'none' }} onClick={() => { setView('reset'); setError(''); }}>
                        Forgot password
                      </button>
                    </>
                  )}
                  {view !== 'signin' && (
                    <button type="button" className="mk__label" style={{ background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline', textTransform: 'none' }} onClick={() => { setView('signin'); setError(''); }}>
                      Back to sign in
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
