import React from 'react';

interface GlassCardProps {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  hoverEffect?: boolean;
}

export const GlassCard: React.FC<GlassCardProps> = ({
  children,
  className = '',
  onClick,
  hoverEffect = false,
}) => {
  return (
    <div
      onClick={onClick}
      className={`
        tron-panel relative
        transition-all duration-300
        ${hoverEffect ? 'hover:border-[#008CFF]/40 hover:bg-tron-raised cursor-pointer' : ''}
        ${className}
      `}
    >
      {children}
    </div>
  );
};
