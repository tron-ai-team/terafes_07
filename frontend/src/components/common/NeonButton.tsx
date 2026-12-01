import React from 'react';
import { Loader2 } from 'lucide-react';

interface NeonButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  icon?: React.ReactNode;
}

export const NeonButton: React.FC<NeonButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  icon,
  className = '',
  disabled,
  ...props
}) => {
  const sizeClasses = {
    sm: 'px-3.5 py-1.5 text-xs rounded-xl font-medium',
    md: 'px-5 py-2.5 text-sm rounded-2xl font-semibold',
    lg: 'px-6 py-3.5 text-base rounded-2xl font-semibold',
  };

  const variantClasses = {
    primary:
      'bg-[rgb(var(--tron-primary))] text-white hover:brightness-110 active:scale-[0.98]',
    secondary:
      'bg-tron-surface text-tron-ink border border-tron-line shadow-sm hover:bg-tron-surface hover:border-[#008CFF]/30 hover:text-tron-ink-accent active:scale-[0.98]',
    ghost:
      'bg-transparent text-tron-muted hover:bg-tron-selected hover:text-tron-ink-accent active:scale-[0.98]',
    danger:
      'bg-tron-danger-bg text-tron-danger border border-red-200 hover:bg-tron-danger-bg active:scale-[0.98]',
  };

  return (
    <button
      disabled={disabled || isLoading}
      className={`
        inline-flex items-center justify-center gap-2 transition-all duration-200 select-none
        disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none
        ${sizeClasses[size]}
        ${variantClasses[variant]}
        ${className}
      `}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="w-4 h-4 animate-spin text-current" />
      ) : (
        icon && <span className="shrink-0">{icon}</span>
      )}
      <span>{children}</span>
    </button>
  );
};
