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
    'bg-gradient-to-r from-[#FFB52E] to-[#F59E0B] text-[#0B0907] font-semibold shadow-[0_6px_20px_-4px_rgba(255,181,46,0.38)] hover:brightness-105',
  ghost:
    'border border-[#FFBE5A]/20 bg-[#2D2014]/70 text-[#F5F0E8] backdrop-blur-md hover:border-[#FFB52E]/45 hover:bg-[#3A2919]/80 hover:text-[#FFD580]',
  danger:
    'border border-[#F47791]/30 bg-[#F47791]/15 text-[#F47791] hover:border-[#F47791]/50 hover:bg-[#F47791]/25',
  quiet: 'text-[#A9A198] hover:bg-[#2D2014]/65 hover:text-[#FFD580]',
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
