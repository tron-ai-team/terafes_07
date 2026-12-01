import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { TronLogo } from '../components/common/TronLogo';
import { FuturisticInput } from '../components/common/FuturisticInput';
import { NeonButton } from '../components/common/NeonButton';
import { User, Mail, Lock, Loader2 } from 'lucide-react';
import { CORE_API_URL } from '../config/api';
import { authApi } from '../services/httpClient';
import { consumeAuthReturnTo, storeAuthReturnTo } from '../utils/safeReturnTo';

type GoogleProviderState = 'LOADING' | 'AVAILABLE' | 'UNAVAILABLE' | 'ERROR';

export const AuthPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { login, register, isAuthenticated, isLoadingAuth, uiLocale } = useApp();

  const ja = uiLocale === 'ja';
  const signIn = ja ? 'ログイン' : 'Sign In';
  const signUp = ja ? 'アカウントを作成' : 'Create Account';
  const [mode, setMode] = useState<'signin' | 'signup'>(() => {
    return searchParams.get('mode') === 'signin' ? 'signin' : 'signup';
  });

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sessionNotice, setSessionNotice] = useState('');

  // Provider states: LOADING, AVAILABLE, UNAVAILABLE, ERROR
  const [googleState, setGoogleState] = useState<GoogleProviderState>('LOADING');

  // Preserve redirect parameter if present (sanitize against open redirects)
  useEffect(() => {
    const redirect = searchParams.get('redirect') || searchParams.get('returnTo');
    if (redirect) {
      storeAuthReturnTo(redirect);
    }
    if (searchParams.get('session') === 'expired') {
      setSessionNotice(ja ? 'ログインの有効期限が切れました。もう一度ログインしてください。' : 'Your session expired. Please sign in again to continue.');
      setMode('signin');
    }
  }, [searchParams, ja]);

  // Already signed-in users should not loop on the auth page
  useEffect(() => {
    if (!isLoadingAuth && isAuthenticated) {
      navigate(consumeAuthReturnTo('/chat'), { replace: true });
    }
  }, [isAuthenticated, isLoadingAuth, navigate]);

  // Check auth providers configuration on mount before rendering final Google state
  useEffect(() => {
    let isMounted = true;
    async function checkProviders() {
      try {
        const providers = await authApi.getProviders();
        if (isMounted) {
          if (providers.google?.enabled === true) {
            setGoogleState('AVAILABLE');
          } else {
            setGoogleState('UNAVAILABLE');
          }
        }
      } catch {
        if (isMounted) {
          setGoogleState('ERROR');
        }
      }
    }
    void checkProviders();
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    const urlMode = searchParams.get('mode');
    if (urlMode === 'signin' || urlMode === 'signup') {
      setMode(urlMode);
    }
  }, [searchParams]);

  const handleGoogleSignIn = () => {
    if (googleState !== 'AVAILABLE') return;
    // Canonical browser navigation directly to OAuth endpoint (DO NOT use fetch/XHR)
    window.location.href = `${CORE_API_URL}/oauth2/authorization/google`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email.trim()) {
      setError(ja ? 'メールアドレスを入力してください。' : 'Please enter your email address.');
      return;
    }
    if (!password) {
      setError(ja ? 'パスワードを入力してください。' : 'Please enter your password.');
      return;
    }

    if (mode === 'signup') {
      if (!fullName.trim()) {
        setError(ja ? '氏名を入力してください。' : 'Please enter your full name.');
        return;
      }
      if (password.length < 8) {
        setError(ja ? 'パスワードは8文字以上で入力してください。' : 'Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError(ja ? 'パスワードが一致しません。' : 'Passwords do not match.');
        return;
      }
      if (!agreedToTerms) {
        setError(ja ? '利用規約とプライバシーポリシーに同意してください。' : 'Please agree to the Terms & Privacy Policy.');
        return;
      }
    }

    setLoading(true);

    try {
      if (mode === 'signup') {
        await register(email.trim(), password, fullName.trim());
      } else {
        await login(email.trim(), password);
      }
      navigate(consumeAuthReturnTo('/chat'), { replace: true });
    } catch (err: any) {
      setError(ja
        ? (mode === 'signup' ? '登録に失敗しました。入力内容を確認してください。' : 'ログインできませんでした。入力内容を確認してください。')
        : err?.detail || 'Authentication failed. Check your details and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-[100dvh] flex items-center justify-center p-4 md:p-6 bg-tron-canvas overflow-x-clip">
      {/* Background Ambience */}
      <div
        className="fixed inset-0 pointer-events-none bg-cover bg-center select-none opacity-[0.12]"
        style={{ backgroundImage: `url('/assets/tron-bg.jpg')` }}
      />
      <div className="fixed inset-0 sci-fi-perspective-grid opacity-10 pointer-events-none" />
      <div className="fixed w-[680px] h-[680px] rounded-full bg-gradient-to-tr from-cyan-400/20 via-blue-500/15 to-transparent blur-3xl pointer-events-none" />

      {/* Centered Glass Authentication Card */}
      <div className="relative z-10 w-full max-w-[440px] rounded-3xl bg-tron-surface border border-tron-line p-4 sm:p-7 shadow-xl shadow-blue-500/10 text-center animate-in fade-in duration-300">
        {/* TRON AI Logo Emblem & Return Link */}
        <Link
          to="/"
          className="inline-flex flex-col items-center group mb-4 hover:opacity-90 transition-opacity focus:outline-hidden"
          title={uiLocale === 'ja' ? 'TRON AI のホームへ戻る' : 'Return to TRON AI homepage'}
        >
          <div className="flex justify-center mb-2">
            <TronLogo size="lg" />
          </div>
          <div className="flex items-center justify-center gap-1.5 font-display text-2xl font-black tracking-tight text-tron-ink group-hover:text-tron-ink-accent transition-colors">
            <span>TRON</span>
            <span className="text-tron-ink-accent">AI</span>
          </div>
        </Link>
        <h1 className="mb-4 font-display text-2xl font-semibold">{mode === 'signin' ? signIn : signUp}</h1>

        {/* Primary Action: Continue with Google */}
        <div className="space-y-2">
          <button
            type="button"
            disabled={googleState !== 'AVAILABLE'}
            onClick={handleGoogleSignIn}
            className={`w-full py-3 px-4 rounded-2xl flex items-center justify-center gap-3 font-semibold text-xs transition-all shadow-sm ${
              googleState === 'AVAILABLE'
                ? 'bg-tron-surface border border-tron-line text-tron-ink hover:bg-tron-well hover:shadow-md hover:border-blue-300 active:scale-[0.99] cursor-pointer'
                : googleState === 'LOADING'
                ? 'bg-tron-well border border-tron-line text-tron-muted cursor-wait'
                : 'bg-tron-well border border-tron-line text-tron-muted cursor-not-allowed opacity-75'
            }`}
          >
            {googleState === 'LOADING' ? (
              <Loader2 className="w-4 h-4 animate-spin text-tron-ink-accent shrink-0" />
            ) : (
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
            )}
            <span className="font-bold">
              {googleState === 'LOADING' ? (ja ? 'Google ログインを確認中…' : 'Checking Google sign-in…') : (ja ? 'Google で続ける' : 'Continue with Google')}
            </span>
          </button>

          {(googleState === 'UNAVAILABLE' || googleState === 'ERROR') && (
            <p className="text-[11px] text-tron-muted">
              {ja ? 'Google ログインは現在利用できません。' : 'Google sign-in is currently unavailable.'}
            </p>
          )}
        </div>

        {/* Divider */}
        <div className="relative my-4">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-tron-line" />
          </div>
          <div className="relative flex justify-center text-[10px] uppercase font-bold tracking-wider text-tron-muted">
            <span className="bg-tron-surface px-3">{ja ? 'またはメールアドレスで続ける' : 'or continue with email'}</span>
          </div>
        </div>

        {/* Segmented Pill Selector: Sign In / Create Account */}
        <div className="p-1 rounded-2xl bg-tron-well border border-tron-line flex items-center">
          <button
            type="button"
            aria-pressed={mode === 'signin'}
            onClick={() => {
              setMode('signin');
              setError('');
            }}
            className={`
              flex-1 py-2 text-xs font-semibold rounded-xl transition-all duration-200
              ${mode === 'signin'
                ? 'bg-tron-selected text-tron-ink-accent'
                : 'text-tron-muted hover:text-tron-ink'
              }
            `}
          >
            {signIn}
          </button>
          <button
            type="button"
            aria-pressed={mode === 'signup'}
            onClick={() => {
              setMode('signup');
              setError('');
            }}
            className={`
              flex-1 py-2 text-xs font-semibold rounded-xl transition-all duration-200
              ${mode === 'signup'
                ? 'bg-tron-selected text-tron-ink-accent'
                : 'text-tron-muted hover:text-tron-ink'
              }
            `}
          >
            {signUp}
          </button>
        </div>

        {/* Auth Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5 text-left">
          {mode === 'signup' && (
            <FuturisticInput
              label={ja ? '氏名' : 'Full Name'}
              placeholder={ja ? '氏名を入力' : 'Enter your full name'}
              autoComplete="name"
              icon={<User className="w-4 h-4" />}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          )}

          <FuturisticInput
            label={ja ? 'メールアドレス' : 'Email Address'}
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            icon={<Mail className="w-4 h-4" />}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <FuturisticInput
            label={ja ? 'パスワード' : 'Password'}
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            isPassword
            placeholder={mode === 'signup' ? (ja ? '8文字以上で入力' : 'Create a password (min. 8 characters)') : (ja ? 'パスワードを入力' : 'Enter your password')}
            icon={<Lock className="w-4 h-4" />}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          {mode === 'signup' && (
            <FuturisticInput
              label={ja ? 'パスワードの確認' : 'Confirm Password'}
              autoComplete="new-password"
              isPassword
              placeholder={ja ? 'パスワードを再入力' : 'Confirm your password'}
              icon={<Lock className="w-4 h-4" />}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          )}

          {mode === 'signup' ? (
            <label className="flex items-center gap-2 text-left pt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={agreedToTerms}
                onChange={(e) => setAgreedToTerms(e.target.checked)}
                className="w-4 h-4 rounded border-tron-line text-tron-ink-accent focus:ring-blue-500 cursor-pointer"
              />
              <span className="text-[11px] text-tron-muted leading-tight">
                {ja ? '利用規約とプライバシーポリシーに同意します。' : 'I agree to the Terms and Privacy Policy.'}
              </span>
            </label>
          ) : null}

          {sessionNotice && !error && (
            <p className="text-xs text-tron-warning text-left font-medium bg-tron-warning-bg border border-amber-200 rounded-lg px-3 py-2">
              {sessionNotice}
            </p>
          )}
          {error && <p role="alert" className="text-xs text-tron-danger text-left font-medium">{error}</p>}

          <NeonButton
            type="submit"
            size="lg"
            isLoading={loading}
            className="w-full mt-2"
          >
            <span>{mode === 'signup' ? signUp : signIn}</span>

          </NeonButton>
        </form>

        {/* Bottom Switch Link */}
        <p className="mt-6 text-xs text-tron-muted">
          {mode === 'signup' ? (ja ? 'アカウントをお持ちの方 ' : 'Already have an account? ') : (ja ? 'アカウントをお持ちでない方 ' : 'Need an account? ')}
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'signup' ? 'signin' : 'signup');
              setError('');
            }}
            className="text-tron-ink-accent font-semibold hover:underline"
          >
            {mode === 'signup' ? signIn : signUp}
          </button>
        </p>

        {/* Guest Mode */}
        <div className="mt-4 pt-3 border-t border-tron-line">
          <Link
            to="/help"
            className="text-[11px] text-tron-muted hover:text-tron-ink transition-colors"
          >
            {ja ? 'ヘルプを見る' : 'Browse help'}
          </Link>
        </div>
      </div>
    </div>
  );
};
