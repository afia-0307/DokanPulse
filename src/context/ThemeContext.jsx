import { createContext, useContext, useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../api/supabaseClient.js';

const ThemeContext = createContext(null);
const STORAGE_KEY = 'dokanpulse_theme';

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === 'light' ? 'light' : 'dark';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(STORAGE_KEY, theme);
  }, [theme]);

  const setTheme = async (next, userId = null) => {
    const valid = next === 'light' ? 'light' : 'dark';
    setThemeState(valid);
    if (isSupabaseConfigured && userId) {
      await supabase.from('profiles').update({ theme_pref: valid }).eq('id', userId);
    }
  };

  const toggleTheme = (userId = null) => {
    setTheme(theme === 'dark' ? 'light' : 'dark', userId);
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
