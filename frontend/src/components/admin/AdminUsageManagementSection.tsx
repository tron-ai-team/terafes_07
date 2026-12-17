import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../services/httpClient';
import { AlertTriangle, CheckCircle2, RefreshCw, ShieldAlert, Sliders, Users } from 'lucide-react';

interface UsagePolicyForm {
  guestChatLimit: number;
  guestResetScope: string;
  guestChatEnabled: boolean;
  registeredChatDailyLimit: number;
  registeredChatDailyCredits: number;
  deepChatDailyLimit: number;
  voiceDailyLimit: number;
  interviewDailyLimit: number;
  interviewMaxQuestions: number;
  cvAiDailyLimit: number;
  pdfExportDailyLimit: number;
  webSearchDailyLimit: number;
  creditCostQuick: number;
  creditCostBalanced: number;
  creditCostDeep: number;
  creditCostWebSearch: number;
  rateLimitChatPerMinute: number;
  rateLimitApiPerMinute: number;
  maxConcurrentAiPerUser: number;
  aiEmergencyShutdown: boolean;
  quotaTimezone: string;
  globalDailyBudgetUsdCents?: number;
  spentCentsToday?: number;
}

interface UsageOverview {
  today: string;
  resetAt: string;
  aiEmergencyShutdown: boolean;
  featureTotalsToday: Record<string, number>;
  activeUsersToday: number;
  guestStats: {
    totalSessions: number;
    exhaustedSessions: number;
    totalRequestsUsed: number;
  };
  overridesCount: number;
  restrictedUsersCount: number;
  globalDailyBudgetUsdCents: number;
  spentCentsToday: number;
  providerStats: Array<{
    provider: string;
    modelId: string;
    requests: number;
    failures: number;
    tokens: number;
  }>;
  poolBudgets: Array<{
    id: number;
    pool: string;
    provider: string;
    modelId: string;
    enabled: boolean;
    dailyBudgetCents: number | null;
    spentCentsToday: number;
  }>;
}

interface AuditEntry {
  id: number;
  actorUserId: number | null;
  action: string;
  targetType: string;
  targetId: string;
  detail: string;
  createdAt: string;
}

