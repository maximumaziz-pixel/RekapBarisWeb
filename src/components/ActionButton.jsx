import { LoaderCircle } from 'lucide-react';

const variants = {
  primary: 'rounded-full bg-blue-700 text-white shadow-sm hover:bg-blue-800 active:scale-[0.98] focus-visible:outline-blue-700',
  accent: 'rounded-full border border-amber-300/60 bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 text-slate-950 shadow-sm hover:from-amber-200 hover:via-amber-300 hover:to-amber-400 hover:shadow-gold active:scale-[0.98] focus-visible:outline-amber-400',
  secondary: 'rounded-full border border-slate-300 bg-transparent text-slate-700 hover:border-amber-400/60 hover:bg-slate-100 dark:border-white/20 dark:text-slate-100 dark:hover:bg-white/10 focus-visible:outline-blue-700',
  ghost: 'rounded-full text-slate-700 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-white/10 focus-visible:outline-blue-700',
  danger: 'rounded-full border border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300 hover:bg-red-500/20 focus-visible:outline-red-500',
  gold: 'rounded-full border border-amber-300/60 bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 text-slate-950 shadow-sm hover:from-amber-200 hover:via-amber-300 hover:to-amber-400 hover:shadow-gold active:scale-[0.98] focus-visible:outline-amber-400',
  goldOutline: 'rounded-full border border-amber-500/70 bg-amber-500/10 text-amber-800 dark:text-amber-300 hover:bg-amber-500/20 active:scale-[0.98] focus-visible:outline-amber-400',
  quiet: 'rounded-full text-slate-700 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-white/10 focus-visible:outline-blue-700',
};

const sizes = {
  sm: 'action-button-size-sm min-h-9 px-3.5 py-1.5 text-xs',
  md: 'action-button-size-md min-h-[42px] px-4 py-2 text-sm',
  lg: 'action-button-size-lg min-h-12 px-6 py-2.5 text-sm',
};

export default function ActionButton({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  loading = false,
  type = 'button',
  disabled = false,
  fullWidth = false,
  ...props
}) {
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 text-center leading-tight font-semibold transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-55 ${sizes[size] || sizes.md} ${variants[variant] || variants.primary}${fullWidth ? ' w-full' : ''} ${className}`}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && <LoaderCircle className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}