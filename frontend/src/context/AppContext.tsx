import { createConversationId } from '../utils/conversationId';
import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { UserProfile } from '../types/user';
import { InterviewConfig, InterviewAnalysisResult } from '../types/interview';
import { ChatMessage, ChatSession, SearchMode } from '../types/chat';
import { AiProfile, AiProfileDefinition, AiMode, UltraCreditsInfo } from '../types/aiProfile';
import {
  AI_MODE_STORAGE_KEY,
  ULTRA_CREDITS_STORAGE_KEY,
  DEFAULT_ULTRA_CREDITS,
  ULTRA_CREDIT_COSTS,
  mapAiModeToBackendProfile,
} from '../config/aiModes';
import {
  AI_POOL_STORAGE_KEY,
  AiPoolId,
  normalizeToPool,
  poolToLegacyMode,
} from '../config/aiPools';
import { requestAssistantReply } from '../services/chatClient';
import {
  authApi,
  apiClient,
  setAccessToken as setHttpAccessToken,
  refreshSessionSingleFlight,
  setAuthSessionInvalidHandler,
  scheduleProactiveAccessTokenRefresh,
  ensureFreshAccessToken,
  type AuthResponse,
} from '../services/httpClient';
import { CORE_API_URL } from '../config/api';

import {
  SupportedLanguage,
  UILocale,
  resolveLanguage,
  isSupportedLanguage,
  resolveInterviewLanguage,
  LANGUAGE_STORAGE_KEY,
  LEGACY_LANGUAGE_STORAGE_KEY,
} from '../utils/languageResolver';
import { getTranslation, TranslationSchema } from '../locales';
import { useTheme, type Theme } from './useTheme';

export type { SupportedLanguage, UILocale };

export interface Toast {
  id: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
}

export type AppMode = 'chat' | 'voice' | 'workspace' | 'career' | 'interview' | 'agent';

interface AppContextType {
  user: UserProfile | null;
  setUser: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  accessToken: string | null;
  isAuthenticated: boolean;
  isLoadingAuth: boolean;
  refreshAuth: () => Promise<boolean>;
  setAuthSession: (accessToken: string, user: any) => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, displayName?: string) => Promise<void>;
  logout: () => Promise<void>;
  toasts: Toast[];
  addToast: (message: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
  removeToast: (id: string) => void;

  // Unified Language Experience
  t: TranslationSchema;
  theme: Theme;
  preferencesSyncFailed: boolean;
  standaloneVoiceMode: 'auto' | 'manual';
  setStandaloneVoiceMode: (mode: 'auto' | 'manual') => void;
  setTheme: (theme: Theme) => void;
  selectedLanguage: SupportedLanguage;
  setSelectedLanguage: (lang: SupportedLanguage) => void;
  uiLocale: UILocale;
  aiLanguage: SupportedLanguage;
  uiLanguage: UILocale; // Backward compatibility alias
  setUiLanguage: (lang: SupportedLanguage) => void; // Backward compatibility alias
  searchMode: SearchMode;
  setSearchMode: (mode: SearchMode) => void;
  interviewConfig: InterviewConfig;
  setInterviewConfig: React.Dispatch<React.SetStateAction<InterviewConfig>>;
  lastAnalysis: InterviewAnalysisResult | null;
  setLastAnalysis: (analysis: InterviewAnalysisResult | null) => void;
  activeMode: AppMode;
  setActiveMode: (mode: AppMode) => void;

  // Chat Mode Management
  chatSessions: ChatSession[];
  activeChatId: string | null;
  activeChatMessages: ChatMessage[];
  isChatSending: boolean;
  chatNotice: string | null;
  isLoadingChat: boolean;
  chatHistoryFailed: boolean;
  retryChatHistory: () => void;
  createNewChat: () => string;
  selectChat: (sessionId: string) => void;
  deleteChat: (sessionId: string) => Promise<void>;
  /** Returns true when an assistant reply was stored; false on validation/send failure. */
  sendChatMessage: (content: string) => Promise<boolean>;

  // Backend Connectivity Status
  backendStatus: 'checking' | 'connected' | 'offline';
  backendMessage: string;
  checkBackendHealth: () => Promise<void>;

  // Universal AI Profile & Centralized AI Mode System
  selectedAiMode: AiMode;
  setSelectedAiMode: (mode: AiMode) => void;
  /** Public QUICK / BALANCED / DEEP experience, shared by every selector. */
  selectedAiPool: AiPoolId;
  setSelectedAiPool: (pool: AiPoolId) => void;
  ultraCredits: UltraCreditsInfo;
  consumeUltraCredit: (required?: number) => boolean;
  resetUltraCredits: () => void;
  isUltraLimitModalOpen: boolean;
  setUltraLimitModalOpen: (open: boolean) => void;
  isAdvancedAiModalOpen: boolean;
  setAdvancedAiModalOpen: (open: boolean) => void;

  aiProfiles: AiProfileDefinition[];
  preferredAiProfile: AiProfile;
  setPreferredAiProfile: (profile: AiProfile) => void;
  updateSessionProfile: (sessionId: string, profile: AiProfile) => void;
  loadAiProfiles: () => Promise<void>;
}

