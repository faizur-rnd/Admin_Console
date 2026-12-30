import React from 'react';
import { ShieldCheck, Lock, Smartphone, Loader2, LogOut, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { PrimaryBtn, SecondaryBtn } from '../components/ui';

export const AuthScreen: React.FC = () => {
  const { user, signInWithGoogle, signOut, signingIn, authError, clearAuthError, displayName, displayEmail, roleLabel } = useAuth();
  const { navigate } = useApp();

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[var(--ph-surface-secondary)] text-[var(--ph-text-primary)]">
      {/* Left Brand Panel */}
      <aside className="lg:w-5/12 bg-[#172C35] text-[#F7F9F8] p-8 lg:p-14 flex flex-col justify-between gap-10">
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 rounded-lg bg-[#54B9A5] text-[#101C21] flex items-center justify-center text-[13px] font-bold tracking-tight">
            AC
          </span>
          <div>
            <div className="text-[15px] font-semibold font-[var(--font-display)]">ADM CON</div>
            <div className="font-mono text-[12px] text-[#9ED9CC]">Enterprise Business Platform</div>
          </div>
        </div>

        <div className="flex flex-col gap-4 max-w-md">
          <h1 className="text-[32px] lg:text-[36px] leading-[1.2] font-semibold tracking-tight text-balance">
            Unified enterprise operations, governed by design.
          </h1>
          <p className="text-[15px] text-[#D7E3DF] leading-relaxed text-pretty">
            Multi-tenant organization control, role-based permissions, dual-control approvals, and audit-ready compliance protected by verified authentication.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-[12px] font-medium text-[#D7E3DF]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#54B9A5]" />
            Verified Identity Gate
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Lock className="w-4 h-4 text-[#54B9A5]" />
            Tenant-Isolated Storage
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Smartphone className="w-4 h-4 text-[#54B9A5]" />
            Append-Only Audit Log
          </span>
        </div>
      </aside>

      {/* Right Authentication Workspace */}
      <main className="flex-1 flex flex-col justify-between p-6 lg:p-12">
        <div className="flex items-center justify-between pb-4 border-b border-[var(--ph-border)]">
          <span className="text-[13px] font-medium text-[var(--ph-text-secondary)]">
            Enterprise Single Sign-On
          </span>
          <span className="font-mono text-[12px] text-[var(--ph-text-muted)]">AUTH-01</span>
        </div>

        <div className="my-auto py-10 flex justify-center">
          <div className="w-full max-w-md bg-[var(--ph-surface-elevated)] border border-[var(--ph-border)] rounded-xl p-8 shadow-[var(--shadow-subtle)] flex flex-col gap-6">
            {user ? (
              <>
                <div>
                  <h2 className="text-[24px] font-semibold text-[var(--ph-text-primary)]">Signed in</h2>
                  <p className="text-[13px] text-[var(--ph-text-secondary)] mt-1">
                    Authenticated as <span className="font-medium text-[var(--ph-text-primary)]">{displayName}</span> ({displayEmail}).
                  </p>
                </div>
                <div className="p-3.5 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)] text-[13px] flex items-center justify-between">
                  <span className="text-[var(--ph-text-secondary)]">Assigned Scope</span>
                  <span className="font-medium text-[var(--ph-brand)]">{roleLabel}</span>
                </div>
                {!user.emailVerified && (
                  <div className="p-3 rounded-lg bg-[var(--ph-warning-bg)] text-[var(--ph-warning)] text-[13px]" role="alert">
                    Your account email is not verified. Cloud write actions require a verified Google email address.
                  </div>
                )}
                <div className="flex flex-col gap-2.5">
                  <button type="button" onClick={() => navigate('DASH-01')} className={`${PrimaryBtn} w-full py-2.5`}>
                    Enter Console
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button type="button" onClick={() => void signOut()} className={`${SecondaryBtn} w-full py-2.5`}>
                    <LogOut className="w-4 h-4" />
                    Sign out
                  </button>
                </div>
              </>
            ) : (
              <>
                <div>
                  <h2 className="text-[24px] font-semibold text-[var(--ph-text-primary)]">Sign in to ADM CON</h2>
                  <p className="text-[13px] text-[var(--ph-text-secondary)] mt-1 leading-relaxed">
                    Use your verified Google account to access your isolated workspace and audit-logged approvals.
                  </p>
                </div>

                {authError && (
                  <div className="p-3 rounded-lg bg-[var(--ph-error-bg)] text-[var(--ph-error)] text-[13px] flex items-start justify-between gap-2" role="alert">
                    <span>{authError}</span>
                    <button type="button" onClick={clearAuthError} className="underline text-[12px] shrink-0">
                      Dismiss
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => void signInWithGoogle()}
                  className={`${PrimaryBtn} w-full py-3 text-[14px]`}
                >
                  {signingIn ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Connecting to Google…
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      Continue with Google
                    </>
                  )}
                </button>

                <div className="rounded-lg border border-[var(--ph-border)] bg-[var(--ph-surface-secondary)] p-3.5 text-[12px] text-[var(--ph-text-secondary)] leading-relaxed">
                  Enterprise SAML (Okta / Microsoft Entra) connectors require tenant IdP federation credentials and are unavailable in this environment. All console access is protected by verified Google OAuth.
                </div>
              </>
            )}
          </div>
        </div>

        <footer className="pt-4 border-t border-[var(--ph-border)] flex items-center justify-between text-[13px] text-[var(--ph-text-muted)]">
          <span>© 2026 ADM CON Enterprise</span>
          <span>Security · Privacy · Terms</span>
        </footer>
      </main>
    </div>
  );
};
