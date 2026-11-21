import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

/** Superfície translúcida padrão (Obsidian & Gold Glass). */
export function Surface({
  children,
  className,
  interactive = false,
}: {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-[#D4AF37]/20 bg-[#16110D]/75 shadow-[0_14px_40px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,250,240,0.08)] backdrop-blur-xl',
        interactive &&
          'transition-all duration-300 hover:-translate-y-0.5 hover:border-[#D4AF37]/50 hover:bg-[#1C1610]/85 hover:shadow-[0_16px_40px_rgba(212,175,55,0.13)]',
        className,
      )}
    >
      {children}
    </div>
  );
}
