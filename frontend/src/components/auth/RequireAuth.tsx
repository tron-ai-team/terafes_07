import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Loader2, Lock, LogIn, UserPlus } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { GlassCard } from '../common/GlassCard';
import { TronLogo } from '../common/TronLogo';
import { sanitizeReturnTo, storeAuthReturnTo } from '../../utils/safeReturnTo';

interface RequireAuthProps {
  children: React.ReactNode;
  /** Short feature name for copy, e.g. "AI Chat" */
  featureName?: string;
  featureNameJa?: string;
}

/**
 * Route guard for core authenticated features.
 * Distinguishes auth-loading vs guest (sign-in required) — never shows 404.
 */
export const RequireAuth: React.FC<RequireAuthProps> = ({
  children,
  featureName = 'this feature',
  featureNameJa,
}) => {
  const { isAuthenticated, isLoadingAuth, uiLanguage } = useApp();
  const location = useLocation();
  const ja = uiLanguage === 'ja';

  if (isLoadingAuth) {
    return (
      <div className="flex-1 flex items-center justify-center py-16 px-4">
        <div className="flex flex-col items-center gap-3 text-tron-muted">
          <Loader2 className="w-8 h-8 text-tron-ink-accent animate-spin" aria-hidden />
          <p className="text-xs font-medium">
            {ja ? 'セッションを確認しています…' : 'Checking your session…'}
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    const returnPath = sanitizeReturnTo(
      `${location.pathname}${location.search || ''}`,
    );
    storeAuthReturnTo(returnPath);
    const signInHref = `/auth?mode=signin&returnTo=${encodeURIComponent(returnPath)}`;
    const signUpHref = `/auth?mode=signup&returnTo=${encodeURIComponent(returnPath)}`;
    const displayName = ja
      ? featureNameJa || featureName
      : featureName;

    return (
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-1 py-3 sm:px-4 sm:py-6">
        <GlassCard className="max-w-md w-full p-4 text-center sm:p-7 space-y-5">
          <div className="flex justify-center">
            <TronLogo size="lg" />
          </div>
          <div className="w-12 h-12 rounded-2xl bg-tron-selected text-tron-ink-accent border border-tron-line flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" aria-hidden />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-extrabold text-tron-ink font-display tracking-tight">
              {ja ? 'ログインが必要です' : 'Sign in required'}
            </h1>
            <p className="text-sm text-tron-muted leading-relaxed">
              {ja
                ? `${displayName}を利用するにはログインしてください。`
                : `Please sign in to use ${displayName}.`}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-1">
            <Link to={signInHref} className="tron-primary">
              <LogIn className="h-4 w-4" aria-hidden="true" />{ja ? 'ログイン' : 'Sign in'}
            </Link>
            <Link to={signUpHref} className="tron-control inline-flex gap-2">
              <UserPlus className="h-4 w-4" aria-hidden="true" />{ja ? 'アカウント作成' : 'Create account'}
            </Link>
          </div>
          <Link
            to="/"
            className="inline-block text-xs font-semibold text-tron-ink-accent hover:text-tron-ink-accent pt-1"
          >
            {ja ? 'ホームに戻る' : 'Return to Home'}
          </Link>
        </GlassCard>
      </div>
    );
  }

  return <>{children}</>;
};
