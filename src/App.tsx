import SignInModalHost from './components/auth/SignInModal';
import VerifyEmailBanner from './components/auth/VerifyEmailBanner';
import { HashRouter as Router } from 'react-router-dom';
import { Toaster } from 'sonner';
import { PayPalScriptProvider } from '@paypal/react-paypal-js';
import ErrorBoundary from './components/ErrorBoundary';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, getDefaultAdminSettings } from './providers/AuthProvider';
import { PlanProvider } from './providers/PlanProvider';
import { AppLayout } from './layout/AppLayout';
import { AnimatedRoutes } from './app/routes';
import FrilensaGearWatcher from './components/FrilensaGearWatcher';

export { getDefaultAdminSettings };

export default function App() {
  // Handle direct non-hash URLs when using HashRouter (e.g., direct /gear/:id or /p/:id links)
  if (typeof window !== 'undefined' && !window.location.hash && window.location.pathname !== '/' && !window.location.pathname.startsWith('/api')) {
    window.location.replace(`${window.location.origin}/#${window.location.pathname}${window.location.search}`);
  }

  const paypalOptions = {
    clientId: import.meta.env.VITE_PAYPAL_CLIENT_ID || "test",
    currency: "USD",
    intent: "capture"
  };

  return (
    <ErrorBoundary>
      <PayPalScriptProvider options={paypalOptions}>
        <Toaster position="bottom-right" richColors />
        <SignInModalHost />
        <VerifyEmailBanner />
        <FrilensaGearWatcher />
        <ThemeProvider>
          <AuthProvider>
            <PlanProvider>
              <Router>
                <AppLayout>
                  <AnimatedRoutes />
                </AppLayout>
              </Router>
            </PlanProvider>
          </AuthProvider>
        </ThemeProvider>
      </PayPalScriptProvider>
    </ErrorBoundary>
  );
}

