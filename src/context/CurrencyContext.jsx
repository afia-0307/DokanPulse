import { createContext, useContext, useState } from 'react';

const CurrencyContext = createContext(null);
const STORAGE_KEY = 'dokanpulse_currency';

export function CurrencyProvider({ children }) {
  const [currency, setCurrencyState] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === 'USD' ? 'USD' : 'BDT';
  });
  const [usdRate, setUsdRate] = useState(() => {
    const envRate = Number(import.meta.env.VITE_DEFAULT_USD_RATE);
    return Number.isFinite(envRate) && envRate > 0 ? envRate : 120;
  });

  const setCurrency = (next) => {
    const valid = next === 'USD' ? 'USD' : 'BDT';
    setCurrencyState(valid);
    localStorage.setItem(STORAGE_KEY, valid);
  };

  const toggleCurrency = () => setCurrency(currency === 'BDT' ? 'USD' : 'BDT');

  const formatMoney = (bdtAmount, { signed = false, compact = false } = {}) => {
    const raw = Number(bdtAmount || 0);
    const val = currency === 'USD' ? raw / usdRate : raw;
    const abs = Math.abs(val);
    const symbol = currency === 'USD' ? '$' : '৳';
    const prefix = raw < 0 ? '−' : signed && raw > 0 ? '+' : '';

    if (compact && abs >= 1000) {
      return `${prefix}${symbol}${(abs / 1000).toFixed(1)}k`;
    }

    const formatted = abs.toLocaleString('en-US', {
      minimumFractionDigits: currency === 'USD' ? 2 : Number.isInteger(abs) ? 0 : 2,
      maximumFractionDigits: 2,
    });
    return `${prefix}${symbol}${formatted}`;
  };

  return (
    <CurrencyContext.Provider value={{ currency, setCurrency, toggleCurrency, usdRate, setUsdRate, formatMoney }}>
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency() {
  const ctx = useContext(CurrencyContext);
  if (!ctx) throw new Error('useCurrency must be used within CurrencyProvider');
  return ctx;
}
