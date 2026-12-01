import React, { useState, useEffect } from 'react';
import {
  X,
  Lock,
  Mail,
  ShieldCheck,
  KeyRound,
  ArrowRight,
  CheckCircle2,
  Building2,
  Navigation,
  Truck,
  Users,
  AlertCircle,
} from 'lucide-react';
import { useTrucking } from '../../context/TruckingContext';
import { PasswordInput } from '../common/PasswordInput';

export const AuthModal: React.FC = () => {
  const {
    authModalOpen,
    setAuthModalOpen,
    authModalMode,
    setAuthModalMode,
    authLoginPortal,
    setAuthLoginPortal,
    authError,
    setAuthError,
    pendingInviteToken,
    setPendingInviteToken,
    acceptInvitation,
    login,
    verifyEmail,
    resendVerification,
    bootstrapSuperAdmin,
    superAdminExists,
    adminBootstrapRequiresKey,
    adminEmailLocked,
    adminEmailHint,
    setRegistrationModalOpen,
    showToast,
  } = useTrucking();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [setupKey, setSetupKey] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [invitePassword, setInvitePassword] = useState('');
  const [devCodeHint, setDevCodeHint] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!authModalOpen) {
      setPassword('');
      setSetupKey('');
      setNewPassword('');
      setConfirmNewPassword('');
      setInvitePassword('');
      setAuthError(null);
    }
  }, [authModalOpen, setAuthError]);

  if (!authModalOpen) return null;

  const portalTabs: Array<{
    key: 'ANY' | 'OWNER' | 'DISPATCHER' | 'DRIVER' | 'SUPER_ADMIN';
    label: string;
    icon: React.ReactNode;
    placeholder: string;
    helper: string;
  }> = [
    {
      key: 'ANY',
      label: 'All Roles',
      icon: <Users className="w-3.5 h-3.5" />,
      placeholder: 'you@yourcarrier.com',
      helper: 'Sign in with any HaulPilot 360 account (Owner, Dispatcher, Driver, Staff, or Super Admin) and go straight to your assigned dashboard.',
    },
    {
      key: 'OWNER',
      label: 'Owner',
      icon: <Building2 className="w-3.5 h-3.5" />,
      placeholder: 'owner@yourcarrier.com',
      helper: 'Carrier owners & company staff sign in to their private multi-tenant workspace.',
    },
    {
      key: 'DISPATCHER',
      label: 'Dispatcher',
      icon: <Navigation className="w-3.5 h-3.5" />,
      placeholder: 'dispatch@yourcarrier.com',
      helper: 'Dispatchers & logistics staff sign in to Loads, Rate Confirmations & Live Fleet Map.',
    },
    {
      key: 'DRIVER',
      label: 'Driver',
      icon: <Truck className="w-3.5 h-3.5" />,
      placeholder: 'driver@yourcarrier.com',
      helper: 'Company drivers sign in to the Driver In-Cab Portal, HOS Clocks & DVIR mobile tools.',
    },
    {
      key: 'SUPER_ADMIN',
      label: 'Admin',
      icon: <ShieldCheck className="w-3.5 h-3.5" />,
      placeholder: 'admin@haulpilot360.com',
      helper: 'Central SaaS Platform Administrator access for CMS, subscriptions, billing & backups.',
    },
  ];

  const activePortalMeta = portalTabs.find((p) => p.key === authLoginPortal) || portalTabs[0];

  const switchMode = (nextMode: typeof authModalMode) => {
    setAuthError(null);
    setDevCodeHint(null);
    setAuthModalMode(nextMode);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    await login(email, password, authLoginPortal);
    setSubmitting(false);
  };

  const handleAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    await bootstrapSuperAdmin(name, email, password, setupKey);
    setSubmitting(false);
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const ok = await verifyEmail(verifyCode);
    setSubmitting(false);
    if (ok) setAuthModalOpen(false);
  };

  const handleResend = async () => {
    setAuthError(null);
    const res = await resendVerification();
    if (res?.devVerificationCode) {
      setDevCodeHint(res.devVerificationCode);
    }
    if (res?.message) {
      showToast('INFO', 'Verification Code', res.message);
    }
  };

  const handleRequestReset = async () => {
    setAuthError(null);
    if (!email.includes('@')) {
      const msg = 'Enter your account email address first.';
      setAuthError(msg);
      showToast('ERROR', 'Email Required', msg);
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/request-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not request password reset.');
      if (data.devResetCode) setDevCodeHint(data.devResetCode);
      showToast('INFO', 'Reset Requested', data.message || 'Check your email for the reset code.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not request password reset.';
      setAuthError(msg);
      showToast('ERROR', 'Request Failed', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (newPassword !== confirmNewPassword) {
      const msg = 'New password and confirmation do not match.';
      setAuthError(msg);
      showToast('ERROR', 'Password Mismatch', msg);
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code: resetCode, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Reset failed.');
      showToast('SUCCESS', 'Password Updated', 'Sign in with your new password.');
      setNewPassword('');
      setConfirmNewPassword('');
      switchMode('LOGIN');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reset password.';
      setAuthError(msg);
      showToast('ERROR', 'Reset Failed', msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setAuthModalOpen(false)} />
      <div className="relative w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100">
        <div className="p-5 bg-slate-100 dark:bg-[#101C2C] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#F28C28] text-black flex items-center justify-center font-black">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white">
                {authModalMode === 'LOGIN' && 'Sign In to HaulPilot 360'}
                {authModalMode === 'RESET' && 'Reset Password'}
                {authModalMode === 'VERIFY' && 'Verify Account Email'}
                {authModalMode === 'ADMIN_SETUP' && 'Initialize Platform Super Admin'}
                {authModalMode === 'ACCEPT_INVITE' && 'Accept Team Workspace Invitation'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Encrypted session authentication</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAuthModalOpen(false)}
            className="p-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-xs">
          {authError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/40 text-rose-700 dark:text-rose-200 flex items-start gap-2 text-[11px] font-medium"
            >
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          {authModalMode === 'LOGIN' && (
            <form onSubmit={handleLogin} className="space-y-3.5">
              {/* Role Entry Tabs */}
              <div className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                {portalTabs.map((tab) => {
                  const active = authLoginPortal === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => {
                        setAuthError(null);
                        setAuthLoginPortal(tab.key);
                      }}
                      className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-lg text-[10px] font-bold transition-all ${
                        active
                          ? tab.key === 'SUPER_ADMIN'
                            ? 'bg-rose-600 text-white shadow'
                            : 'bg-[#F28C28] text-black shadow'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {tab.icon}
                      <span className="truncate max-w-full">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <div
                className={`p-2.5 rounded-xl border text-[11px] ${
                  authLoginPortal === 'SUPER_ADMIN'
                    ? 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-200'
                    : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {activePortalMeta.helper}
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                  {authLoginPortal === 'SUPER_ADMIN' ? 'Administrator Email *' : 'Account Email *'}
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setAuthError(null);
                    setEmail(e.target.value);
                  }}
                  placeholder={activePortalMeta.placeholder}
                  className="w-full px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Password *</label>
                <PasswordInput
                  required
                  value={password}
                  onChange={(e) => {
                    setAuthError(null);
                    setPassword(e.target.value);
                  }}
                  placeholder="Enter your password"
                  inputClassName="px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className={`w-full py-2.5 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors disabled:opacity-50 ${
                  authLoginPortal === 'SUPER_ADMIN'
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : 'bg-[#F28C28] hover:bg-[#FFAA4C] text-black'
                }`}
              >
                <span>
                  {submitting
                    ? 'Signing In...'
                    : authLoginPortal === 'ANY'
                    ? 'Sign In to Workspace'
                    : `Sign In as ${activePortalMeta.label}`}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>

              {authLoginPortal === 'SUPER_ADMIN' && !superAdminExists && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                  <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                    No Super Admin account exists yet in this database.
                  </div>
                  <button
                    type="button"
                    onClick={() => switchMode('ADMIN_SETUP')}
                    className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-black flex items-center justify-center gap-1.5"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Initialize Super Admin Account
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px]">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => switchMode('RESET')}
                    className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  >
                    Forgot password?
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('ACCEPT_INVITE')}
                    className="text-cyan-600 dark:text-cyan-400 hover:underline font-semibold"
                  >
                    Have an invite token?
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAuthModalOpen(false);
                    setRegistrationModalOpen(true);
                  }}
                  className="text-amber-600 dark:text-[#FFAA4C] font-bold hover:underline"
                >
                  Create Carrier Workspace &rarr;
                </button>
              </div>

              {authLoginPortal !== 'SUPER_ADMIN' && !superAdminExists && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => switchMode('ADMIN_SETUP')}
                    className="w-full py-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-amber-700 dark:text-amber-300 font-semibold flex items-center justify-center gap-1.5"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    First-Run Setup: Initialize Platform Super Admin
                  </button>
                </div>
              )}
            </form>
          )}

          {authModalMode === 'ADMIN_SETUP' && (
            <form onSubmit={handleAdminSetup} className="space-y-3.5">
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-200 text-[11px] space-y-1">
                <div>No Super Admin exists yet in SQLite. Create the primary administrator account once.</div>
                {adminEmailLocked && adminEmailHint && (
                  <div className="font-mono font-bold">
                    Server SUPER_ADMIN_EMAIL restriction active: {adminEmailHint}
                  </div>
                )}
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Administrator Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => {
                    setAuthError(null);
                    setName(e.target.value);
                  }}
                  placeholder="Platform Administrator"
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Admin Email *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setAuthError(null);
                    setEmail(e.target.value);
                  }}
                  placeholder={adminEmailHint || 'admin@haulpilot360.com'}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                  Password (8+ chars, upper/lower/number or symbol) *
                </label>
                <PasswordInput
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => {
                    setAuthError(null);
                    setPassword(e.target.value);
                  }}
                  placeholder="Create strong admin password"
                  inputClassName="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
              {adminBootstrapRequiresKey && (
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                    Admin Setup Verification Key *
                  </label>
                  <PasswordInput
                    required
                    value={setupKey}
                    onChange={(e) => {
                      setAuthError(null);
                      setSetupKey(e.target.value);
                    }}
                    placeholder="Enter server ADMIN_SETUP_KEY"
                    inputClassName="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => switchMode('LOGIN')}
                  className="px-4 py-2 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-300"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2 rounded-lg bg-[#F28C28] text-black font-black"
                >
                  {submitting ? 'Creating...' : 'Create Super Admin'}
                </button>
              </div>
            </form>
          )}

          {authModalMode === 'VERIFY' && (
            <form onSubmit={handleVerify} className="space-y-3.5">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-[#F28C28] shrink-0 mt-0.5" />
                <span>Enter the 6-digit verification code sent to your email address.</span>
              </div>
              {devCodeHint && (
                <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-mono">
                  Server Verification Code (SMTP not configured): <strong>{devCodeHint}</strong>
                </div>
              )}
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">6-Digit Code</label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={verifyCode}
                  onChange={(e) => {
                    setAuthError(null);
                    setVerifyCode(e.target.value);
                  }}
                  className="w-full px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white font-mono text-center text-base tracking-widest"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleResend}
                  className="px-3 py-2 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-300"
                >
                  Resend Code
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2 rounded-lg bg-emerald-500 text-black font-black flex items-center justify-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Confirm Email
                </button>
              </div>
            </form>
          )}

          {authModalMode === 'RESET' && (
            <form onSubmit={handleResetSubmit} className="space-y-3.5">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Account Email *</label>
                <div className="flex gap-2">
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => {
                      setAuthError(null);
                      setEmail(e.target.value);
                    }}
                    className="flex-1 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={handleRequestReset}
                    className="px-3 py-2 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-amber-700 dark:text-[#FFAA4C] font-bold"
                  >
                    Send Code
                  </button>
                </div>
              </div>
              {devCodeHint && (
                <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-mono">
                  Reset Code (SMTP not configured): <strong>{devCodeHint}</strong>
                </div>
              )}
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Reset Code</label>
                <input
                  type="text"
                  required
                  value={resetCode}
                  onChange={(e) => {
                    setAuthError(null);
                    setResetCode(e.target.value);
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">New Password (Min 8 chars)</label>
                <PasswordInput
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => {
                    setAuthError(null);
                    setNewPassword(e.target.value);
                  }}
                  placeholder="Enter new password"
                  inputClassName="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Confirm New Password</label>
                <PasswordInput
                  required
                  minLength={8}
                  value={confirmNewPassword}
                  onChange={(e) => {
                    setAuthError(null);
                    setConfirmNewPassword(e.target.value);
                  }}
                  placeholder="Re-enter new password"
                  inputClassName="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => switchMode('LOGIN')}
                  className="px-4 py-2 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-300"
                >
                  Back to Login
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2 rounded-lg bg-[#F28C28] text-black font-black flex items-center justify-center gap-1.5"
                >
                  <KeyRound className="w-4 h-4" />
                  Update Password
                </button>
              </div>
            </form>
          )}

          {authModalMode === 'ACCEPT_INVITE' && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSubmitting(true);
                const ok = await acceptInvitation(pendingInviteToken, invitePassword);
                if (ok) setInvitePassword('');
                setSubmitting(false);
              }}
              className="space-y-3.5"
            >
              <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-800 dark:text-cyan-200 text-[11px]">
                Enter the invitation token shared by your carrier owner and choose a password (min 8 chars) to join your workspace.
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Invitation Token *</label>
                <input
                  type="text"
                  required
                  value={pendingInviteToken}
                  onChange={(e) => {
                    setAuthError(null);
                    setPendingInviteToken(e.target.value);
                  }}
                  placeholder="Paste workspace invite token"
                  className="w-full px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Create Account Password (Min 8 chars) *</label>
                <PasswordInput
                  required
                  minLength={8}
                  value={invitePassword}
                  onChange={(e) => {
                    setAuthError(null);
                    setInvitePassword(e.target.value);
                  }}
                  placeholder="Create password"
                  inputClassName="px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => switchMode('LOGIN')}
                  className="px-4 py-2 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-300"
                >
                  Back to Login
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-black flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{submitting ? 'Activating...' : 'Activate Workspace Access'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
