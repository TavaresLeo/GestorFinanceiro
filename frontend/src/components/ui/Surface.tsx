import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

/** Superfície translúcida padrão (Âmbar Elegante: vidro 75% + blur 16px). */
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
        'glass-card',
        interactive &&
          'transition-all duration-200 hover:-translate-y-0.5 hover:border-[#FFB52E]/40 hover:bg-[#3A2919]/80',
        className,
      )}
    >
      {children}
    </div>
  );
}
