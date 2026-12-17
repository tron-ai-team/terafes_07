import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { UserProfile } from '../types/user';
import { InterviewConfig, InterviewAnalysisResult } from '../types/interview';
import { ChatMessage, ChatSession, ChatUsageState, SearchMode } from '../types/chat';
import { AiProfile, AiProfileDefinition, AiMode, UltraCreditsInfo } from '../types/aiProfile';
import {
  AI_MODE_STORAGE_KEY,
  ULTRA_CREDITS_STORAGE_KEY,
  DEFAULT_ULTRA_CREDITS,
  ULTRA_CREDIT_COSTS,
  AI_MODES,
  mapAiModeToBackendProfile,
  shouldAutoMigrateAwayFromFast,
} from '../config/aiModes';
import {
  AI_POOL_STORAGE_KEY,
  AiPoolId,
  normalizeToPool,
  poolToBackendProfile,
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
import {
  getTranslation,
  TranslationSchema,
  getInitialLanguage,
  LEGACY_LANGUAGE_STORAGE_KEY as LOCALES_LEGACY_LANGUAGE_STORAGE_KEY,
  normalizeLanguagePreference,
} from '../locales';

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
  createNewChat: () => string;
  selectChat: (sessionId: string) => void;
  deleteChat: (sessionId: string) => void;
  /** Returns true when an assistant reply was stored; false on validation/send failure. */
  sendChatMessage: (content: string) => Promise<boolean>;
  /** Server-authoritative daily Chat allowance for the signed-in user. */
  chatUsage: ChatUsageState;
  refreshChatUsage: () => Promise<void>;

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

/**
 * A new interview is never prefilled with a specific company or example role.
 * The candidate chooses industry, position and optional details in the wizard (LV-05).
 */
const defaultInterviewConfig: InterviewConfig = {
  companyName: '',
  companyNameJa: '',
  jobPosition: '',
  jobPositionJa: '',
  jobDescription: '',
  industry: '',
  language: 'japanese',
  type: 'general',
  difficulty: 'PROFESSIONAL',
  mode: 'manual',
  questionCount: 5,
  aiProfile: 'SMART',
};

const initialSampleChatSession: ChatSession = {
  id: 'session-default-1',
  title: 'New Conversation',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  aiProfile: 'SMART',
  // Empty by design: the Chat screen owns the welcome composition until a real
  // message is sent, so this synthetic session never counts as conversation history.
  locked: false,
  messages: [],
};

export const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [accessToken, setAccessTokenState] = useState<string | null>(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);

  const [toasts, setToasts] = useState<Toast[]>([]);
  const [selectedLanguage, setSelectedLanguageState] = useState<SupportedLanguage>(() =>
    getInitialLanguage()
  );

  const languageResolution = resolveLanguage(selectedLanguage);
  const uiLocale = languageResolution.uiLocale;
  const aiLanguage = languageResolution.aiLanguage;
  const t = getTranslation(selectedLanguage);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      document.documentElement.lang = selectedLanguage;
    }
  }, [selectedLanguage]);

  // LLM-only chat: search grounding is off and the composer exposes no search control.
  const [searchMode, setSearchMode] = useState<SearchMode>('off');
  const [interviewConfig, setInterviewConfig] = useState<InterviewConfig>(() => ({
    ...defaultInterviewConfig,
    language: resolveInterviewLanguage(selectedLanguage),
  }));
  const [lastAnalysis, setLastAnalysis] = useState<InterviewAnalysisResult | null>(null);
  const [activeMode, setActiveMode] = useState<AppMode>('chat');

  // Chat Mode State
  const [chatSessions, setChatSessions] = useState<ChatSession[]>([initialSampleChatSession]);
  const [activeChatId, setActiveChatId] = useState<string | null>('session-default-1');
  const [isChatSending, setIsChatSending] = useState(false);
  const [chatNotice, setChatNotice] = useState<string | null>(null);
  const [chatUsage, setChatUsage] = useState<ChatUsageState>({
    status: 'loading',
    unlimited: false,
    remaining: null,
    limit: null,
  });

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
        void authApi.updateSettings({ preferredAiProfile: pool }).catch(() => {});
      }
    },
    [user, accessToken]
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
        void authApi.updateSettings({ preferredAiProfile: normalized }).catch(() => {});
      }
    },
    [user, accessToken]
  );

  const setPreferredAiProfile = (profile: AiProfile) => {
    setPreferredAiProfileState(profile);
    const pool = normalizeToPool(profile);
    setSelectedAiPoolState(pool);
    setSelectedAiModeState(poolToLegacyMode(pool) as AiMode);

    if (user && accessToken) {
      void authApi.updateSettings({ preferredAiProfile: profile }).catch(() => {});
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

  /**
   * Reads the daily Chat allowance from the backend — the only authoritative source.
   * Never fabricates a balance: an unreachable or unrecognised payload is 'unavailable'.
   */
  const refreshChatUsage = useCallback(async () => {
    if (!accessToken) {
      setChatUsage({ status: 'unavailable', unlimited: false, remaining: null, limit: null });
      return;
    }
    setChatUsage((prev) => ({ ...prev, status: 'loading' }));
    try {
      const usage = await authApi.getChatUsage();
      const rawLimit = usage?.dailyLimit ?? usage?.limit;
      const limit =
        typeof rawLimit === 'number' && Number.isFinite(rawLimit) && rawLimit > 0
          ? Math.floor(rawLimit)
          : null;

      if (usage?.unlimited === true) {
        setChatUsage({
          status: 'ready',
          unlimited: true,
          remaining: null,
          limit: null,
          resetsAt: usage?.resetAt ?? usage?.resetsAt,
          credits: usage?.credits ?? null,
          creditCosts: usage?.creditCosts ?? null,
          features: usage?.features ?? null,
          emergencyShutdown: Boolean(usage?.emergencyShutdown),
          restricted: Boolean(usage?.restricted),
          restrictionReason: usage?.restrictionReason ?? null,
        });
        return;
      }

      if (limit !== null) {
        const rawRemaining =
          typeof usage?.remaining === 'number' && Number.isFinite(usage.remaining)
            ? Math.floor(usage.remaining)
            : limit;
        // Clamp so a stale/odd payload can never show a negative balance.
        const remaining = Math.max(0, Math.min(limit, rawRemaining));
        setChatUsage({
          status: 'ready',
          unlimited: false,
          remaining,
          limit,
          used: typeof usage?.used === 'number' ? usage.used : limit - remaining,
          resetsAt: usage?.resetAt ?? usage?.resetsAt,
          credits: usage?.credits ?? null,
          creditCosts: usage?.creditCosts ?? null,
          features: usage?.features ?? null,
          emergencyShutdown: Boolean(usage?.emergencyShutdown),
          restricted: Boolean(usage?.restricted),
          restrictionReason: usage?.restrictionReason ?? null,
        });
        return;
      }

      setChatUsage({ status: 'unavailable', unlimited: false, remaining: null, limit: null });
    } catch {
      setChatUsage({ status: 'unavailable', unlimited: false, remaining: null, limit: null });
    }
  }, [accessToken]);

  // Refresh on reload, sign-in, sign-out and account switching.
  useEffect(() => {
    void refreshChatUsage();
  }, [refreshChatUsage]);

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

  /** Sync Ultra credits + Ultra availability from Spring gateway (never invent cloud models). */
  const refreshAiGatewayState = useCallback(async () => {
    try {
      const modes = await apiClient.getAiModes();
      if (typeof modes?.dailyUltraCredits === 'number') {
        setUltraCreditsState((prev) => {
          const next = {
            ...prev,
            total: modes.dailyUltraCredits,
            remaining:
              typeof prev.remaining === 'number'
                ? Math.min(prev.remaining, modes.dailyUltraCredits)
                : modes.dailyUltraCredits,
          };
          try {
            localStorage.setItem(ULTRA_CREDITS_STORAGE_KEY, JSON.stringify(next));
          } catch {}
          return next;
        });
      }
      if (modes?.ultraAvailable === false || modes?.ultraEnabled === false) {
        AI_MODES.ULTRA.available = false;
        AI_MODES.ULTRA.status = 'Unavailable';
        setSelectedAiModeState((current) => (current === 'ULTRA' ? 'SMART' : current));
      } else if (modes?.ultraAvailable === true) {
        AI_MODES.ULTRA.available = true;
        AI_MODES.ULTRA.status = 'Available';
        if (modes.ultraModelId) {
          AI_MODES.ULTRA.model = modes.ultraModelId;
        }
        if (modes.ultraProvider) {
          AI_MODES.ULTRA.provider = modes.ultraProvider;
        }
      }

      // Sync genuine Fast / Smart / Cloud availability from gateway (no fake online status).
      if (typeof modes?.fastAvailable === 'boolean') {
        AI_MODES.FAST.available = modes.fastAvailable;
        AI_MODES.FAST.status = modes.fastAvailable ? 'Available' : 'Unavailable';
        if (!modes.fastAvailable) {
          AI_MODES.FAST.reasonUnavailable =
            modes?.gtxFastModeEnabled === true
              ? 'GTX Ollama is offline or the configured Fast model is not available. Choose Smart or Cloud explicitly.'
              : 'GTX Fast server is not configured yet.';
          // Keep an actively selected FAST mode when GTX Fast Mode is enabled but offline.
          // Only auto-migrate when Fast is not yet an enabled product mode.
          if (shouldAutoMigrateAwayFromFast(modes?.gtxFastModeEnabled)) {
            setSelectedAiModeState((current) => (current === 'FAST' ? 'SMART' : current));
          }
        } else {
          delete AI_MODES.FAST.reasonUnavailable;
        }
      }
      if (typeof modes?.smartAvailable === 'boolean') {
        AI_MODES.SMART.available = modes.smartAvailable;
        AI_MODES.SMART.status = modes.smartAvailable ? 'Available' : 'Unavailable';
        if (!modes.smartAvailable) {
          AI_MODES.SMART.reasonUnavailable =
            'RTX Ollama is offline or Smart mode is not reachable.';
        } else {
          delete AI_MODES.SMART.reasonUnavailable;
        }
      }
      if (typeof modes?.cloudAvailable === 'boolean') {
        AI_MODES.CLOUD.available = modes.cloudAvailable;
        AI_MODES.CLOUD.status = modes.cloudAvailable ? 'Available' : 'Unavailable';
      }
      if (modes?.smartModelId) {
        AI_MODES.SMART.model = modes.smartModelId;
      }
      if (modes?.smartProvider) {
        AI_MODES.SMART.provider =
          modes.smartProvider === 'OLLAMA' ? 'RTX Ollama' : String(modes.smartProvider);
      }
      if (modes?.fastModelId) {
        AI_MODES.FAST.model = modes.fastModelId;
      }
      if (modes?.fastProvider) {
        AI_MODES.FAST.provider =
          modes.fastProvider === 'OLLAMA_GTX' ? 'GTX Ollama' : String(modes.fastProvider);
      }
      if (modes?.gtxFastModeEnabled === true) {
        AI_MODES.FAST.badgeText = 'GTX 1070';
        AI_MODES.FAST.shortDesc = 'GTX-powered Qwen3 8B';
        AI_MODES.FAST.description =
          'Routes to the GTX Ollama server running Qwen3 8B. Returns a real offline error if GTX is unavailable — no RTX or paid cloud fallback.';
      } else if (modes?.rtxSmartModeEnabled === true) {
        AI_MODES.FAST.available = false;
        AI_MODES.FAST.status = 'Unavailable';
        AI_MODES.FAST.badgeText = 'GTX Soon';
        AI_MODES.FAST.shortDesc = 'Future GTX Fast server';
        AI_MODES.FAST.reasonUnavailable = 'GTX Fast server is not configured yet.';
        // Feature not enabled — sensible initial migration off FAST is OK.
        if (shouldAutoMigrateAwayFromFast(false)) {
          setSelectedAiModeState((current) => (current === 'FAST' ? 'SMART' : current));
        }
      }
    } catch {
      // modes endpoint may be unauthenticated-ok; ignore soft failures
    }

    try {
      const usage = await apiClient.getAiUsage();
      if (usage && typeof usage.remaining === 'number' && typeof usage.dailyLimit === 'number') {
        const next: UltraCreditsInfo = {
          remaining: usage.remaining,
          total: usage.dailyLimit,
          resetTime: usage.utcDay
            ? `Resets next UTC day (current ${usage.utcDay})`
            : DEFAULT_ULTRA_CREDITS.resetTime,
          requiredCreditsPerTask: ULTRA_CREDIT_COSTS.chat,
        };
        setUltraCreditsState(next);
        try {
          localStorage.setItem(ULTRA_CREDITS_STORAGE_KEY, JSON.stringify(next));
        } catch {}
      }
    } catch {
      // usage requires auth — ignore when logged out
    }
  }, []);

  const setSelectedLanguage = useCallback(
    (lang: SupportedLanguage) => {
      const normalized = normalizeLanguagePreference(lang);
      setSelectedLanguageState(normalized);
      try {
        localStorage.setItem(LANGUAGE_STORAGE_KEY, normalized);
        localStorage.setItem(LEGACY_LANGUAGE_STORAGE_KEY, normalized);
        localStorage.setItem(LOCALES_LEGACY_LANGUAGE_STORAGE_KEY, normalized);
      } catch {}

      // Keep default interview config in sync with global selection
      setInterviewConfig((prev) => ({
        ...prev,
        language: resolveInterviewLanguage(normalized),
      }));

      if (user && accessToken) {
        void authApi.updateSettings({ preferredLanguage: normalized }).catch(() => {});
      }
    },
    [user, accessToken]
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
      if (settings.preferredLanguage) {
        const normalized = isSupportedLanguage(settings.preferredLanguage)
          ? settings.preferredLanguage
          : 'en';
        setSelectedLanguageState(normalized);
        try {
          localStorage.setItem(LANGUAGE_STORAGE_KEY, normalized);
          localStorage.setItem(LEGACY_LANGUAGE_STORAGE_KEY, normalized);
          localStorage.setItem(LOCALES_LEGACY_LANGUAGE_STORAGE_KEY, normalized);
        } catch {}
      }
      if (settings.preferredAiProfile) {
        const upper = settings.preferredAiProfile.toUpperCase();
        if (['AUTO', 'FAST', 'SMART', 'CLOUD', 'ULTRA'].includes(upper)) {
          setSelectedAiModeState(upper as AiMode);
          setPreferredAiProfileState(mapAiModeToBackendProfile(upper as AiMode) as AiProfile);
        } else if (upper === 'QUALITY') {
          setSelectedAiModeState('SMART');
          setPreferredAiProfileState('QUALITY');
        } else if (upper === 'FAST') {
          setSelectedAiModeState('FAST');
          setPreferredAiProfileState('FAST');
        }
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
          messages: Array.isArray(rs.messages)
            ? rs.messages.map((rm: any) => ({
                id: `msg-${rm.id}`,
                role: rm.role,
                content: rm.content,
                createdAt: rm.createdAt || new Date().toISOString(),
              }))
            : [],
        }));
        setChatSessions(mappedSessions);
        setActiveChatId(mappedSessions[0].id);
      }
    } catch {
      // ignore
    }
  }, []);

  const clearClientAuthState = useCallback((options?: { toast?: string; redirectToLogin?: boolean }) => {
    setUser(null);
    setAccessTokenState(null);
    setHttpAccessToken(null);
    setIsLoadingAuth(false);
    setChatSessions([initialSampleChatSession]);
    setActiveChatId('session-default-1');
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
      options?: { toast?: string; loadData?: boolean; refreshHealth?: boolean; gateway?: boolean }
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
      if (options?.gateway) {
        await refreshAiGatewayState();
      }
      if (options?.refreshHealth !== false) {
        void checkBackendHealth();
      }
    },
    [addToast, checkBackendHealth, loadUserData, markBackendConnected, refreshAiGatewayState, scheduleTokenLifecycle]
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
    void loadAiProfiles();
    void refreshAiGatewayState();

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
      { loadData: true, gateway: true, refreshHealth: true }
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
    setUser(null);
    setAccessTokenState(null);
    setHttpAccessToken(null);
    setChatSessions([initialSampleChatSession]);
    setActiveChatId('session-default-1');
    setChatUsage({ status: 'unavailable', unlimited: false, remaining: null, limit: null });
    addToast('Logged out successfully', 'info');
    if (typeof window !== 'undefined' && window.location.pathname !== '/') {
      window.location.href = '/';
    }
  };

  // Chat Actions
  const createNewChat = () => {
    const newId = 'session-' + Date.now();
    const newSession: ChatSession = {
      id: newId,
      title: 'New Conversation',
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

  const deleteChat = (sessionId: string) => {
    setChatSessions((prev) => {
      const filtered = prev.filter((s) => s.id !== sessionId);
      if (activeChatId === sessionId) {
        setActiveChatId(filtered[0]?.id || null);
      }
      return filtered;
    });
    addToast('Conversation removed', 'info');
  };

  const updateSessionProfile = (sessionId: string, profile: AiProfile) => {
    setChatSessions((prev) =>
      prev.map((s) => {
        if (s.id === sessionId) {
          if (s.locked || (s.messages && s.messages.length > 0)) {
            addToast('AI profile is locked for this session. Start a new session to choose another profile.', 'warning');
            return s;
          }
          return { ...s, aiProfile: profile };
        }
        return s;
      })
    );
  };

  const activeSession = chatSessions.find((s) => s.id === activeChatId) || chatSessions[0];
  const activeChatMessages = activeSession?.messages || [];

  const sendChatMessage = async (content: string): Promise<boolean> => {
    const text = content.trim();
    if (!text || isChatSending) return false;

    const userMsg: ChatMessage = {
      id: 'usr-' + Date.now(),
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };

    let targetSessionId = activeChatId;
    if (!targetSessionId || !activeSession) {
      targetSessionId = 'session-' + Date.now();
    }

    const currentSession = chatSessions.find((s) => s.id === targetSessionId) || activeSession;
    const sessionProfile: AiProfile = currentSession?.aiProfile || selectedAiMode;

    if (sessionProfile === 'ULTRA') {
      if (ultraCredits.remaining <= 0) {
        setUltraLimitModalOpen(true);
        setChatNotice('Your Ultra credits are finished for today. Please switch to Smart mode.');
        return false;
      }
      consumeUltraCredit(1);
    }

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
                title: s.title === 'New Conversation' || s.title === 'Welcome to TRON AI' ? text.slice(0, 32) : s.title,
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

    const storedProfile = mapAiModeToBackendProfile(sessionProfile);
    // Chat responses and saved sessions use legacy tiers. Send the matching public pool
    // when it has the same server-side lock tier. QUALITY, CLOUD and AUTO have distinct locks.
    const backendProfile = storedProfile === 'FAST' || storedProfile === 'SMART' || storedProfile === 'ULTRA'
      ? poolToBackendProfile(storedProfile)
      : storedProfile;
    try {
      const result = await requestAssistantReply({
        sessionId: targetSessionId!,
        messages: [...priorMessages, userMsg],
        language: aiLanguage,
        // LLM-only chat: always OFF so a request can never trigger live web search.
        searchMode: 'off',
        aiProfile: backendProfile,
      });

      setIsChatSending(false);

      if (result.status === 'unavailable') {
        setChatNotice(`${result.label}: ${result.detail}`);
        // Keep the user message visible for context, but unlock so they can switch modes and retry.
        setChatSessions((prev) =>
          prev.map((s) =>
            s.id === targetSessionId
              ? {
                  ...s,
                  locked: s.messages.some((m) => m.role === 'assistant' && m.id !== 'msg-welcome-ai'),
                  updatedAt: new Date().toISOString(),
                }
              : s
          )
        );
        return false;
      }

      if (result.detail) {
        const aiMsg: ChatMessage = {
          id: 'ai-' + Date.now(),
          role: 'assistant',
          content: result.detail,
          createdAt: new Date().toISOString(),
        };

        setChatSessions((prev) =>
          prev.map((s) =>
            s.id === targetSessionId
              ? {
                  ...s,
                  messages: [...s.messages, aiMsg],
                  aiProfile: result.aiProfile || sessionProfile,
                  modelDisplayName: undefined,
                  locked: true,
                  updatedAt: new Date().toISOString(),
                }
              : s
          )
        );
        // The request was accepted — refresh the authoritative daily allowance.
        void refreshChatUsage();
        return true;
      }

      setChatNotice('Empty response from TRON AI. Please try again.');
      return false;
    } catch {
      setIsChatSending(false);
      setChatNotice('TRON AI is temporarily unavailable. Please try again.');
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
        createNewChat,
        selectChat,
        deleteChat,
        sendChatMessage,
        chatUsage,
        refreshChatUsage,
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
