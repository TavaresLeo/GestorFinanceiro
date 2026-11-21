import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';

type Variant = 'primary' | 'ghost' | 'danger' | 'quiet';
type Size = 'md' | 'sm';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  fullWidth?: boolean;
};

const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-emerald-500 text-emerald-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 hover:shadow-emerald-400/30',
  ghost:
    'border border-emerald-500/20 bg-white/[0.03] text-mint-100 hover:border-emerald-400/40 hover:bg-emerald-500/10 hover:text-mint-50',
  danger:
    'border border-coral-400/25 bg-coral-500/10 text-coral-300 hover:border-coral-400/40 hover:bg-coral-500/20',
  quiet: 'text-muted hover:bg-white/[0.04] hover:text-mint-100',
};

const SIZES: Record<Size, string> = {
  md: 'px-4 py-3 text-sm',
  sm: 'px-3 py-2 text-xs',
};

export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl font-semibold tracking-tight transition duration-200 ease-smooth active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100',
        VARIANTS[variant],
        SIZES[size],
        fullWidth && 'w-full',
        className,
      )}
      {...props}
    />
  );
}
