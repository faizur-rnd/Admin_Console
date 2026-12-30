import React, { useEffect, useRef } from 'react';
import { X, AlertCircle, CheckCircle2, Info, AlertTriangle } from 'lucide-react';

function useFocusTrap(open: boolean, containerRef: React.RefObject<HTMLDivElement | null>, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const prevActive = document.activeElement as HTMLElement | null;
    const node = containerRef.current;
    const focusableSelector =
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

    const focusFirst = () => {
      const first = node?.querySelector<HTMLElement>(focusableSelector);
      if (first) first.focus();
      else node?.focus();
    };
    const timer = window.setTimeout(focusFirst, 10);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key === 'Tab' && node) {
        const els = Array.from(node.querySelectorAll<HTMLElement>(focusableSelector)).filter(
          el => el.offsetParent !== null
        );
        if (els.length === 0) {
          e.preventDefault();
          return;
        }
        const first = els[0];
        const last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
      if (prevActive && typeof prevActive.focus === 'function') {
        prevActive.focus();
      }
    };
  }, [open, containerRef, onClose]);
}

export const StatusLabel: React.FC<{
  status: string;
  tone?: 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'primary';
}> = ({ status, tone }) => {
  const resolved =
    tone ??
    (['Active', 'Approved', 'Compliant', 'Success', 'Verified', 'Nominal', 'Completed', 'MFA Enabled', 'Primary HQ', 'Enabled', 'Connected'].includes(status)
      ? 'success'
      : ['Pending', 'In review', 'Attention', 'Invited', 'Warning', 'Paused', '2 Escalated', 'Update Available', 'Needs Re-auth'].includes(status)
      ? 'warning'
      : ['Suspended', 'Rejected', 'Failed', 'Blocked', 'Danger', 'Restricted', 'Revoked', 'Error'].includes(status)
      ? 'danger'
      : ['System', 'Current Session', 'Regional Hub', 'First-party'].includes(status)
      ? 'primary'
      : 'neutral');

  const classes: Record<string, string> = {
    success: 'bg-[var(--ph-success-bg)] text-[var(--ph-success)] border-transparent',
    warning: 'bg-[var(--ph-warning-bg)] text-[var(--ph-warning)] border-transparent',
    danger: 'bg-[var(--ph-error-bg)] text-[var(--ph-error)] border-transparent',
    info: 'bg-[var(--ph-info-bg)] text-[var(--ph-info)] border-transparent',
    primary: 'bg-[var(--ph-selected-bg)] text-[var(--ph-brand)] border-transparent',
    neutral: 'bg-[var(--ph-neutral-bg)] text-[var(--ph-neutral)] border-[var(--ph-border)]',
  };

  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[12px] font-medium border whitespace-nowrap shrink-0 ${classes[resolved]}`}>
      {status}
    </span>
  );
};

export const Avatar: React.FC<{ initials: string; size?: 'sm' | 'md' | 'lg'; variant?: 'blue' | 'navy' | 'slate' }> = ({
  initials,
  size = 'md',
  variant = 'blue',
}) => {
  const sizes = {
    sm: 'w-7 h-7 text-[11px]',
    md: 'w-8 h-8 text-[12px]',
    lg: 'w-12 h-12 text-[15px]',
  };
  const colors = {
    blue: 'bg-[var(--ph-selected-bg)] text-[var(--ph-brand)]',
    navy: 'bg-[#172C35] text-[#F7F9F8] dark:bg-[#54B9A5] dark:text-[#101C21]',
    slate: 'bg-[var(--ph-surface-secondary)] text-[var(--ph-text-primary)]',
  };
  return (
    <span className={`inline-flex items-center justify-center rounded-full font-semibold shrink-0 ${sizes[size]} ${colors[variant]}`}>
      {initials}
    </span>
  );
};

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, maxWidth = 'max-w-lg', children }) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(open, dialogRef, onClose);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#101C21]/55 backdrop-blur-[1px]" onClick={onClose}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={`w-full ${maxWidth} bg-[var(--ph-surface-elevated)] border border-[var(--ph-border)] rounded-xl p-6 shadow-xl outline-none`}
        onClick={e => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            {subtitle && <div className="font-mono text-[12px] text-[var(--ph-brand)] mb-0.5">{subtitle}</div>}
            <h2 className="text-[18px] font-semibold text-[var(--ph-text-primary)] leading-tight">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-[var(--ph-text-muted)] hover:text-[var(--ph-text-primary)] hover:bg-[var(--ph-surface-secondary)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

export const Drawer: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, children }) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(open, dialogRef, onClose);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#101C21]/50 backdrop-blur-[1px]" onClick={onClose}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="w-full max-w-lg bg-[var(--ph-surface-elevated)] border-l border-[var(--ph-border)] h-full flex flex-col shadow-2xl outline-none"
        onClick={e => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="h-16 px-6 border-b border-[var(--ph-border)] flex items-center justify-between shrink-0">
          <div>
            {subtitle && <div className="font-mono text-[12px] text-[var(--ph-brand)]">{subtitle}</div>}
            <h2 className="text-[18px] font-semibold text-[var(--ph-text-primary)]">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="p-2 rounded-lg text-[var(--ph-text-muted)] hover:bg-[var(--ph-surface-secondary)] hover:text-[var(--ph-text-primary)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
};

export const Toast: React.FC<{
  toast: { text: string; tone?: 'default' | 'success' | 'warning' | 'danger' | 'info' } | null;
  onDismiss: () => void;
}> = ({ toast, onDismiss }) => {
  if (!toast) return null;
  const Icon =
    toast.tone === 'success'
      ? CheckCircle2
      : toast.tone === 'warning'
      ? AlertTriangle
      : toast.tone === 'danger'
      ? AlertCircle
      : Info;
  const iconColor =
    toast.tone === 'success'
      ? 'text-[#54B9A5]'
      : toast.tone === 'warning'
      ? 'text-[#E3AD4F]'
      : toast.tone === 'danger'
      ? 'text-[#E98270]'
      : 'text-[#579CCB]';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-[60] flex items-center gap-3 px-4 py-3 rounded-lg bg-[#172C35] dark:bg-[#F1F6F4] text-[#F1F6F4] dark:text-[#101C21] shadow-lg border border-[#30454A] dark:border-[#DCE6E2] text-[13px] font-medium max-w-md"
    >
      <Icon className={`w-4 h-4 shrink-0 ${iconColor}`} />
      <span className="flex-1">{toast.text}</span>
      <button type="button" onClick={onDismiss} aria-label="Dismiss notification" className="opacity-70 hover:opacity-100">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

export const SubNavBar: React.FC<{
  items: Array<{ id: string; label: string; active: boolean; onClick: () => void }>;
  hint?: string;
}> = ({ items, hint }) => (
  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--ph-border)]">
    <div className="flex flex-wrap items-center gap-1.5">
      {items.map(item => (
        <button
          key={item.id}
          type="button"
          onClick={item.onClick}
          className={`px-3 py-1.5 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 ${
            item.active
              ? 'bg-[var(--ph-brand)] text-[var(--ph-brand-contrast)]'
              : 'text-[var(--ph-text-secondary)] hover:bg-[var(--ph-surface-secondary)] hover:text-[var(--ph-text-primary)]'
          }`}
        >
          {item.label}
        </button>
      ))}
    </div>
    {hint && <span className="font-mono text-[12px] text-[var(--ph-text-muted)]">{hint}</span>}
  </div>
);

export const EmptyStateCard: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ icon, title, description, actionLabel, onAction }) => (
  <div className="bg-[var(--ph-surface)] border border-dashed border-[var(--ph-border-strong)] rounded-xl p-12 flex flex-col items-center justify-center text-center gap-3">
    <div className="w-11 h-11 rounded-full bg-[var(--ph-surface-secondary)] flex items-center justify-center text-[var(--ph-text-muted)]">
      {icon}
    </div>
    <h3 className="text-[16px] font-semibold text-[var(--ph-text-primary)]">{title}</h3>
    <p className="text-[13px] text-[var(--ph-text-secondary)] max-w-md">{description}</p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="mt-2 px-4 py-2 rounded-lg bg-[var(--ph-brand)] hover:bg-[var(--ph-brand-hover)] text-[var(--ph-brand-contrast)] text-[13px] font-medium transition-colors whitespace-nowrap"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const Card: React.FC<{ className?: string; children: React.ReactNode }> = ({ className = '', children }) => (
  <div className={`bg-[var(--ph-surface)] border border-[var(--ph-border)] rounded-xl shadow-[var(--shadow-subtle)] ${className}`}>
    {children}
  </div>
);

export const InputClass =
  'w-full rounded-lg border border-[var(--ph-border)] bg-[var(--ph-surface)] px-3 py-2 text-[14px] text-[var(--ph-text-primary)] placeholder:text-[var(--ph-text-muted)] focus:border-[var(--ph-brand)] focus:ring-1 focus:ring-[var(--ph-focus-ring)] focus:outline-none transition-colors';

export const SelectClass =
  'rounded-lg border border-[var(--ph-border)] bg-[var(--ph-surface)] px-3 py-2 text-[13px] font-medium text-[var(--ph-text-primary)] focus:border-[var(--ph-brand)] focus:ring-1 focus:ring-[var(--ph-focus-ring)] focus:outline-none transition-colors';

export const PrimaryBtn =
  'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[var(--ph-brand)] hover:bg-[var(--ph-brand-hover)] text-[var(--ph-brand-contrast)] text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed';

export const SecondaryBtn =
  'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[var(--ph-surface)] border border-[var(--ph-border)] hover:bg-[var(--ph-surface-secondary)] text-[var(--ph-text-primary)] text-[13px] font-medium transition-colors whitespace-nowrap shrink-0';

export const DangerBtn =
  'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#C13F45] hover:bg-[#a6343a] text-white text-[13px] font-medium transition-colors whitespace-nowrap shrink-0';
