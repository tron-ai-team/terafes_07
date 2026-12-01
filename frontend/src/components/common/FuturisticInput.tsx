import { useApp } from '../../context/AppContext';
import React, { useState, useId } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface FuturisticInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  icon?: React.ReactNode;
  isPassword?: boolean;
  error?: string;
}

export const FuturisticInput: React.FC<FuturisticInputProps> = ({
  label,
  icon,
  isPassword = false,
  error,
  className = '',
  type = 'text',
  id,
  ...props
}) => {
  const { uiLocale } = useApp();
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [showPassword, setShowPassword] = useState(false);

  const inputType = isPassword ? (showPassword ? 'text' : 'password') : type;

  return (
    <div className="w-full space-y-1.5 text-left">
      {label && (
        <label htmlFor={inputId} className="block text-sm font-medium text-tron-muted">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {icon && (
          <div className="absolute left-3.5 text-tron-muted pointer-events-none flex items-center justify-center">
            {icon}
          </div>
        )}
        <input
          id={inputId}
          type={inputType}
          aria-invalid={!!error || undefined}
          aria-describedby={error ? inputId + '-error' : undefined}
          className={`
            w-full rounded-xl bg-tron-surface border border-tron-line text-tron-ink text-sm placeholder:text-tron-muted
            transition-all duration-200 outline-none
            ${icon ? 'pl-10' : 'pl-3.5'}
            ${isPassword ? 'pr-10' : 'pr-3.5'}
            py-2.5
            focus:border-[#008CFF] focus:ring-2 focus:ring-[#008CFF]/20 focus:bg-tron-surface
            ${error ? 'border-red-400 ring-1 ring-red-300' : ''}
            ${className}
          `}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? (uiLocale === 'ja' ? 'パスワードを隠す' : 'Hide password') : (uiLocale === 'ja' ? 'パスワードを表示' : 'Show password')}
            className="absolute right-1 inline-flex h-9 w-9 items-center justify-center rounded-md text-tron-muted hover:bg-tron-well"
          >
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        )}
      </div>
      {error && <p id={inputId + '-error'} className="text-xs text-tron-danger font-medium pl-1">{error}</p>}
    </div>
  );
};
