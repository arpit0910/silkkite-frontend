import React from 'react';
import { clsx } from 'clsx';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  const variantStyles: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary: 'bg-[var(--sk-brand)] text-[var(--pp-accent-contrast)] hover:bg-[var(--sk-brand-hover)] border-transparent',
    secondary: 'bg-[var(--sk-btn-secondary-bg)] text-[var(--sk-btn-secondary-text)] border-[var(--pp-border)] hover:bg-[var(--sk-btn-secondary-hover)]',
    ghost: 'bg-transparent text-[var(--pp-text)] border-transparent hover:bg-[var(--pp-surface-elevated)]',
    danger: 'bg-[var(--pp-danger)] text-[var(--pp-danger-contrast)] border-transparent hover:opacity-90',
  };
  const sizeStyles: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'min-h-8 px-2.5 py-1 text-[13px]',
    md: 'min-h-9 px-3.5 py-1.5 text-sm',
  };

  return (
    <button
      type={type}
      className={clsx(
        'inline-flex items-center justify-center gap-1.5 rounded-md border font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer',
        variantStyles[variant],
        sizeStyles[size],
        className,
      )}
      {...props}
    />
  );
}

export interface BadgeProps {
  tone?: 'neutral' | 'info' | 'success' | 'warning' | 'danger';
  children: React.ReactNode;
  className?: string;
}

export function Badge({ tone = 'neutral', children, className }: BadgeProps) {
  const toneStyles: Record<NonNullable<BadgeProps['tone']>, string> = {
    neutral: 'bg-[var(--pp-surface-elevated)] text-[var(--pp-text-muted)] border-[var(--pp-border)]',
    info: 'bg-[var(--pp-info-bg)] text-[var(--pp-info)] border-transparent',
    success: 'bg-[var(--pp-success-bg)] text-[var(--pp-success)] border-transparent',
    warning: 'bg-[var(--pp-warning-bg)] text-[var(--pp-warning)] border-transparent',
    danger: 'bg-[var(--pp-danger-bg)] text-[var(--pp-danger)] border-transparent',
  };
  return (
    <span
      className={clsx(
        'inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-semibold tracking-wide',
        toneStyles[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export interface StatusStateProps {
  kind: 'loading' | 'empty' | 'error' | 'offline' | 'permission_denied';
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function StatusState({ kind, title, description, action }: StatusStateProps) {
  const labelMap: Record<StatusStateProps['kind'], string> = {
    loading: 'Loading',
    empty: 'Empty',
    error: 'Error',
    offline: 'Offline',
    permission_denied: 'Access Denied',
  };
  return (
    <div
      role={kind === 'error' || kind === 'permission_denied' ? 'alert' : 'status'}
      className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--pp-border)] bg-[var(--pp-surface)] p-6 text-center"
    >
      <Badge tone={kind === 'error' || kind === 'permission_denied' ? 'danger' : kind === 'offline' ? 'warning' : 'neutral'}>
        {labelMap[kind]}
      </Badge>
      <h3 className="m-0 text-sm font-semibold text-[var(--pp-text)]">{title}</h3>
      {description ? <p className="m-0 max-w-md text-xs text-[var(--pp-text-muted)]">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function methodTone(method: string): BadgeProps['tone'] {
  const m = method.toUpperCase();
  if (m === 'GET') return 'success';
  if (m === 'POST') return 'info';
  if (m === 'PUT' || m === 'PATCH') return 'warning';
  if (m === 'DELETE') return 'danger';
  return 'neutral';
}
