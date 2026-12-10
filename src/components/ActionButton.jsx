import { LoaderCircle } from 'lucide-react';

const variants = {
  primary: 'bg-brand-blue text-white shadow-sm hover:brightness-110 focus-visible:outline-brand-blue',
  gold: 'bg-brand-gold text-slate-950 shadow-gold hover:brightness-105 focus-visible:outline-brand-gold',
  secondary: 'border border-brand-border bg-brand-surface text-brand-text hover:bg-brand-bg focus-visible:outline-brand-blue',
  quiet: 'text-brand-muted hover:bg-brand-bg hover:text-brand-text focus-visible:outline-brand-blue',
};

export default function ActionButton({
  children,
  variant = 'primary',
  className = '',
  loading = false,
  type = 'button',
  disabled = false,
  ...props
}) {
  return (
    <button
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-semibold transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-55 ${variants[variant] || variants.primary} ${className}`}
      type={type}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}