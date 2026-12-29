import { createContext, useContext, useState } from 'react';

const I18nContext = createContext(null);
const STORAGE_KEY = 'dokanpulse_lang';

const DICT = {
  en: {
    brand: 'DokanPulse',
    storeTag: 'Meghna Craft & Supply',
    searchPlaceholder: 'Search invoices, products, leads...',
    quickAdd: 'Add',
    demoMode: 'Demo Mode',
    liveSupabase: 'Supabase Live',
    navDashboard: 'Dashboard',
    navInvoices: 'Cash Flow & Invoices',
    navInventory: 'Inventory & Reorder',
    navPricing: 'Pricing & Break-Even',
    navLeads: 'Leads & Follow-Up',
    navComplaints: 'Complaint Desk',
    navBriefing: 'Daily Briefing',
    navTeam: 'Team & Leaderboard',
    navFavourites: 'Favourites',
    navHistory: 'Audit History',
    navSettings: 'Settings',
    navProfile: 'Profile',
    navSignout: 'Sign Out',
    healthScore: 'Business Health Score',
    doThisToday: 'Do This Today',
    totalOwed: 'Total Owed',
    overdueAmount: 'Overdue Amount',
    totalPaid: 'Total Paid',
    cashRunway: 'Monthly Cash Runway',
    shortfall: 'Cash Shortfall',
    healthyStock: 'Healthy',
    needsReorder: 'Needs Reorder',
    outOfStock: 'Out of Stock',
    exportCsv: 'Export CSV',
    printBriefing: 'Print A4 Briefing',
    readOnlyBadge: 'View-only mode',
    groupCore: 'Operations',
    groupInsights: 'Briefing & People',
    groupSystem: 'System',
  },
  bn: {
    brand: 'দোকানপালস',
    storeTag: 'মেঘনা ক্রাফট অ্যান্ড সাপ্লাই',
    searchPlaceholder: 'ইনভয়েস, পণ্য, লিড খুঁজুন...',
    quickAdd: 'যোগ করুন',
    demoMode: 'ডেমো মোড',
    liveSupabase: 'সুপাবেজ লাইভ',
    navDashboard: 'ড্যাশবোর্ড',
    navInvoices: 'ক্যাশ ফ্লো ও ইনভয়েস',
    navInventory: 'ইনভেন্টরি ও রি-অর্ডার',
    navPricing: 'প্রাইসিং ও ব্রেক-ইভেন',
    navLeads: 'লিড ও ফলো-আপ',
    navComplaints: 'অভিযোগ ডেস্ক',
    navBriefing: 'দৈনিক ব্রিফিং',
    navTeam: 'টিম ও লিডারবোর্ড',
    navFavourites: 'পছন্দের তালিকা',
    navHistory: 'অডিট লগ',
    navSettings: 'সেটিংস',
    navProfile: 'প্রোফাইল',
    navSignout: 'সাইন আউট',
    healthScore: 'ব্যবসার হেলথ স্কোর',
    doThisToday: 'আজই যা করবেন',
    totalOwed: 'মোট পাওনা',
    overdueAmount: 'মেয়াদোত্তীর্ণ বকেয়া',
    totalPaid: 'মোট পরিশোধিত',
    cashRunway: 'মাসিক ক্যাশ রানওয়ে',
    shortfall: 'নগদ ঘাটতি',
    healthyStock: 'পর্যাপ্ত স্টক',
    needsReorder: 'রি-অর্ডার দরকার',
    outOfStock: 'স্টক শেষ',
    exportCsv: 'CSV ডাউনলোড',
    printBriefing: 'A4 ব্রিফিং প্রিন্ট',
    readOnlyBadge: 'শুধু দেখার অনুমতি',
    groupCore: 'অপারেশনস',
    groupInsights: 'ব্রিফিং ও টিম',
    groupSystem: 'সিস্টেম',
  },
};

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === 'bn' ? 'bn' : 'en';
  });

  const setLang = (next) => {
    const valid = next === 'bn' ? 'bn' : 'en';
    setLangState(valid);
    localStorage.setItem(STORAGE_KEY, valid);
  };

  const toggleLang = () => setLang(lang === 'en' ? 'bn' : 'en');
  const t = (key) => DICT[lang]?.[key] ?? DICT.en[key] ?? key;

  return (
    <I18nContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}
