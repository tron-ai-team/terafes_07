import React from "react";
import { motion } from "framer-motion";
import {
  AiChatIcon,
  AiVoiceIcon,
  InterviewPracticeIcon,
  CreateCvIcon,
  RefinedArrowRight,
} from "./TronIcons";
import { useTranslation } from "../../hooks/useTranslation";

interface CinematicFeatureCardProps {
  id: string;
  icon: React.ReactNode;
  iconBgClass: string;
  title: string;
  description: string;
  onClick: () => void;
  className?: string;
  delay?: number;
}

export const CinematicFeatureCard: React.FC<CinematicFeatureCardProps> = ({
  id,
  icon,
  iconBgClass,
  title,
  description,
  onClick,
  className = "",
  delay = 0,
}) => {
  return (
    <motion.button
      type="button"
      id={`tron-feature-card-${id}`}
      onClick={onClick}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay, ease: [0.16, 1, 0.3, 1] }}
      whileHover={{ y: -2.5, scale: 1.012 }}
      whileTap={{ scale: 0.985 }}
      className={`group relative w-full h-full flex flex-col justify-between cursor-pointer rounded-[20px]
                 tron-liquid-card p-3.5 sm:p-4 text-left
                 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 ${className}`}
    >
      {/* Specular glass reflection along top edge */}
      <div className="absolute inset-x-5 top-0 h-[1px] bg-gradient-to-r from-transparent via-white to-transparent pointer-events-none" />

      {/* Header Row: Colored Icon + Title + Arrow */}
      <div className="flex items-center gap-2 sm:gap-2.5 w-full">
        <div
          className={`flex h-8 w-8 sm:h-9 sm:w-9 xl:h-10 xl:w-10 shrink-0 items-center justify-center rounded-[12px] sm:rounded-[13px] text-white transition-all duration-300 ${iconBgClass}`}
        >
          {icon}
        </div>

        <h3 className="flex-1 min-w-0 text-[13px] sm:text-[13.5px] xl:text-[14.5px] font-bold text-slate-900 group-hover:text-blue-600 transition-colors leading-tight font-heading">
          {title}
        </h3>

        <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-white/85 border border-slate-200/80 text-slate-400 group-hover:bg-blue-600 group-hover:border-blue-600 group-hover:text-white transition-all duration-200 flex items-center justify-center shrink-0 shadow-2xs group-hover:shadow-[0_4px_14px_rgba(37,99,235,0.35)]">
          <div className="transform group-hover:translate-x-0.5 transition-transform duration-200">
            <RefinedArrowRight size={12} className="stroke-[2.2]" />
          </div>
        </div>
      </div>

      {/* Description */}
      <p className="mt-2.5 text-[11.5px] sm:text-xs leading-snug text-slate-600 group-hover:text-slate-700 transition-colors">
        {description}
      </p>
    </motion.button>
  );
};

interface CinematicFeatureCardsColumnProps {
  onNavigate: (route: string) => void;
}

export const CinematicFeatureCardsColumn: React.FC<CinematicFeatureCardsColumnProps> = ({
  onNavigate,
}) => {
  const { lang } = useTranslation();
  const isJa = lang === "ja";

  const cards = [
    {
      id: "chat",
      icon: <AiChatIcon size={20} className="stroke-[2]" />,
      iconBgClass:
        "bg-gradient-to-br from-blue-500 to-cyan-500 shadow-[0_6px_18px_rgba(37,99,235,0.32)] group-hover:shadow-[0_8px_22px_rgba(0,180,255,0.45)]",
      title: "AI Chat",
      description: isJa
        ? "AIと対話して、質問・学習・プログラミングを即座に解決。"
        : "Ask, learn, and get answers instantly with conversational AI.",
      route: "/chat",
      delay: 0.06,
    },
    {
      id: "voice",
      icon: <AiVoiceIcon size={20} className="stroke-[2]" />,
      iconBgClass:
        "bg-gradient-to-br from-purple-500 via-purple-600 to-indigo-600 shadow-[0_6px_18px_rgba(147,51,234,0.32)] group-hover:shadow-[0_8px_22px_rgba(168,85,247,0.45)]",
      title: "AI Voice",
      description: isJa
        ? "自然な発音のAI音声で会話練習 (日英バイリンガル対応)。"
        : "Practice spoken conversation with natural-sounding AI voice.",
      route: "/voice",
      delay: 0.12,
    },
    {
      id: "interview",
      icon: <InterviewPracticeIcon size={20} className="stroke-[2]" />,
      iconBgClass:
        "bg-gradient-to-br from-pink-500 via-rose-500 to-pink-600 shadow-[0_6px_18px_rgba(236,72,153,0.32)] group-hover:shadow-[0_8px_22px_rgba(244,63,94,0.45)]",
      title: "Interview Practice",
      description: isJa
        ? "リアルな日本語面接シミュレーションと即時フィードバック。"
        : "Realistic Japanese job interview simulations with instant feedback.",
      route: "/career/interview",
      delay: 0.18,
    },
    {
      id: "cv",
      icon: <CreateCvIcon size={20} className="stroke-[2]" />,
      iconBgClass:
        "bg-gradient-to-br from-amber-500 via-orange-500 to-orange-600 shadow-[0_6px_18px_rgba(249,115,22,0.32)] group-hover:shadow-[0_8px_22px_rgba(251,146,60,0.45)]",
      title: "Create CV",
      description: isJa
        ? "日本のJIS規格履歴書・職務経歴書や英語Resumeを自動作成。"
        : "Generate a professional Japanese 履歴書 and English Resume.",
      route: "/career/cv-builder",
      delay: 0.24,
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 w-full z-20 items-stretch">
      {cards.map((card) => (
        <CinematicFeatureCard
          key={card.id}
          id={card.id}
          icon={card.icon}
          iconBgClass={card.iconBgClass}
          title={card.title}
          description={card.description}
          onClick={() => onNavigate(card.route)}
          delay={card.delay}
        />
      ))}
    </div>
  );
};

// Backward compatibility exports
export const LeftFeatureCards = CinematicFeatureCardsColumn;
export const RightFeatureCards = CinematicFeatureCardsColumn;

export default CinematicFeatureCard;
