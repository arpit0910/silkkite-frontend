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
    secondary: 'bg-[var(--sk-btn-secondary-bg)] text-[var(--sk-btn-secondary-text)] border-transparent hover:bg-[var(--sk-btn-secondary-hover)]',
    ghost: 'bg-transparent text-[var(--pp-text)] border-transparent hover:bg-[var(--pp-surface-elevated)]',
    danger: 'bg-[var(--pp-danger)] text-[var(--pp-accent-contrast)] border-transparent hover:opacity-90',
  };
  const sizeStyles: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'px-2.5 py-1 text-xs',
    md: 'px-3.5 py-1.5 text-sm',
  };

  return (
    <button
      type={type}
      className={clsx(
        'inline-flex items-center justify-center gap-1.5 rounded-lg border font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer',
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
    info: 'bg-[#EEECFF] text-[#4034B3] border-[#5145CD]/25 dark:bg-[#302A52] dark:text-[#C1BBFF] dark:border-[#A49BFF]/35',
    success: 'bg-[#13734A]/12 text-[#13734A] border-[#13734A]/30 dark:bg-[#6EE7A0]/15 dark:text-[#6EE7A0] dark:border-[#6EE7A0]/30',
    warning: 'bg-[#92400E]/12 text-[#92400E] border-[#92400E]/30 dark:bg-[#FCD34D]/15 dark:text-[#FCD34D] dark:border-[#FCD34D]/30',
    danger: 'bg-[#B42318]/12 text-[#B42318] border-[#B42318]/30 dark:bg-[#FF9C93]/15 dark:text-[#FF9C93] dark:border-[#FF9C93]/30',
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
