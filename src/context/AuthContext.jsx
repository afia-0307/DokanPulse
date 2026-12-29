import { createContext, useContext, useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../api/supabaseClient.js';

const AuthContext = createContext(null);
const DEMO_ROLE_KEY = 'dokanpulse_demo_role';
const VALID_ROLES = ['admin', 'manager', 'staff', 'viewer'];

const DEMO_USERS = {
  admin: { id: 'demo-admin', email: 'owner@meghnacraft.example.test', full_name: 'Nusrat Rahman', role: 'admin', is_active: true },
  manager: { id: 'demo-manager', email: 'manager@meghnacraft.example.test', full_name: 'Rafiq Hasan', role: 'manager', is_active: true },
  staff: { id: 'demo-staff', email: 'staff@meghnacraft.example.test', full_name: 'Farhana Akter', role: 'staff', is_active: true },
  viewer: { id: 'demo-viewer', email: 'viewer@meghnacraft.example.test', full_name: 'Imran Chowdhury', role: 'viewer', is_active: true },
};

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(() => {
    if (isSupabaseConfigured) return null;
    const savedRole = localStorage.getItem(DEMO_ROLE_KEY);
    return DEMO_USERS[VALID_ROLES.includes(savedRole) ? savedRole : 'admin'];
  });
  const [authError, setAuthError] = useState(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);

  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;

    let mounted = true;
    const fetchProfile = async (userId) => {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).single();
      if (!mounted) return;
      if (error || !data || !VALID_ROLES.includes(data.role) || !data.is_active) {
        // Default deny: missing or invalid role never grants admin
        setProfile(null);
        setAuthError('Your account is missing an active role profile. Contact your administrator.');
      } else {
        setProfile(data);
        setAuthError(null);
      }
      setLoading(false);
    };

    supabase.auth.getSession().then(({ data: { session: s } }) => {
      if (!mounted) return;
      setSession(s);
      if (s?.user) fetchProfile(s.user.id);
      else setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      if (s?.user) {
        setLoading(true);
        fetchProfile(s.user.id);
      } else {
        setProfile(null);
        setAuthError(null);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      listener?.subscription?.unsubscribe();
    };
  }, []);

  const signInWithPassword = async (email, password) => {
    if (!isSupabaseConfigured) {
      const fallback = DEMO_USERS.admin;
      setProfile(fallback);
      setAuthError(null);
      return { error: null };
    }
    setAuthError(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error };
  };

  const signUp = async (email, password, fullName) => {
    if (!isSupabaseConfigured) return { error: null };
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    });
    return { error };
  };

  const signOut = async () => {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    } else {
      setProfile(null);
    }
  };

  const switchDemoRole = (role) => {
    if (isSupabaseConfigured || !VALID_ROLES.includes(role)) return;
    localStorage.setItem(DEMO_ROLE_KEY, role);
    setProfile(DEMO_USERS[role]);
    setAuthError(null);
  };

  const role = profile && VALID_ROLES.includes(profile.role) ? profile.role : null;

  const can = {
    editOps: role === 'admin' || role === 'manager' || role === 'staff',
    manage: role === 'admin' || role === 'manager',
    admin: role === 'admin',
    exportCsv: role === 'admin' || role === 'manager',
    resolveCritical: role === 'admin' || role === 'manager',
    viewAudit: role === 'admin' || role === 'manager',
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        profile,
        role,
        can,
        loading,
        authError,
        isLiveSupabase: isSupabaseConfigured,
        signInWithPassword,
        signUp,
        signOut,
        switchDemoRole,
        demoUsers: DEMO_USERS,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
