interface SilkKiteMarkProps {
  size?: number;
  className?: string;
}

export function SilkKiteMark({ size = 28, className }: SilkKiteMarkProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 40 40"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect width="40" height="40" rx="11" fill="var(--sk-logo-bg, #984B34)" />
      <polygon points="21,6 34,17 21,30 7,17" fill="#FFFFFF" />
      <polygon points="21,6 34,17 21,30" fill="var(--sk-logo-highlight, #DAB296)" />
      <path
        d="M21 30 C19 33.5, 24.5 34.5, 22.5 37.5"
        stroke="var(--sk-logo-tail, #E9D5BA)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function SilkKiteMonoMark({ size = 24, className }: SilkKiteMarkProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 40 40"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect width="40" height="40" rx="11" stroke="currentColor" strokeWidth="2.4" />
      <polygon points="21,6 34,17 21,30 7,17" fill="currentColor" />
      <path
        d="M21 30 C19 33.5, 24.5 34.5, 22.5 37.5"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

interface SilkKiteWordmarkProps {
  size?: number;
  showTagline?: boolean;
  textClassName?: string;
}

export function SilkKiteWordmark({
  size = 28,
  showTagline = false,
  textClassName = 'text-[var(--pp-text)]',
}: SilkKiteWordmarkProps) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <SilkKiteMark size={size} className="shrink-0 shadow-sm" />
      <span className="flex flex-col leading-tight">
        <span className={`font-bold tracking-tight ${textClassName}`}>SilkKite</span>
        {showTagline ? (
          <span className="text-[11px] font-normal text-[var(--pp-text-muted)]">Your APIs, in flow.</span>
        ) : null}
      </span>
    </span>
  );
}
