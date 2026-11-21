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
    'bg-gradient-to-r from-[#E6C35C] via-[#D4AF37] to-[#B8860B] text-[#0A0806] font-semibold shadow-[0_4px_20px_rgba(212,175,55,0.28)] hover:brightness-110',
  ghost:
    'border border-[#D4AF37]/25 bg-[#221A14]/80 text-[#FAF7F2] hover:border-[#D4AF37]/55 hover:bg-[#2A2018]',
  danger:
    'border border-coral-400/30 bg-coral-500/15 text-coral-300 hover:border-coral-400/50 hover:bg-coral-500/25',
  quiet: 'text-[#B8AEA2] hover:bg-[#261D16]/70 hover:text-[#FAF7F2]',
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
