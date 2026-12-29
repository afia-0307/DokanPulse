import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertOctagon, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { RoleBadge } from '../components/Badges.jsx';

export function Auth() {
  const navigate = useNavigate();
  const { isLiveSupabase, signInWithPassword, signUp, switchDemoRole, demoUsers, authError } = useAuth();
  const [mode, setMode] = useState('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    if (mode === 'signin') {
      const { error } = await signInWithPassword(email, password);
      if (error) setErr(error.message);
      else navigate('/');
    } else {
      const { error } = await signUp(email, password, fullName);
      if (error) setErr(error.message);
      else setMsg('Account created! Default role is viewer (least privilege). Ask an admin to upgrade your role if needed.');
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas p-4">
      <div className="dp-card w-full max-w-md space-y-5 p-6 shadow-pop">
        <div className="text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-accent font-extrabold text-accent-ink">
            DP
          </div>
          <h1 className="mt-3 text-xl font-extrabold tracking-tight text-text-primary">DokanPulse</h1>
          <p className="mt-0.5 text-xs text-text-secondary">
            Meghna Craft &amp; Supply · SME Operations Command Center
          </p>
        </div>

        {authError && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-border bg-rose-soft p-3 text-xs text-rose-status">
            <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{authError}</span>
          </div>
        )}

        {isLiveSupabase ? (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'signup' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-text-secondary">Full Name</label>
                <input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="dp-input" />
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Email</label>
              <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="dp-input" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Password</label>
              <input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="dp-input" />
            </div>
            {err && <p className="text-xs text-rose-status">{err}</p>}
            {msg && <p className="text-xs text-emerald-status">{msg}</p>}
            <button type="submit" className="dp-btn-primary w-full">
              {mode === 'signin' ? 'Sign In' : 'Create Account'}
            </button>
            <button
              type="button"
              onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}
              className="w-full text-center text-xs font-semibold text-accent hover:underline"
            >
              {mode === 'signin' ? 'Need an account? Sign up (defaults to viewer)' : 'Already have an account? Sign in'}
            </button>
          </form>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-2 rounded-xl border border-accent/30 bg-accent-soft px-3 py-2 text-xs text-accent">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>Offline Demo Mode active. Pick a role to enter instantly:</span>
            </div>
            <div className="space-y-2">
              {Object.entries(demoUsers).map(([key, u]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    switchDemoRole(key);
                    navigate('/');
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-border-subtle bg-elevated px-3.5 py-2.5 text-left transition hover:border-accent"
                >
                  <div>
                    <div className="text-xs font-bold text-text-primary">{u.full_name}</div>
                    <div className="text-[11px] text-text-muted">{u.email}</div>
                  </div>
                  <RoleBadge role={key} />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
