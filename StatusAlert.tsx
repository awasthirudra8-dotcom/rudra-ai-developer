import { AlertCircle, CheckCircle2, Info, Loader2, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';

export type StatusVariant = 'info' | 'success' | 'warning' | 'error' | 'loading';

type StatusAlertProps = {
  variant: StatusVariant;
  message: string;
  action?: ReactNode;
  className?: string;
};

const variantClasses: Record<StatusVariant, string> = {
  info: 'bg-slate-800/80 border-slate-700 text-slate-200',
  loading: 'bg-blue-950/50 border-blue-800/60 text-blue-200',
  success: 'bg-emerald-950/50 border-emerald-800/60 text-emerald-200',
  warning: 'bg-amber-950/50 border-amber-800/60 text-amber-200',
  error: 'bg-red-950/55 border-red-800/65 text-red-200',
};

function StatusIcon({ variant }: { variant: StatusVariant }) {
  const iconClass = 'w-4 h-4 shrink-0 mt-0.5';
  switch (variant) {
    case 'loading':
      return <Loader2 className={`${iconClass} animate-spin text-blue-400`} aria-hidden="true" />;
    case 'success':
      return <CheckCircle2 className={`${iconClass} text-emerald-400`} aria-hidden="true" />;
    case 'warning':
      return <TriangleAlert className={`${iconClass} text-amber-400`} aria-hidden="true" />;
    case 'error':
      return <AlertCircle className={`${iconClass} text-red-400`} aria-hidden="true" />;
    default:
      return <Info className={`${iconClass} text-blue-400`} aria-hidden="true" />;
  }
}

export default function StatusAlert({
  variant,
  message,
  action,
  className = '',
}: StatusAlertProps) {
  if (!message) return null;

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={`flex flex-col sm:flex-row sm:items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-sm leading-relaxed ${variantClasses[variant]} ${className}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <StatusIcon variant={variant} />
        <span className="break-words">{message}</span>
      </div>
      {action && <div className="shrink-0 self-start sm:self-auto">{action}</div>}
    </div>
  );
}
