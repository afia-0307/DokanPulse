import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Calculator,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Heart,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareWarning,
  Moon,
  Package,
  Plus,
  Printer,
  Search,
  Settings,
  Sun,
  User,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext.jsx';
import { useCurrency } from '../context/CurrencyContext.jsx';
import { useI18n } from '../context/I18nContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useData } from '../context/DataContext.jsx';
import { RoleBadge } from './Badges.jsx';

export function Layout() {
  const [expanded, setExpanded] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();
  const { theme, toggleTheme } = useTheme();
  const { currency, toggleCurrency } = useCurrency();
  const { lang, toggleLang, t } = useI18n();
  const { profile, role, can, isLiveSupabase, signOut } = useAuth();
  const {
    invoices,
    products,
    leads,
    messages,
    notifications,
    markAllNotificationsRead,
    toast,
    dismissToast,
  } = useData();

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const navGroups = [
    {
      label: t('groupCore'),
      items: [
        { to: '/', label: t('navDashboard'), icon: LayoutDashboard },
        { to: '/invoices', label: t('navInvoices'), icon: FileSpreadsheet },
        { to: '/inventory', label: t('navInventory'), icon: Package },
        { to: '/pricing', label: t('navPricing'), icon: Calculator },
        { to: '/leads', label: t('navLeads'), icon: Users },
        { to: '/complaints', label: t('navComplaints'), icon: MessageSquareWarning },
      ],
    },
    {
      label: t('groupInsights'),
      items: [
        { to: '/briefing', label: t('navBriefing'), icon: Printer },
        { to: '/team', label: t('navTeam'), icon: Zap },
        { to: '/favourites', label: t('navFavourites'), icon: Heart },
      ],
    },
    {
      label: t('groupSystem'),
      items: [
        { to: '/history', label: t('navHistory'), icon: History },
        { to: '/settings', label: t('navSettings'), icon: Settings },
        { to: '/profile', label: t('navProfile'), icon: User },
      ],
    },
  ];

  // Global quick search results across live data
  const q = searchQuery.trim().toLowerCase();
  const searchResults = q
    ? [
        ...invoices
          .filter((i) => !i.archived_at && `${i.invoice_number} ${i.customer_name}`.toLowerCase().includes(q))
          .slice(0, 3)
          .map((i) => ({ id: i.id, type: 'Invoice', label: `${i.invoice_number} — ${i.customer_name}`, to: '/invoices' })),
        ...products
          .filter((p) => !p.archived_at && `${p.sku} ${p.name} ${p.category}`.toLowerCase().includes(q))
          .slice(0, 3)
          .map((p) => ({ id: p.id, type: 'Product', label: `${p.name} (${p.sku})`, to: '/inventory' })),
        ...leads
          .filter((l) => !l.archived_at && `${l.name} ${l.interest_note}`.toLowerCase().includes(q))
          .slice(0, 3)
          .map((l) => ({ id: l.id, type: 'Lead', label: l.name, to: '/leads' })),
        ...messages
          .filter((m) => !m.archived_at && `${m.customer_label} ${m.message_text}`.toLowerCase().includes(q))
          .slice(0, 3)
          .map((m) => ({ id: m.id, type: 'Message', label: `${m.customer_label}: ${m.message_text.slice(0, 42)}`, to: '/complaints' })),
      ]
    : [];

  const allItems = navGroups.flatMap((g) => g.items);

  return (
    <div className="flex min-h-screen bg-canvas text-text-primary">
      {/* Dual-Rail Sidebar (Desktop) */}
      <aside className="no-print sticky top-0 z-30 hidden h-screen shrink-0 md:flex">
        {/* Compact Icon Rail */}
        <div className="flex w-[60px] flex-col items-center border-r border-border-subtle bg-rail py-3.5">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="mb-5 flex h-9 w-9 items-center justify-center rounded-xl bg-accent font-extrabold text-accent-ink shadow-sm"
            aria-label="DokanPulse Home"
          >
            DP
          </button>
          <div className="flex flex-1 flex-col items-center gap-1.5 overflow-y-auto">
            {allItems.slice(0, 8).map((item) => {
              const Icon = item.icon;
              const active = item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to);
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  title={item.label}
                  className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
                    active ? 'bg-accent-soft text-accent' : 'text-text-muted hover:bg-hover hover:text-text-primary'
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" />
                </NavLink>
              );
            })}
          </div>
          <div className="flex flex-col items-center gap-1.5 pt-2">
            <button
              type="button"
              onClick={() => setExpanded((e) => !e)}
              title={expanded ? 'Collapse drawer' : 'Expand drawer'}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle text-text-muted hover:bg-hover hover:text-text-primary"
              aria-label="Toggle sidebar drawer"
            >
              {expanded ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                signOut();
                navigate('/auth');
              }}
              title={t('navSignout')}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-text-muted hover:bg-rose-soft hover:text-rose-status"
              aria-label={t('navSignout')}
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Expandable Label Drawer */}
        {expanded && (
          <nav className="flex w-[212px] flex-col border-r border-border-subtle bg-surface px-3 py-4" aria-label="Primary navigation">
            <div className="mb-5 px-2">
              <div className="text-sm font-extrabold tracking-tight text-text-primary">{t('brand')}</div>
              <div className="mt-0.5 truncate text-[11px] text-text-muted">{t('storeTag')}</div>
            </div>
            <div className="flex-1 space-y-5 overflow-y-auto">
              {navGroups.map((group) => (
                <div key={group.label}>
                  <div className="mb-1.5 px-2 text-[10px] font-bold uppercase tracking-wider text-text-muted">
                    {group.label}
                  </div>
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          end={item.to === '/'}
                          className={({ isActive }) =>
                            `flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition ${
                              isActive
                                ? 'bg-accent-soft text-accent'
                                : 'text-text-secondary hover:bg-hover hover:text-text-primary'
                            }`
                          }
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </NavLink>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-3 rounded-xl border border-border-subtle bg-elevated p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-semibold text-text-primary">{profile?.full_name || 'Guest'}</span>
                <RoleBadge role={role} />
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-[10px] text-text-muted">
                <span className={`h-1.5 w-1.5 rounded-full ${isLiveSupabase ? 'bg-emerald-status' : 'bg-amber-status'}`} />
                <span>{isLiveSupabase ? t('liveSupabase') : t('demoMode')}</span>
              </div>
            </div>
          </nav>
        )}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <nav className="relative z-10 flex w-64 flex-col bg-surface p-4 shadow-pop">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <div className="text-base font-extrabold text-text-primary">{t('brand')}</div>
                <div className="text-xs text-text-muted">{t('storeTag')}</div>
              </div>
              <button type="button" onClick={() => setMobileOpen(false)} aria-label="Close navigation" className="rounded-lg p-1.5 text-text-muted hover:bg-hover">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto">
              {navGroups.map((group) => (
                <div key={group.label}>
                  <div className="mb-1 px-2 text-[10px] font-bold uppercase tracking-wider text-text-muted">{group.label}</div>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.to === '/'}
                        onClick={() => setMobileOpen(false)}
                        className={({ isActive }) =>
                          `flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium ${
                            isActive ? 'bg-accent-soft text-accent' : 'text-text-secondary hover:bg-hover'
                          }`
                        }
                      >
                        <Icon className="h-4 w-4" />
                        <span>{item.label}</span>
                      </NavLink>
                    );
                  })}
                </div>
              ))}
            </div>
          </nav>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header Controls */}
        <header className="no-print sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-border-subtle bg-surface/95 px-4 backdrop-blur md:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border-subtle text-text-secondary md:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="relative w-full max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('searchPlaceholder')}
                className="dp-input py-1.5 pl-9 pr-3 text-xs"
                aria-label="Global quick search"
              />
              {searchOpen && searchQuery.trim() && (
                <div className="absolute left-0 right-0 top-10 z-40 rounded-xl border border-border-subtle bg-surface p-1.5 shadow-pop">
                  {searchResults.length === 0 ? (
                    <div className="px-3 py-2 text-xs text-text-muted">No matches for &ldquo;{searchQuery}&rdquo;</div>
                  ) : (
                    searchResults.map((r) => (
                      <button
                        key={`${r.type}-${r.id}`}
                        type="button"
                        onMouseDown={() => {
                          navigate(r.to);
                          setSearchQuery('');
                          setSearchOpen(false);
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-hover"
                      >
                        <span className="truncate font-medium text-text-primary">{r.label}</span>
                        <span className="rounded bg-elevated px-1.5 py-0.5 text-[10px] font-semibold text-text-muted">{r.type}</span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* + Quick Add */}
            {can.editOps && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAddOpen((o) => !o)}
                  className="dp-btn-primary px-2.5 py-1.5 text-xs"
                  aria-label="Quick add menu"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t('quickAdd')}</span>
                </button>
                {addOpen && (
                  <div className="absolute right-0 top-10 z-40 w-44 rounded-xl border border-border-subtle bg-surface p-1.5 shadow-pop">
                    {[
                      { label: 'New Invoice', to: '/invoices?add=1' },
                      { label: 'New Product', to: '/inventory?add=1' },
                      { label: 'New Lead', to: '/leads?add=1' },
                      { label: 'Log Message', to: '/complaints?add=1' },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => {
                          setAddOpen(false);
                          navigate(opt.to);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-text-primary hover:bg-hover"
                      >
                        <Plus className="h-3 w-3 text-accent" />
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* BDT / USD Currency Switcher */}
            <button
              type="button"
              onClick={toggleCurrency}
              className="dp-btn-secondary px-2.5 py-1.5 text-xs font-bold tabular-nums"
              title="Switch currency display (1 USD = 120 BDT)"
              aria-label="Switch currency"
            >
              {currency === 'BDT' ? '৳ BDT' : '$ USD'}
            </button>

            {/* EN / বাংলা Toggle */}
            <button
              type="button"
              onClick={toggleLang}
              className="dp-btn-secondary px-2.5 py-1.5 text-xs font-bold"
              title="Toggle English / Bangla UI"
              aria-label="Toggle language"
            >
              {lang === 'en' ? 'বাংলা' : 'EN'}
            </button>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={() => toggleTheme(isLiveSupabase ? profile?.id : null)}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle bg-elevated text-text-secondary hover:border-border-strong hover:text-text-primary"
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-label="Toggle color theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle bg-elevated text-text-secondary hover:border-border-strong hover:text-text-primary"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-status px-1 text-[9px] font-bold text-text-inverse tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 top-10 z-40 w-80 rounded-xl border border-border-subtle bg-surface p-2 shadow-pop">
                  <div className="flex items-center justify-between border-b border-border-subtle px-2 pb-2">
                    <span className="text-xs font-bold text-text-primary">Notifications</span>
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="text-[11px] font-semibold text-accent hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="mt-1 max-h-72 space-y-1 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <div className="px-2 py-4 text-center text-xs text-text-muted">All caught up!</div>
                    ) : (
                      notifications.slice(0, 8).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            if (n.link_route) navigate(n.link_route);
                          }}
                          className={`block w-full rounded-lg px-2.5 py-2 text-left transition hover:bg-hover ${
                            n.is_read ? 'opacity-65' : 'bg-elevated'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-text-primary">{n.title}</span>
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${
                                n.severity === 'critical'
                                  ? 'bg-rose-status'
                                  : n.severity === 'warning'
                                    ? 'bg-amber-status'
                                    : 'bg-accent'
                              }`}
                            />
                          </div>
                          <p className="mt-0.5 text-[11px] text-text-secondary">{n.body}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Read-only banner for viewer role */}
        {role === 'viewer' && (
          <div className="no-print border-b border-amber-border bg-amber-soft px-4 py-1.5 text-center text-xs font-medium text-amber-status">
            {t('readOnlyBadge')} — Signed in as <strong>viewer</strong>. Mutations, CSV exports, and role changes are restricted.
          </div>
        )}

        <main className="print-only-full mx-auto w-full max-w-[1440px] flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>

      {/* Live Toast Notification */}
      {toast && (
        <div
          className="no-print fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-3 rounded-xl border border-border-strong bg-surface px-4 py-3 text-xs font-medium text-text-primary shadow-pop animate-modal"
          role="status"
        >
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${
              toast.type === 'error'
                ? 'bg-rose-status'
                : toast.type === 'success'
                  ? 'bg-emerald-status'
                  : toast.type === 'warning'
                    ? 'bg-amber-status'
                    : 'bg-accent'
            }`}
          />
          <span className="flex-1">{toast.message}</span>
          <button type="button" onClick={dismissToast} aria-label="Dismiss notification" className="text-text-muted hover:text-text-primary">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
