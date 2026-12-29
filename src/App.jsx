import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { CurrencyProvider } from './context/CurrencyContext.jsx';
import { I18nProvider } from './context/I18nContext.jsx';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { DataProvider } from './context/DataContext.jsx';
import { Layout } from './components/Layout.jsx';
import { Overview } from './pages/Overview.jsx';
import { Invoices } from './pages/Invoices.jsx';
import { Inventory } from './pages/Inventory.jsx';
import { Pricing } from './pages/Pricing.jsx';
import { Leads } from './pages/Leads.jsx';
import { Complaints } from './pages/Complaints.jsx';
import { Briefing } from './pages/Briefing.jsx';
import { Team } from './pages/Team.jsx';
import { Favourites } from './pages/Favourites.jsx';
import { History } from './pages/History.jsx';
import { Settings } from './pages/Settings.jsx';
import { Profile } from './pages/Profile.jsx';
import { Auth } from './pages/Auth.jsx';

function ProtectedShell() {
  const { role, loading, authError } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-sm text-text-secondary">
        Loading DokanPulse...
      </div>
    );
  }
  if (!role || authError) {
    return <Auth />;
  }
  return <Layout />;
}

export default function App() {
  return (
    <ThemeProvider>
      <CurrencyProvider>
        <I18nProvider>
          <AuthProvider>
            <DataProvider>
              <BrowserRouter>
                <Routes>
                  <Route path="/auth" element={<Auth />} />
                  <Route element={<ProtectedShell />}>
                    <Route path="/" element={<Overview />} />
                    <Route path="/invoices" element={<Invoices />} />
                    <Route path="/inventory" element={<Inventory />} />
                    <Route path="/pricing" element={<Pricing />} />
                    <Route path="/leads" element={<Leads />} />
                    <Route path="/complaints" element={<Complaints />} />
                    <Route path="/briefing" element={<Briefing />} />
                    <Route path="/team" element={<Team />} />
                    <Route path="/favourites" element={<Favourites />} />
                    <Route path="/history" element={<History />} />
                    <Route path="/settings" element={<Settings />} />
                    <Route path="/profile" element={<Profile />} />
                  </Route>
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </BrowserRouter>
            </DataProvider>
          </AuthProvider>
        </I18nProvider>
      </CurrencyProvider>
    </ThemeProvider>
  );
}