export const AdminUsageManagementSection: React.FC<{
  users: Array<{ id: number; email?: string; role?: string }>;
}> = ({ users }) => {
  const [policy, setPolicy] = useState<UsagePolicyForm | null>(null);
  const [overview, setOverview] = useState<UsageOverview | null>(null);
  const [audits, setAudits] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [overrideRestricted, setOverrideRestricted] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [overrideUnlimited, setOverrideUnlimited] = useState(false);
  const [overrideChatLimit, setOverrideChatLimit] = useState('');
  const [overrideCredits, setOverrideCredits] = useState('');
  const [resetFeature, setResetFeature] = useState('ALL');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, oRes, aRes] = await Promise.all([
        apiFetch('/api/v1/admin/usage/policy'),
        apiFetch('/api/v1/admin/usage/overview'),
        apiFetch('/api/v1/admin/usage/audit-logs?limit=15'),
      ]);
      if (pRes.ok) setPolicy(await pRes.json());
      if (oRes.ok) setOverview(await oRes.json());
      if (aRes.ok) setAudits(await aRes.json());
    } catch {
      setBanner({ type: 'err', text: 'Failed to load usage management data.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!selectedUserId && users.length > 0) {
      setSelectedUserId(String(users[0].id));
    }
  }, [users, selectedUserId]);

  const loadUserOverride = useCallback(async (uid: string) => {
    if (!uid) return;
    try {
      const res = await apiFetch(`/api/v1/admin/usage/user/${uid}`);
      if (!res.ok) return;
      const data = await res.json();
      const ov = data.override;
      setOverrideRestricted(Boolean(ov?.restricted));
      setOverrideReason(ov?.restrictionReason ?? '');
      setOverrideUnlimited(Boolean(ov?.unlimitedQuota));
      setOverrideChatLimit(ov?.chatDailyLimit != null ? String(ov.chatDailyLimit) : '');
      setOverrideCredits(ov?.chatDailyCredits != null ? String(ov.chatDailyCredits) : '');
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (selectedUserId) {
      void loadUserOverride(selectedUserId);
    }
  }, [selectedUserId, loadUserOverride]);

  const savePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!policy) return;
    setSaving(true);
    setBanner(null);
    try {
      const res = await apiFetch('/api/v1/admin/usage/policy', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(policy),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `Failed (${res.status})`);
      }
      setPolicy(await res.json());
      setBanner({ type: 'ok', text: 'Usage policy saved and audited.' });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Save failed' });
    } finally {
      setSaving(false);
    }
  };

  const toggleEmergencyShutdown = async () => {
    if (!policy) return;
    const next = !policy.aiEmergencyShutdown;
    const confirmed = window.confirm(
      next
        ? 'Enable AI Emergency Shutdown? All AI Chat, Voice, Interview, and CV AI requests will be paused immediately.'
        : 'Disable AI Emergency Shutdown and resume normal AI traffic?'
    );
    if (!confirmed) return;
    setSaving(true);
    setBanner(null);
    try {
      const res = await apiFetch('/api/v1/admin/usage/emergency-shutdown', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: next }),
      });
      if (!res.ok) throw new Error(`Failed (${res.status})`);
      setBanner({
        type: 'ok',
        text: next ? 'AI Emergency Shutdown ENABLED.' : 'AI Emergency Shutdown disabled.',
      });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Toggle failed' });
    } finally {
      setSaving(false);
    }
  };

  const saveUserOverride = async () => {
    if (!selectedUserId) return;
    setSaving(true);
    setBanner(null);
    try {
      const res = await apiFetch(`/api/v1/admin/usage/user/${selectedUserId}/override`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restricted: overrideRestricted,
          restrictionReason: overrideReason || null,
          unlimitedQuota: overrideUnlimited,
          chatDailyLimit: overrideChatLimit === '' ? null : Number(overrideChatLimit),
          chatDailyCredits: overrideCredits === '' ? null : Number(overrideCredits),
        }),
      });
      if (!res.ok) throw new Error(`Override failed (${res.status})`);
      setBanner({ type: 'ok', text: `Saved override for user #${selectedUserId}.` });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Override failed' });
    } finally {
      setSaving(false);
    }
  };

  const resetUserQuota = async () => {
    if (!selectedUserId) return;
    if (!window.confirm(`Reset ${resetFeature} quota for user #${selectedUserId} today?`)) return;
    setSaving(true);
    setBanner(null);
    try {
      const res = await apiFetch(
        `/api/v1/admin/usage/user/${selectedUserId}/reset?feature=${encodeURIComponent(resetFeature)}`,
        { method: 'POST' }
      );
      if (!res.ok) throw new Error(`Reset failed (${res.status})`);
      setBanner({ type: 'ok', text: `Reset ${resetFeature} quota for user #${selectedUserId}.` });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Reset failed' });
    } finally {
      setSaving(false);
    }
  };

  const numField = (label: string, key: keyof UsagePolicyForm, min = 0) => (
    <label className="flex flex-col gap-1 text-xs text-slate-600">
      <span className="font-medium">{label}</span>
      <input
        type="number"
        min={min}
        value={policy ? Number(policy[key] ?? 0) : 0}
        onChange={(e) =>
          setPolicy((prev) => (prev ? { ...prev, [key]: Number(e.target.value) } : prev))
        }
        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
      />
    </label>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
            <Sliders className="w-5 h-5 text-blue-600" />
            Usage Policy &amp; Credit Management
          </h2>
          <p className="text-xs text-slate-500">
            JST Day: {overview?.today ?? '—'} · Next Reset: {overview?.resetAt ?? '—'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 min-h-[40px]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          {policy && (
            <button
              type="button"
              onClick={() => void toggleEmergencyShutdown()}
              disabled={saving}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold min-h-[40px] ${
                policy.aiEmergencyShutdown
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'bg-rose-600 text-white hover:bg-rose-700'
              }`}
            >
              <ShieldAlert className="w-4 h-4" />
              {policy.aiEmergencyShutdown ? 'Resume AI Services' : 'Emergency AI Shutdown'}
            </button>
          )}
        </div>
      </div>

      {banner && (
        <div
          className={`rounded-xl p-3 text-xs flex items-center gap-2 border ${
            banner.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {banner.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {/* Overview cards */}
      {overview && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-200 bg-white/90 p-4">
            <div className="text-xs text-slate-500">Active Users Today</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{overview.activeUsersToday}</div>
            <div className="text-[11px] text-slate-400 mt-1">
              Chats: {overview.featureTotalsToday.CHAT ?? 0} · Credits: {overview.featureTotalsToday.CHAT_CREDITS ?? 0}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white/90 p-4">
            <div className="text-xs text-slate-500">Feature Usage Today</div>
            <div className="text-xs text-slate-700 mt-1 space-y-0.5">
              <div>Voice: {overview.featureTotalsToday.VOICE ?? 0} · Interview: {overview.featureTotalsToday.INTERVIEW ?? 0}</div>
              <div>CV AI: {overview.featureTotalsToday.CV_AI ?? 0} · PDF: {overview.featureTotalsToday.PDF_EXPORT ?? 0}</div>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white/90 p-4">
            <div className="text-xs text-slate-500">Guest Sessions</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{overview.guestStats.totalSessions}</div>
            <div className="text-[11px] text-slate-400 mt-1">
              Exhausted: {overview.guestStats.exhaustedSessions} · Requests: {overview.guestStats.totalRequestsUsed}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white/90 p-4">
            <div className="text-xs text-slate-500">Est. AI Spend Today</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">
              ${(overview.spentCentsToday / 100).toFixed(2)}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              Budget: ${(overview.globalDailyBudgetUsdCents / 100).toFixed(2)} · Restricted: {overview.restrictedUsersCount}
            </div>
          </div>
        </div>
      )}

      {/* Policy Form */}
      {policy && (
        <form onSubmit={(e) => void savePolicy(e)} className="rounded-xl border border-slate-200 bg-white/90 p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold text-slate-800 text-sm">Global Quotas, Credits &amp; Rate Limits</h3>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={policy.guestChatEnabled}
                onChange={(e) => setPolicy({ ...policy, guestChatEnabled: e.target.checked })}
              />
              Guest Chat Enabled
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            {numField('Registered Chat / Day', 'registeredChatDailyLimit')}
            {numField('Chat Credits / Day', 'registeredChatDailyCredits')}
            {numField('Deep Chat / Day', 'deepChatDailyLimit')}
            {numField('Guest Chat Limit', 'guestChatLimit')}
            {numField('Voice Turns / Day', 'voiceDailyLimit')}
            {numField('Interviews / Day', 'interviewDailyLimit', 1)}
            {numField('Interview Max Questions', 'interviewMaxQuestions', 1)}
            {numField('CV AI / Day', 'cvAiDailyLimit')}
            {numField('PDF Exports / Day', 'pdfExportDailyLimit')}
            {numField('Web Search / Day', 'webSearchDailyLimit')}
            {numField('Quick Credit Cost', 'creditCostQuick', 1)}
            {numField('Balanced Credit Cost', 'creditCostBalanced', 1)}
            {numField('Deep Credit Cost', 'creditCostDeep', 1)}
            {numField('Web Search Extra Credits', 'creditCostWebSearch')}
            {numField('Chat Rate / Min', 'rateLimitChatPerMinute', 1)}
            {numField('API Rate / Min', 'rateLimitApiPerMinute', 5)}
            {numField('Max Concurrent AI / User', 'maxConcurrentAiPerUser', 1)}
            <label className="flex flex-col gap-1 text-xs text-slate-600">
              <span className="font-medium">Quota Timezone</span>
              <input
                type="text"
                value={policy.quotaTimezone}
                onChange={(e) => setPolicy({ ...policy, quotaTimezone: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-800"
              />
            </label>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 disabled:opacity-50 min-h-[40px]"
            >
              {saving ? 'Saving…' : 'Save Policy Changes'}
            </button>
          </div>
        </form>
      )}

      {/* Per-user overrides & quota reset */}
      <div className="rounded-xl border border-slate-200 bg-white/90 p-4 sm:p-5 space-y-4">
        <h3 className="font-semibold text-slate-800 text-sm flex items-center gap-2">
          <Users className="w-4 h-4 text-blue-600" />
          User Overrides, Restrictions &amp; Quota Reset
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="flex flex-col gap-1 text-xs text-slate-600">
            <span className="font-medium">Select User</span>
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-800"
            >
              {users.map((u) => (
                <option key={u.id} value={String(u.id)}>
                  #{u.id} · {u.email ?? 'unknown'} ({u.role ?? 'USER'})
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-slate-600">
            <span className="font-medium">Custom Chat Limit (blank = default)</span>
            <input
              type="number"
              min={0}
              value={overrideChatLimit}
              onChange={(e) => setOverrideChatLimit(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-800"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-slate-600">
            <span className="font-medium">Custom Credits (blank = default)</span>
            <input
              type="number"
              min={0}
              value={overrideCredits}
              onChange={(e) => setOverrideCredits(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-800"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-slate-600">
            <span className="font-medium">Restriction Reason</span>
            <input
              type="text"
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="Optional reason"
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-800"
            />
          </label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={overrideUnlimited}
                onChange={(e) => setOverrideUnlimited(e.target.checked)}
              />
              Unlimited Quota
            </label>
            <label className="inline-flex items-center gap-2 text-rose-700 font-medium">
              <input
                type="checkbox"
                checked={overrideRestricted}
                onChange={(e) => setOverrideRestricted(e.target.checked)}
              />
              Restrict / Ban AI Access
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void saveUserOverride()}
              disabled={saving || !selectedUserId}
              className="px-3 py-2 rounded-lg bg-slate-800 text-white text-xs font-semibold hover:bg-slate-900 min-h-[40px]"
            >
              Save User Override
            </button>
            <select
              value={resetFeature}
              onChange={(e) => setResetFeature(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 min-h-[40px]"
            >
              <option value="ALL">ALL Features</option>
              <option value="CHAT">CHAT</option>
              <option value="CHAT_CREDITS">CHAT_CREDITS</option>
              <option value="DEEP_CHAT">DEEP_CHAT</option>
              <option value="VOICE">VOICE</option>
              <option value="INTERVIEW">INTERVIEW</option>
              <option value="CV_AI">CV_AI</option>
              <option value="PDF_EXPORT">PDF_EXPORT</option>
              <option value="WEB_SEARCH">WEB_SEARCH</option>
            </select>
            <button
              type="button"
              onClick={() => void resetUserQuota()}
              disabled={saving || !selectedUserId}
              className="px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 text-xs font-semibold hover:bg-amber-100 min-h-[40px]"
            >
              Reset Today&apos;s Quota
            </button>
          </div>
        </div>
      </div>

      {/* Provider Stats & Audit Logs */}
      {overview && overview.providerStats.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white/90 p-4 sm:p-5">
          <h3 className="font-semibold text-slate-800 text-sm mb-3">Provider Usage Today</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-slate-400 border-b">
                  <th className="py-2 pr-3">Provider</th>
                  <th className="py-2 pr-3">Model</th>
                  <th className="py-2 pr-3">Requests</th>
                  <th className="py-2 pr-3">Failures</th>
                  <th className="py-2">Tokens</th>
                </tr>
              </thead>
              <tbody>
                {overview.providerStats.map((ps) => (
                  <tr key={`${ps.provider}-${ps.modelId}`} className="border-b border-slate-100">
                    <td className="py-2 pr-3 font-medium">{ps.provider}</td>
                    <td className="py-2 pr-3 font-mono">{ps.modelId}</td>
                    <td className="py-2 pr-3 tabular-nums">{ps.requests}</td>
                    <td className="py-2 pr-3 tabular-nums">{ps.failures}</td>
                    <td className="py-2 tabular-nums">{ps.tokens}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white/90 p-4 sm:p-5">
        <h3 className="font-semibold text-slate-800 text-sm mb-3">Recent Policy Audit Logs</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-slate-400 border-b">
                <th className="py-2 pr-3">Action</th>
                <th className="py-2 pr-3">Target</th>
                <th className="py-2 pr-3">Detail</th>
                <th className="py-2">Time</th>
              </tr>
            </thead>
            <tbody>
              {audits.map((a) => (
                <tr key={a.id} className="border-b border-slate-100">
                  <td className="py-2 pr-3 font-mono text-blue-700">{a.action}</td>
                  <td className="py-2 pr-3">{a.targetId}</td>
                  <td className="py-2 pr-3 break-all">{a.detail}</td>
                  <td className="py-2 text-slate-400 whitespace-nowrap">
                    {new Date(a.createdAt).toLocaleString()}
                  </td>
                </tr>
              ))}
              {audits.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-3 text-slate-400 text-center">
                    No policy audit entries yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
