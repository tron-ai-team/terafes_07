import React from 'react';
import { useApp } from '../../context/AppContext';

const OPTIONS = [
  { code: 'en' as const, label: 'A', ariaLabel: 'English', title: 'English' },
  { code: 'ja' as const, label: 'あ', ariaLabel: '日本語', title: '日本語' },
];

interface LanguageSegmentedControlProps {
  id?: string;
  className?: string;
}

/**
 * Compact [A] [あ] language segmented control.
 * Uses the shared AppContext language state — no duplicate language state.
 */
export const LanguageSegmentedControl: React.FC<LanguageSegmentedControlProps> = ({
  id = 'tron-language-segmented',
  className = '',
}) => {
  const { selectedLanguage, setSelectedLanguage } = useApp();

  return (
    <div
      id={id}
      role="group"
      aria-label="Language / 言語"
      className={`inline-flex items-center p-0.5 rounded-full bg-white border border-[#E2EEF8] shadow-2xs ${className}`}
    >
      {OPTIONS.map((option) => {
        const isActive = selectedLanguage === option.code;
        return (
          <button
            key={option.code}
            type="button"
            aria-label={option.ariaLabel}
            aria-pressed={isActive}
            title={option.title}
            onClick={() => setSelectedLanguage(option.code)}
            className={`min-w-[30px] h-7 px-2.5 rounded-full text-xs font-bold transition-all duration-200 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 ${
              isActive
                ? 'bg-gradient-to-r from-[#008CFF] to-[#0066FF] text-white shadow-[0_2px_8px_rgba(37,99,235,0.32)]'
                : 'text-slate-600 hover:text-[#071638] hover:bg-blue-50'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
};
