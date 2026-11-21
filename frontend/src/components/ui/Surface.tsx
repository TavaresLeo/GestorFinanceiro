import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

/** Superfície translúcida padrão (glassmorphism) do tema. */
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
        'rounded-2xl border border-emerald-400/15 bg-[#0B1916]/65 shadow-[0_12px_36px_rgba(0,0,0,0.45)] backdrop-blur-xl',
        className,
      )}
    >
      {children}
    </div>
  );
}
