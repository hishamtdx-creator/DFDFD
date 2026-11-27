import React, { useState } from 'react';
import { Lock, Mail, User as UserIcon, X, KeyRound, ShieldCheck, LogIn } from 'lucide-react';
import {
  formatAuthError,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
  validateUsernameFormat,
} from '../firebase/firebase';

export type AuthTab = 'login' | 'signup' | 'reset';

interface AuthModalProps {
  open: boolean;
  initialTab?: AuthTab;
  contextNotice?: string | null;
  onClose: () => void;
  onAuthenticated: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  initialTab = 'login',
  contextNotice,
  onClose,
  onAuthenticated,
}) => {
  const [tab, setTab] = useState<AuthTab>(initialTab);
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!open) return null;

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setError(null);
    setSuccessMsg(null);
  };

  const handleGoogle = async () => {
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await signInWithGoogle(rememberMe);
      onAuthenticated();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }

    if (tab === 'reset') {
      setSubmitting(true);
      try {
        await sendPasswordReset(trimmedEmail);
        setSuccessMsg('Password reset link sent! Check your email inbox (and spam folder).');
      } catch (err) {
        setError(formatAuthError(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (tab === 'signup') {
      const uErr = validateUsernameFormat(username);
      if (uErr) {
        setError(uErr);
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      setSubmitting(true);
      try {
        await signUpWithEmail({
          email: trimmedEmail,
          password,
          username: username.trim(),
          rememberMe,
        });
        onAuthenticated();
      } catch (err) {
        setError(formatAuthError(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Login
    setSubmitting(true);
    try {
      await signInWithEmail({
        email: trimmedEmail,
        password,
        rememberMe,
      });
      onAuthenticated();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060a]/88 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md bg-[#0d1018] border border-[#3a4459] shadow-2xl p-6">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-[#222938] pb-3.5 mb-4">
          <div>
            <h2
              id="auth-modal-title"
              className="font-display text-xl font-bold tracking-wider text-[#f2ede4]"
            >
              Survivor Account
            </h2>
            <p className="text-xs text-[#949db0] mt-0.5">
              Sign in to host or join protected 2–8 player online rooms.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Account Modal"
            className="p-1.5 text-[#9ca3af] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {contextNotice && (
          <div className="mb-4 px-3.5 py-2 bg-[#1e1b10] border border-[#785e2a] text-xs text-[#f5d08a]">
            {contextNotice}
          </div>
        )}

        {/* Mode Tabs */}
        <div className="grid grid-cols-3 gap-1.5 mb-4">
          <button
            type="button"
            onClick={() => switchTab('login')}
            className={`py-2 text-xs font-mono-hud uppercase tracking-wider border cursor-pointer ${
              tab === 'login'
                ? 'bg-[#2a1719] border-[#c93632] text-[#fff2f0] font-bold'
                : 'bg-[#090c12] border-[#293142] text-[#98a2b3] hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => switchTab('signup')}
            className={`py-2 text-xs font-mono-hud uppercase tracking-wider border cursor-pointer ${
              tab === 'signup'
                ? 'bg-[#2a1719] border-[#c93632] text-[#fff2f0] font-bold'
                : 'bg-[#090c12] border-[#293142] text-[#98a2b3] hover:text-white'
            }`}
          >
            Sign Up
          </button>
          <button
            type="button"
            onClick={() => switchTab('reset')}
            className={`py-2 text-xs font-mono-hud uppercase tracking-wider border cursor-pointer ${
              tab === 'reset'
                ? 'bg-[#2a1719] border-[#c93632] text-[#fff2f0] font-bold'
                : 'bg-[#090c12] border-[#293142] text-[#98a2b3] hover:text-white'
            }`}
          >
            Reset
          </button>
        </div>

        {error && (
          <div className="mb-3.5 px-3.5 py-2.5 bg-[#2c1113] border border-[#9e2a2b] text-xs text-[#fca5a5]">
            {error}
          </div>
        )}
        {successMsg && (
          <div className="mb-3.5 px-3.5 py-2.5 bg-[#10291c] border border-[#2f855a] text-xs text-[#86efac]">
            {successMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label
              htmlFor="auth-email"
              className="block text-[11px] font-mono-hud uppercase tracking-wider text-[#9aa3b5] mb-1"
            >
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-3.5 h-3.5 text-[#7f899c] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="survivor@example.com"
                className="w-full bg-[#080b11] border border-[#364054] pl-9 pr-3 py-2 text-sm text-[#f2ede4] focus:outline-none focus:border-[#d4a559]"
              />
            </div>
          </div>

          {tab === 'signup' && (
            <div>
              <label
                htmlFor="auth-username"
                className="block text-[11px] font-mono-hud uppercase tracking-wider text-[#9aa3b5] mb-1"
              >
                Unique Survivor Username
              </label>
              <div className="relative">
                <UserIcon className="w-3.5 h-3.5 text-[#7f899c] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-username"
                  type="text"
                  required
                  minLength={3}
                  maxLength={20}
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="ShadowWalker_01"
                  className="w-full bg-[#080b11] border border-[#364054] pl-9 pr-3 py-2 text-sm text-[#f2ede4] focus:outline-none focus:border-[#d4a559]"
                />
              </div>
              <p className="text-[10px] text-[#7f899c] mt-1">
                3–20 characters: letters, numbers, underscores, or hyphens.
              </p>
            </div>
          )}

          {tab !== 'reset' && (
            <div>
              <label
                htmlFor="auth-password"
                className="block text-[11px] font-mono-hud uppercase tracking-wider text-[#9aa3b5] mb-1"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="w-3.5 h-3.5 text-[#7f899c] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  autoComplete={tab === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-[#080b11] border border-[#364054] pl-9 pr-3 py-2 text-sm text-[#f2ede4] focus:outline-none focus:border-[#d4a559]"
                />
              </div>
            </div>
          )}

          {tab === 'signup' && (
            <div>
              <label
                htmlFor="auth-confirm-password"
                className="block text-[11px] font-mono-hud uppercase tracking-wider text-[#9aa3b5] mb-1"
              >
                Confirm Password
              </label>
              <div className="relative">
                <ShieldCheck className="w-3.5 h-3.5 text-[#7f899c] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-confirm-password"
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-[#080b11] border border-[#364054] pl-9 pr-3 py-2 text-sm text-[#f2ede4] focus:outline-none focus:border-[#d4a559]"
                />
              </div>
            </div>
          )}

          {tab !== 'reset' && (
            <label className="flex items-center gap-2 text-xs text-[#b8c1d1] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="accent-[#c93632]"
              />
              Remember my login session on this device
            </label>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 bg-[#a62626] hover:bg-[#c22f2f] disabled:opacity-50 border border-[#df5a56] text-white font-display font-bold uppercase tracking-[0.14em] text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            {tab === 'reset' ? (
              <>
                <KeyRound className="w-3.5 h-3.5" />
                {submitting ? 'Sending...' : 'Send Password Reset Email'}
              </>
            ) : tab === 'signup' ? (
              <>
                <ShieldCheck className="w-3.5 h-3.5" />
                {submitting ? 'Creating Account...' : 'Create Survivor Account'}
              </>
            ) : (
              <>
                <LogIn className="w-3.5 h-3.5" />
                {submitting ? 'Signing In...' : 'Sign In'}
              </>
            )}
          </button>
        </form>

        {/* Divider + Google Sign-In */}
        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#222938]" />
          <span className="text-[10px] font-mono-hud uppercase tracking-widest text-[#727d91]">
            Or Continue With
          </span>
          <div className="h-px flex-1 bg-[#222938]" />
        </div>

        <button
          type="button"
          disabled={submitting}
          onClick={() => void handleGoogle()}
          className="w-full py-2.5 bg-[#151b27] hover:bg-[#1f283a] disabled:opacity-50 border border-[#3e4b63] text-[#f2ede4] text-xs font-semibold tracking-wide flex items-center justify-center gap-2 cursor-pointer"
        >
          <LogIn className="w-3.5 h-3.5 text-[#d9a650]" />
          Continue with Google
        </button>
      </div>
    </div>
  );
};
