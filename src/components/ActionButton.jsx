import { LoaderCircle } from 'lucide-react';

const variants = {
  primary: 'rounded-full bg-blue-700 text-white hover:bg-blue-800 focus-visible:outline-blue-700',
  accent: 'rounded-full bg-amber-500 font-semibold text-slate-950 hover:bg-amber-400 focus-visible:outline-amber-500',
  secondary: 'rounded-full border border-slate-300 bg-transparent text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:text-slate-100 dark:hover:bg-white/10 focus-visible:outline-blue-700',
  ghost: 'rounded-full text-slate-700 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-white/10 focus-visible:outline-blue-700',
  danger: 'rounded-full border border-red-500/20 bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/15 focus-visible:outline-red-500',
  gold: 'rounded-full bg-amber-500 font-semibold text-slate-950 hover:bg-amber-400 focus-visible:outline-amber-500',
  quiet: 'rounded-full text-slate-700 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-white/10 focus-visible:outline-blue-700',
};

const sizes = {
  sm: 'h-9 px-3 text-xs',
  md: 'h-10 px-4 text-sm',
  lg: 'h-11 px-5 text-sm',
};

export default function ActionButton({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  loading = false,
  type = 'button',
  disabled = false,
  ...props
}) {
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 font-semibold transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-55 ${sizes[size] || sizes.md} ${variants[variant] || variants.primary} ${className}`}
      type={type}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}