const defaultInterviewConfig: InterviewConfig = {
  companyName: 'LINEヤフー株式会社 (LY Corporation)',
  companyNameJa: 'LINEヤフー株式会社',
  jobPosition: 'Software Engineer (Backend)',
  jobPositionJa: 'ソフトウェアエンジニア (バックエンド)',
  jobDescription: 'Java / Go / 分散システム開発およびAPI設計',
  industry: 'IT / Webサービス',
  language: 'japanese',
  type: 'technical',
  difficulty: 'PROFESSIONAL',
  mode: 'manual',
  questionCount: 5,
  aiProfile: 'SMART',
};

function mapChatMessages(messages: any[]): ChatMessage[] {
  return messages.map((message) => ({
    id: 'msg-' + message.id,
    role: message.role,
    content: message.content,
    language: message.language,
    createdAt: message.createdAt || new Date().toISOString(),
  }));
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [accessToken, setAccessTokenState] = useState<string | null>(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);

  const { theme, setTheme } = useTheme();
  const [preferencesSyncFailed, setPreferencesSyncFailed] = useState(false);
  const pendingPreferenceSave = useRef(Promise.resolve());
  const preferenceOwner = useRef<UserProfile['id'] | undefined>(undefined);
  const [standaloneVoiceMode, setVoiceMode] = useState<'auto' | 'manual'>(() => {
    try { if (localStorage.getItem('tron_voice_mode') === 'manual') return 'manual'; } catch {}
    return 'auto';
  });
  const setStandaloneVoiceMode = (mode: 'auto' | 'manual') => {
    setVoiceMode(mode);
    try { localStorage.setItem('tron_voice_mode', mode); } catch {}
  };
  const savePreferences = useCallback((change: { preferredLanguage?: string; preferredAiProfile?: string }) => {
    const account = preferenceOwner.current;
    if (account === undefined) return;
    pendingPreferenceSave.current = pendingPreferenceSave.current.then(async () => {
      if (preferenceOwner.current !== account) return;
      try {
        await authApi.updateSettings(change);
        if (preferenceOwner.current === account) setPreferencesSyncFailed(false);
      } catch {
        if (preferenceOwner.current === account) setPreferencesSyncFailed(true);
      }
    });
  }, []);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [selectedLanguage, setSelectedLanguageState] = useState<SupportedLanguage>(() => {
    try {
      const saved =
        localStorage.getItem(LANGUAGE_STORAGE_KEY) ||
        localStorage.getItem(LEGACY_LANGUAGE_STORAGE_KEY);
      if (saved && isSupportedLanguage(saved)) {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'ja';
  });

  const languageResolution = resolveLanguage(selectedLanguage);
  const uiLocale = languageResolution.uiLocale;
  const aiLanguage = languageResolution.aiLanguage;
  const t = getTranslation(selectedLanguage);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      document.documentElement.lang = selectedLanguage;
    }
  }, [selectedLanguage]);

  const [searchMode, setSearchMode] = useState<SearchMode>('auto');
  const [interviewConfig, setInterviewConfig] = useState<InterviewConfig>(() => ({
    ...defaultInterviewConfig,
    language: resolveInterviewLanguage(selectedLanguage),
  }));
  const [lastAnalysis, setLastAnalysis] = useState<InterviewAnalysisResult | null>(null);
  const [activeMode, setActiveMode] = useState<AppMode>('chat');

  // Chat Mode State
  const [chatSessions, setChatSessions] = useState<ChatSession[]>([]);
  const [activeChatId, setActiveChatId] = useState(() => createConversationId('session'));
  const [isChatSending, setIsChatSending] = useState(false);
  const [chatNotice, setChatNotice] = useState<string | null>(null);
  const [historyRetry, setHistoryRetry] = useState(0);
  const [failedHistoryId, setFailedHistoryId] = useState<string | null>(null);

  // Backend Health Status
  const [backendStatus, setBackendStatus] = useState<'checking' | 'connected' | 'offline'>('checking');
  const [backendMessage, setBackendMessage] = useState('Connecting to TRON AI…');

  // Centralized AI Mode State (FAST | SMART | CLOUD | ULTRA | AUTO)
  const [selectedAiMode, setSelectedAiModeState] = useState<AiMode>(() => {
    try {
      const saved = localStorage.getItem(AI_MODE_STORAGE_KEY);
      if (saved && ['AUTO', 'FAST', 'SMART', 'CLOUD', 'ULTRA'].includes(saved)) {
        return saved as AiMode;
      }
    } catch {}
    return 'SMART';
  });

  // Public AI experience pool (QUICK | BALANCED | DEEP) — the single source of truth
  // for the top navigation and the chat composer selectors.
  const [selectedAiPool, setSelectedAiPoolState] = useState<AiPoolId>(() => {
    try {
      const savedPool = localStorage.getItem(AI_POOL_STORAGE_KEY);
      if (savedPool) return normalizeToPool(savedPool);
      const legacy = localStorage.getItem(AI_MODE_STORAGE_KEY);
      if (legacy) return normalizeToPool(legacy);
    } catch {}
    return 'BALANCED';
  });

  // Daily Ultra Credits State (3 of 5 remaining by default, survives reload)
  const [ultraCredits, setUltraCreditsState] = useState<UltraCreditsInfo>(() => {
    try {
      const saved = localStorage.getItem(ULTRA_CREDITS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed?.remaining === 'number' && typeof parsed?.total === 'number') {
          return parsed;
        }
      }
    } catch {}
    return DEFAULT_ULTRA_CREDITS;
  });

  const [isUltraLimitModalOpen, setUltraLimitModalOpen] = useState(false);
  const [isAdvancedAiModalOpen, setAdvancedAiModalOpen] = useState(false);

  // Universal AI Profile System State
  const [aiProfiles, setAiProfiles] = useState<AiProfileDefinition[]>([
    { id: 'QUICK', displayName: 'Quick', description: 'Fast everyday responses.', available: true },
    { id: 'BALANCED', displayName: 'Balanced', description: 'Balanced intelligence and speed.', available: true },
    { id: 'DEEP', displayName: 'Deep', description: 'Advanced reasoning.', available: true },
  ]);
  const [preferredAiProfile, setPreferredAiProfileState] = useState<AiProfile>('BALANCED');

  const setSelectedAiMode = useCallback(
    (mode: AiMode) => {
      const pool = normalizeToPool(mode);
      setSelectedAiModeState(poolToLegacyMode(pool) as AiMode);
      setSelectedAiPoolState(pool);
      try {
        localStorage.setItem(AI_MODE_STORAGE_KEY, mode);
        localStorage.setItem(AI_POOL_STORAGE_KEY, pool);
      } catch {}

      const mappedProfile = mapAiModeToBackendProfile(pool) as AiProfile;
      setPreferredAiProfileState(mappedProfile);

      if (user && accessToken) {
        savePreferences({ preferredAiProfile: pool });
      }
    },
    [user, accessToken, savePreferences]
  );

  const setSelectedAiPool = useCallback(
    (pool: AiPoolId) => {
      const normalized = normalizeToPool(pool);
      setSelectedAiPoolState(normalized);
      setSelectedAiModeState(poolToLegacyMode(normalized) as AiMode);
      setPreferredAiProfileState(normalized);
      try {
        localStorage.setItem(AI_POOL_STORAGE_KEY, normalized);
        localStorage.setItem(AI_MODE_STORAGE_KEY, poolToLegacyMode(normalized));
      } catch {}
      if (user && accessToken) {
        savePreferences({ preferredAiProfile: normalized });
      }
    },
    [user, accessToken, savePreferences]
  );

  const setPreferredAiProfile = (profile: AiProfile) => {
    setPreferredAiProfileState(profile);
    const pool = normalizeToPool(profile);
    setSelectedAiPoolState(pool);
    setSelectedAiModeState(poolToLegacyMode(pool) as AiMode);

    if (user && accessToken) {
      savePreferences({ preferredAiProfile: profile });
    }
  };

  const consumeUltraCredit = useCallback(
    (required = 1): boolean => {
      if (ultraCredits.remaining < required) {
        setUltraLimitModalOpen(true);
        return false;
      }
      const updated: UltraCreditsInfo = {
        ...ultraCredits,
        remaining: Math.max(0, ultraCredits.remaining - required),
      };
      setUltraCreditsState(updated);
      try {
        localStorage.setItem(ULTRA_CREDITS_STORAGE_KEY, JSON.stringify(updated));
      } catch {}
      return true;
    },
    [ultraCredits]
  );

  const resetUltraCredits = useCallback(() => {
    setUltraCreditsState(DEFAULT_ULTRA_CREDITS);
    try {
      localStorage.setItem(ULTRA_CREDITS_STORAGE_KEY, JSON.stringify(DEFAULT_ULTRA_CREDITS));
    } catch {}
  }, []);

  const loadAiProfiles = useCallback(async () => {
    try {
      const data = await apiClient.getAiProfiles();
      if (data && Array.isArray(data.profiles) && data.profiles.length > 0) {
        setAiProfiles(data.profiles);
      }
    } catch {
      // Keep sensible default profiles if endpoint temporarily offline
    }
  }, []);

  const setSelectedLanguage = useCallback(
    (lang: SupportedLanguage) => {
      setSelectedLanguageState(lang);
      try {
        localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
        localStorage.setItem(LEGACY_LANGUAGE_STORAGE_KEY, lang);
      } catch {}

      // Keep default interview config in sync with global selection
      setInterviewConfig((prev) => ({
        ...prev,
        language: resolveInterviewLanguage(lang),
      }));

      if (user && accessToken) {
        savePreferences({ preferredLanguage: lang });
      }
    },
    [user, accessToken, savePreferences]
  );

  // Alias for backward compatibility
  const setUiLanguage = setSelectedLanguage;
  const uiLanguage = uiLocale;

  const addToast = useCallback((message: string, type: 'info' | 'success' | 'warning' | 'error' = 'info') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const markBackendConnected = useCallback((message?: string) => {
    setBackendStatus('connected');
    setBackendMessage(message || 'Connected to TRON Core');
  }, []);

  /**
   * Connectivity probe uses /health/ready (DB + storage only) instead of the heavy
   * /health endpoint that also probes Ollama/STT/TTS and often exceeds client timeouts.
   * Distinguishes initializing (checking) from true offline so the UI never flashes
   * OFFLINE merely because auth/health hydration has not finished.
   */
  const checkBackendHealth = useCallback(async () => {
    setBackendStatus((prev) => (prev === 'connected' ? 'connected' : 'checking'));
    const attempt = async (): Promise<boolean> => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);
      try {
        const res = await fetch(`${CORE_API_URL}/health/ready`, {
          method: 'GET',
          signal: controller.signal,
          credentials: 'include',
        });
        clearTimeout(timeoutId);
        if (res.ok) {
          const data = await res.json().catch(() => ({} as Record<string, unknown>));
          const db = data?.database === 'reachable' ? 'database ready' : 'ready';
          markBackendConnected(`Connected to TRON Core (${db})`);
          return true;
        }
        // Fallback: full /health may still prove the API process is up
        const full = await fetch(`${CORE_API_URL}/health`, {
          method: 'GET',
          credentials: 'include',
        });
        if (full.ok) {
          markBackendConnected('Connected to TRON Core (ready)');
          return true;
        }
        return false;
      } catch {
        clearTimeout(timeoutId);
        return false;
      }
    };

    const first = await attempt();
    if (first) return;
    // One quick retry for transient wake/network blips after browser sleep
    await new Promise((r) => setTimeout(r, 400));
    const second = await attempt();
    if (!second) {
      setBackendStatus('offline');
      setBackendMessage('TRON Core backend unreachable. Check API connectivity.');
    }
  }, [markBackendConnected]);

  // Helper to load persistent sessions and settings
  const loadUserData = useCallback(async () => {
    try {
      const settings = await authApi.getSettings();
      if (settings.preferredLanguage && isSupportedLanguage(settings.preferredLanguage)) {
        const language = settings.preferredLanguage;
        setSelectedLanguageState(language);
        setInterviewConfig((previous) => ({ ...previous, language: resolveInterviewLanguage(language) }));
        try { localStorage.setItem(LANGUAGE_STORAGE_KEY, language); } catch {}
      }
      if (settings.preferredAiProfile) {
        const pool = normalizeToPool(settings.preferredAiProfile);
        setSelectedAiPoolState(pool);
        setSelectedAiModeState(poolToLegacyMode(pool));
        setPreferredAiProfileState(pool);
        try { localStorage.setItem(AI_POOL_STORAGE_KEY, pool); } catch {}
      }
    } catch {
      // ignore
    }

    try {
      const remoteSessions = await authApi.getChatSessions();
      if (Array.isArray(remoteSessions) && remoteSessions.length > 0) {
        const mappedSessions: ChatSession[] = remoteSessions.map((rs: any) => ({
          id: rs.clientSessionId || `session-${rs.id}`,
          title: rs.title || 'Conversation',
          createdAt: rs.createdAt || new Date().toISOString(),
          updatedAt: rs.updatedAt || new Date().toISOString(),
          aiProfile: (rs.aiProfile as AiProfile) || 'FAST',
          modelId: rs.modelId,
          modelDisplayName: rs.modelDisplayName,
          locked: rs.locked !== undefined ? rs.locked : (Array.isArray(rs.messages) && rs.messages.length > 0),
          persisted: true,
          historyLoaded: Array.isArray(rs.messages),
          messages: Array.isArray(rs.messages) ? mapChatMessages(rs.messages) : [],
        }));
        setChatSessions(mappedSessions);
        setActiveChatId(mappedSessions[0].id);
      }
    } catch {
      // ignore
    }
  }, []);

  const clearClientAuthState = useCallback((options?: { toast?: string; redirectToLogin?: boolean }) => {
    preferenceOwner.current = undefined;
    setPreferencesSyncFailed(false);
    setUser(null);
    setAccessTokenState(null);
    setHttpAccessToken(null);
    setIsLoadingAuth(false);
    setChatSessions([]);
    setIsChatSending(false);
    setActiveChatId(createConversationId('session'));
    if (options?.toast) {
      addToast(options.toast, 'warning');
    }
    if (options?.redirectToLogin && typeof window !== 'undefined') {
      const path = window.location.pathname || '/';
      const isPublic =
        path === '/' ||
        path.startsWith('/auth') ||
        path.startsWith('/login') ||
        path.startsWith('/register');
      if (!isPublic) {
        // Soft open-redirect guard: only encode root-relative paths from this origin.
        const candidate = path + (window.location.search || '');
        const safe =
          candidate.startsWith('/') &&
          !candidate.startsWith('//') &&
          !candidate.toLowerCase().includes('javascript:')
            ? candidate
            : '/chat';
        const returnTo = encodeURIComponent(safe);
        window.location.href = `/auth?session=expired&returnTo=${returnTo}`;
      }
    }
  }, [addToast]);

  const scheduleTokenLifecycle = useCallback(() => {
    scheduleProactiveAccessTokenRefresh(async () => {
      try {
        const refreshed = await refreshSessionSingleFlight();
        setAccessTokenState(refreshed.accessToken);
        setHttpAccessToken(refreshed.accessToken, refreshed.expiresIn);
        scheduleTokenLifecycle();
        return refreshed;
      } catch {
        return null;
      }
    });
  }, []);

  const applyAuthResponse = useCallback(
    async (
      authData: AuthResponse,
      options?: { toast?: string; loadData?: boolean; refreshHealth?: boolean }
    ) => {
      const profile: UserProfile = {
        id: authData.user.id,
        name: authData.user.displayName || authData.user.email.split('@')[0],
        email: authData.user.email,
        targetRole: 'Backend Engineer',
        jlptLevel: 'N2',
        isAuthenticated: true,
        authProviders: authData.user.authProviders || ['PASSWORD'],
        role: authData.user.role,
      };
      preferenceOwner.current = profile.id;
      setUser(profile);
      setAccessTokenState(authData.accessToken);
      setHttpAccessToken(authData.accessToken, authData.expiresIn);
      setIsLoadingAuth(false);
      // Successful auth proves the API is reachable — avoid OFFLINE flash before health settles.
      markBackendConnected('Connected to TRON Core (authenticated)');
      scheduleTokenLifecycle();
      if (options?.toast) {
        addToast(options.toast, 'success');
      }
      if (options?.loadData !== false) {
        await loadUserData();
      }
      if (options?.refreshHealth !== false) {
        void checkBackendHealth();
      }
    },
    [addToast, checkBackendHealth, loadUserData, markBackendConnected, scheduleTokenLifecycle]
  );

  // Sync HTTP-layer session invalidation into React auth state (idle / expired refresh).
  useEffect(() => {
    setAuthSessionInvalidHandler((reason) => {
      clearClientAuthState({
        toast: reason?.includes('Session') || reason?.includes('expired') || reason?.includes('refresh')
          ? 'Your session expired. Please sign in again.'
          : 'Your session is no longer valid. Please sign in again.',
        redirectToLogin: true,
      });
    });
    return () => setAuthSessionInvalidHandler(null);
  }, [clearClientAuthState]);

  // After browser sleep / tab focus: refresh token if near expiry and re-check connectivity.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      void (async () => {
        const token = await ensureFreshAccessToken();
        if (token) {
          setAccessTokenState(token);
          scheduleTokenLifecycle();
          markBackendConnected('Connected to TRON Core (resumed)');
        }
        void checkBackendHealth();
      })();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [checkBackendHealth, markBackendConnected, scheduleTokenLifecycle]);

  // On mount: attempt silent refresh using HttpOnly cookie (except on /auth/callback where AuthCallbackPage owns bootstrap)
  useEffect(() => {
    let isMounted = true;
    async function initAuth() {
      // Requirement 7: Coordinate initialization. On /auth/callback, AuthCallbackPage owns session bootstrap
      if (typeof window !== 'undefined' && window.location.pathname.startsWith('/auth/callback')) {
        if (isMounted) setIsLoadingAuth(false);
        return;
      }

      try {
        const authData = await refreshSessionSingleFlight();
        if (isMounted && authData?.user) {
          await applyAuthResponse(authData, { loadData: true, refreshHealth: true });
        }
      } catch {
        // Unauthenticated visitor (guest mode)
        if (isMounted) {
          setUser(null);
          setAccessTokenState(null);
          setHttpAccessToken(null);
        }
      } finally {
        if (isMounted) setIsLoadingAuth(false);
      }
    }

    void initAuth();
    void checkBackendHealth();

    return () => {
      isMounted = false;
    };
    // Mount-once bootstrap; subsequent auth uses login/register/refreshAuth paths.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setAuthSession = async (token: string, userData: any) => {
    await applyAuthResponse(
      {
        accessToken: token,
        tokenType: 'Bearer',
        expiresIn: 900,
        user: userData,
      },
      { loadData: true, refreshHealth: true }
    );
  };

  const refreshAuth = async (): Promise<boolean> => {
    try {
      const authData = await refreshSessionSingleFlight();
      if (authData?.accessToken) {
        let meUser = authData.user;
        try {
          meUser = await authApi.getMe();
        } catch {
          // fallback to authData.user if /me fails
        }
        await applyAuthResponse(
          { ...authData, user: { ...authData.user, ...meUser } },
          { loadData: true, refreshHealth: false }
        );
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const login = async (email: string, password: string) => {
    const authData = await authApi.login(email, password);
    const name = authData.user.displayName || authData.user.email.split('@')[0];
    await applyAuthResponse(authData, {
      toast: `Welcome back to TRON AI, ${name}!`,
      loadData: true,
      refreshHealth: true,
    });
  };

  const register = async (email: string, password: string, displayName?: string) => {
    const authData = await authApi.register(email, password, displayName);
    const name = authData.user.displayName || displayName || authData.user.email.split('@')[0];
    await applyAuthResponse(authData, {
      toast: `Account created successfully! Welcome, ${name}!`,
      loadData: true,
      refreshHealth: true,
    });
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch {
      // ignore
    }
    preferenceOwner.current = undefined;
    setPreferencesSyncFailed(false);
    setUser(null);
    setAccessTokenState(null);
    setHttpAccessToken(null);
    setChatSessions([]);
    setIsChatSending(false);
    setActiveChatId(createConversationId('session'));
    addToast('Logged out successfully', 'info');
    if (typeof window !== 'undefined' && window.location.pathname !== '/') {
      window.location.href = '/';
    }
  };

  // Chat Actions
  const createNewChat = () => {
    const newId = createConversationId('session');
    const newSession: ChatSession = {
      id: newId,
      title: uiLocale === 'ja' ? '新規チャット' : 'New Conversation',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      aiProfile: selectedAiPool,
      locked: false,
      messages: [],
    };
    setChatSessions((prev) => [newSession, ...prev]);
    setActiveChatId(newId);
    setChatNotice(null);
    return newId;
  };

  const selectChat = (sessionId: string) => {
    setActiveChatId(sessionId);
    setChatNotice(null);
  };

  const deleteChat = async (sessionId: string) => {
    const owner = preferenceOwner.current;
    try {
      if (chatSessions.find((session) => session.id === sessionId)?.persisted) {
        await authApi.deleteChatSession(sessionId);
      }
      if (preferenceOwner.current !== owner) return;
      setChatSessions((previous) => previous.filter((session) => session.id !== sessionId));
      setActiveChatId((current) => current === sessionId ? createConversationId('session') : current);
      setChatNotice(null);
      addToast(uiLocale === 'ja' ? 'チャットを削除しました。' : 'Chat deleted.', 'success');
    } catch {
      addToast(uiLocale === 'ja' ? 'チャットを削除できませんでした。' : 'Could not delete chat.', 'error');
    }
  };

  const updateSessionProfile = (sessionId: string, profile: AiProfile) => {
    setChatSessions((prev) =>
      prev.map((s) => {
        if (s.id === sessionId) {
          if (s.locked) {
            addToast('AI profile is locked for this session. Start a new session to choose another profile.', 'warning');
            return s;
          }
          return { ...s, aiProfile: profile };
        }
        return s;
      })
    );
  };

  const activeSession = chatSessions.find((session) => session.id === activeChatId);
  const activeChatMessages = activeSession?.messages ?? [];
  const historyId = activeSession?.persisted && !activeSession.historyLoaded ? activeSession.id : null;
  const chatHistoryFailed = historyId !== null && historyId === failedHistoryId;
  const isLoadingChat = historyId !== null && !chatHistoryFailed;

  useEffect(() => {
    if (!historyId) return;
    let current = true;
    setFailedHistoryId(null);
    void authApi.getChatSession(historyId).then((detail) => {
      if (!current) return;
      if (!Array.isArray(detail.messages)) throw new Error('Missing chat history');
      const messages = mapChatMessages(detail.messages);
      setChatSessions((sessions) => sessions.map((session) =>
        session.id === historyId ? { ...session, historyLoaded: true, messages } : session));
    }).catch(() => { if (current) setFailedHistoryId(historyId); });
    return () => { current = false; };
  }, [historyId, historyRetry]);

  const sendChatMessage = async (content: string): Promise<boolean> => {
    const text = content.trim();
    if (!text || isChatSending || historyId) return false;
    const owner = preferenceOwner.current;
    const userMsg: ChatMessage = {
      id: createConversationId('usr'),
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };
    const targetSessionId = activeChatId;
    const currentSession = activeSession;
    const sessionProfile = currentSession?.locked ? normalizeToPool(currentSession.aiProfile) : selectedAiPool;
    const previousLock = !!currentSession?.locked;

    // Snapshot history for this session before optimistic append (avoids stale/wrong-thread mix).
    const priorMessages = currentSession?.messages || activeChatMessages;

    // Optimistic append + lock profile for this real send
    setChatSessions((prev) => {
      const exists = prev.find((s) => s.id === targetSessionId);
      if (exists) {
        return prev.map((s) =>
          s.id === targetSessionId
            ? {
                ...s,
                title: s.messages.length === 0 ? text.slice(0, 32) : s.title,
                messages: [...s.messages, userMsg],
                aiProfile: sessionProfile,
                locked: true,
                updatedAt: new Date().toISOString(),
              }
            : s
        );
      }
      const newSession: ChatSession = {
        id: targetSessionId!,
        title: text.slice(0, 32),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        aiProfile: sessionProfile,
        locked: true,
        messages: [userMsg],
      };
      return [newSession, ...prev];
    });

    setIsChatSending(true);
    setChatNotice(null);

    const backendProfile = sessionProfile;
    try {
      const result = await requestAssistantReply({
        sessionId: targetSessionId!,
        messages: [...priorMessages, userMsg],
        language: aiLanguage,
        searchMode: searchMode,
        aiProfile: backendProfile,
      });

      if (preferenceOwner.current !== owner) return false;
      setIsChatSending(false);

      if (result.status === 'unavailable') {
        const ja = uiLocale === 'ja';
        if (result.httpStatus === 429) {
          setChatNotice(ja ? '利用上限に達しました。利用状況を確認してから、もう一度お試しください。'
            : 'You reached a usage limit. Check your usage and try again later.');
        } else if (result.httpStatus === 401) {
          setChatNotice(ja ? 'ログインの有効期限が切れました。もう一度ログインしてください。'
            : 'Your session expired. Sign in again to continue.');
        } else {
          setChatNotice(ja ? '現在、回答を取得できません。もう一度お試しください。'
            : 'TRON AI could not respond. Please try again.');
        }
        setChatSessions((sessions) => sessions.map((session) => session.id === targetSessionId
          ? { ...session, locked: previousLock, messages: session.messages.filter((message) => message.id !== userMsg.id) }
          : session));
        return false;
      }

      if (result.detail) {
        const aiMsg: ChatMessage = {
          id: createConversationId('ai'),
          role: 'assistant',
          content: result.detail,
          language: result.language,
          truncated: result.truncated,
          finishReason: result.finishReason,
          search: result.search,
          createdAt: new Date().toISOString(),
        };

        setChatSessions((prev) =>
          prev.map((s) =>
            s.id === targetSessionId
              ? {
                  ...s,
                  messages: [...s.messages, aiMsg],
                  aiProfile: sessionProfile,
                  persisted: true,
                  historyLoaded: true,
                  modelDisplayName: undefined,
                  locked: true,
                  updatedAt: new Date().toISOString(),
                }
              : s
          )
        );
        return true;
      }

      throw new Error('Empty response');
    } catch {
      if (preferenceOwner.current !== owner) return false;
      setIsChatSending(false);
      setChatNotice(uiLocale === 'ja' ? '回答を取得できませんでした。もう一度お試しください。'
        : 'TRON AI could not respond. Please try again.');
      setChatSessions((sessions) => sessions.map((session) => session.id === targetSessionId
        ? { ...session, locked: previousLock, messages: session.messages.filter((message) => message.id !== userMsg.id) }
        : session));
      return false;
    }
  };

  return (
    <AppContext.Provider
      value={{
        user,
        setUser,
        accessToken,
        isAuthenticated: !!user && !!accessToken,
        isLoadingAuth,
        refreshAuth,
        setAuthSession,
        login,
        register,
        logout,
        toasts,
        addToast,
        removeToast,
        t,
        selectedLanguage,
        setSelectedLanguage,
        uiLocale,
        theme,
        setTheme,
        preferencesSyncFailed,
        standaloneVoiceMode,
        setStandaloneVoiceMode,
        aiLanguage,
        uiLanguage,
        setUiLanguage,
        searchMode,
        setSearchMode,
        interviewConfig,
        setInterviewConfig,
        lastAnalysis,
        setLastAnalysis,
        activeMode,
        setActiveMode,
        chatSessions,
        activeChatId,
        activeChatMessages,
        isChatSending,
        chatNotice,
        isLoadingChat,
        chatHistoryFailed,
        retryChatHistory: () => setHistoryRetry((attempt) => attempt + 1),
        createNewChat,
        selectChat,
        deleteChat,
        sendChatMessage,
        backendStatus,
        backendMessage,
        checkBackendHealth,
        selectedAiMode,
        setSelectedAiMode,
        selectedAiPool,
        setSelectedAiPool,
        ultraCredits,
        consumeUltraCredit,
        resetUltraCredits,
        isUltraLimitModalOpen,
        setUltraLimitModalOpen,
        isAdvancedAiModalOpen,
        setAdvancedAiModalOpen,
        aiProfiles,
        preferredAiProfile,
        setPreferredAiProfile,
        updateSessionProfile,
        loadAiProfiles,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = (): AppContextType => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
