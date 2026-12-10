import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface IconButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'aria-label'
> {
  /** Nome acessível (obrigatório: o botão só tem ícone). */
  label: string;
  variant?: 'ghost' | 'outline';
  children: ReactNode;
}

export function IconButton({
  label,
  variant = 'ghost',
  className,
  children,
  type = 'button',
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex size-9 shrink-0 items-center justify-center rounded-control text-on-surface-variant',
        'transition-colors duration-150 hover:text-on-surface disabled:opacity-60',
        variant === 'outline'
          ? 'border border-outline-variant bg-surface-lowest hover:bg-surface-container'
          : 'hover:bg-surface-low',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
