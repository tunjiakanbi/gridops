import type { ReactNode } from 'react';
import type { Severity } from '@gridops/sim';

// Full class names so Tailwind can see them.
export const STATUS_DOT: Record<Severity, string> = {
  good: 'bg-good',
  warning: 'bg-warning',
  serious: 'bg-serious',
  critical: 'bg-critical',
};
const STATUS_TINT: Record<Severity, string> = {
  good: 'bg-good/15',
  warning: 'bg-warning/15',
  serious: 'bg-serious/15',
  critical: 'bg-critical/15',
};
const STATUS_LABEL: Record<Severity, string> = { good: 'Healthy', warning: 'Warning', serious: 'Serious', critical: 'Critical' };

/** Status is never color alone: every badge carries its label. */
export function StatusBadge({ status, label }: { status: Severity; label?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-[3px] ${STATUS_TINT[status]}`}>
      <span aria-hidden="true" className={`size-1.5 rounded-full ${STATUS_DOT[status]}`} />
      <span className="caption !text-fg">{label ?? STATUS_LABEL[status]}</span>
    </span>
  );
}

export function Panel({
  title,
  sub,
  actions,
  children,
  className = '',
  bodyClassName = '',
  id,
}: {
  title: string;
  sub?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  id?: string;
}) {
  const headingId = id ? `${id}-title` : undefined;
  return (
    <section aria-labelledby={headingId} className={`flex min-h-0 flex-col overflow-hidden rounded-[10px] border border-line bg-surface ${className}`}>
      <header className="flex h-11 shrink-0 items-center gap-2.5 border-b border-line px-4">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <h2 id={headingId} className="truncate text-sm font-semibold leading-5">
            {title}
          </h2>
          {sub && <span className="truncate text-xs text-fg-2">{sub}</span>}
        </div>
        {actions}
      </header>
      <div className={`relative min-h-0 flex-1 ${bodyClassName}`}>{children}</div>
    </section>
  );
}

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string; disabled?: boolean }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex items-center gap-0.5 rounded-[7px] bg-raised p-0.5">
      {options.map(o => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={o.disabled}
            onClick={() => onChange(o.value)}
            className={`rounded-[5px] px-2.5 py-1 text-xs ${
              on ? 'border border-line bg-surface font-medium text-fg' : 'border border-transparent text-fg-2 hover:text-fg'
            } disabled:cursor-not-allowed disabled:opacity-50`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Chip({ children, dot }: { children: ReactNode; dot?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-raised px-2 py-[3px] text-xs text-fg-2">
      {dot && <span aria-hidden="true" className={`size-1.5 rounded-full ${dot}`} />}
      {children}
    </span>
  );
}

export function Button({
  variant = 'secondary',
  children,
  ...rest
}: { variant?: 'primary' | 'secondary' | 'ghost' } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const styles = {
    primary: 'bg-accent text-on-accent hover:brightness-110',
    secondary: 'bg-raised text-fg border border-line hover:border-line-strong',
    ghost: 'text-fg-2 hover:text-fg',
  }[variant];
  return (
    <button type="button" {...rest} className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-3.5 text-[13px] font-medium disabled:opacity-50 ${styles} ${rest.className ?? ''}`}>
      {children}
    </button>
  );
}

export function Sparkline({ values, className = '', label }: { values: number[]; className?: string; label: string }) {
  const w = 112;
  const h = 34;
  if (values.length < 2) return <svg width={w} height={h} className={className} aria-hidden="true" />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const x = (i: number) => (i / (values.length - 1)) * (w - 4) + 2;
  const y = (v: number) => h - 3 - ((v - min) / (max - min || 1)) * (h - 6);
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const last = values[values.length - 1]!;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className={className} role="img" aria-label={label}>
      <path d={d} fill="none" stroke="var(--series-1)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(values.length - 1)} cy={y(last)} r="3.5" fill="var(--series-1)" stroke="var(--bg-surface)" strokeWidth="1.5" />
    </svg>
  );
}

export function LegendSwatch({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-fg-2">
      <svg width="14" height="6" aria-hidden="true">
        <line x1="1" y1="3" x2="13" y2="3" stroke={color} strokeWidth={dashed ? 1.5 : 3} strokeLinecap="round" strokeDasharray={dashed ? '3 2.5' : undefined} />
      </svg>
      {label}
    </span>
  );
}
