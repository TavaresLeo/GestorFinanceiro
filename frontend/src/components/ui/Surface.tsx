import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

/** Superfície translúcida padrão (Obsidian & Gold Glass). */
export function Surface({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-[#D4AF37]/20 bg-[#16110D]/75 shadow-[0_14px_40px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,250,240,0.08)] backdrop-blur-xl',
        className,
      )}
    >
      {children}
    </div>
  );
}
