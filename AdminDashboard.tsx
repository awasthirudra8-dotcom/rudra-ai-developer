import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Coins,
  CreditCard,
  Download,
  History,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import {
  adminAdjustCredits,
  adminUpdatePlan,
  adminUpdateRole,
  adminUpdateSubscription,
  downloadAdminSourceZip,
  fetchAdminOverview,
  fetchAdminTransactions,
  fetchAdminUsers,
  RudraApiError,
  type SaasAdminOverview,
  type SaasAdminUserRow,
  type SaasCreditTransaction,
  type SaasPlanConfig,
  type SaasPlanTier,
  type SaasRole,
} from '../utils/api';
import StatusAlert from './StatusAlert';

type AdminDashboardProps = {
  currentUserUid: string;
  onBackToDashboard: () => void;
  onWalletUpdated: () => void;
};

type AdminTab = 'overview' | 'users' | 'plans' | 'activity';

export default function AdminDashboard({
  currentUserUid,
  onBackToDashboard,
  onWalletUpdated,
}: AdminDashboardProps) {
  const { lang, t } = useLanguage();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<SaasAdminOverview | null>(null);
  const [users, setUsers] = useState<SaasAdminUserRow[]>([]);
  const [transactions, setTransactions] = useState<SaasCreditTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // User filter & action modal states
  const [search, setSearch] = useState('');
  const [planFilter, setPlanFilter] = useState('all');
  const [selectedUser, setSelectedUser] = useState<SaasAdminUserRow | null>(null);
  const [creditDelta, setCreditDelta] = useState('100');
  const [creditReason, setCreditReason] = useState('');
  const [subPlanId, setSubPlanId] = useState<SaasPlanTier>('pro');
  const [subDays, setSubDays] = useState('30');
  const [grantPlanCredits, setGrantPlanCredits] = useState(true);
  const [busyAction, setBusyAction] = useState(false);

  // Plan editor draft map
  const [planDrafts, setPlanDrafts] = useState<Record<string, {
    monthlyPriceInr: string;
    monthlyCredits: string;
    dailyLimit: string;
    tagline: string;
  }>>({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ov, uRes, txRes] = await Promise.all([
        fetchAdminOverview(),
        fetchAdminUsers({ search, plan: planFilter }),
        fetchAdminTransactions(100),
      ]);
      setOverview(ov);
      setUsers(uRes.users);
      setTransactions(txRes.transactions);
      const nextDrafts: typeof planDrafts = {};
      for (const p of ov.plans) {
        nextDrafts[p.id] = {
          monthlyPriceInr: String(p.monthlyPriceInr),
          monthlyCredits: String(p.monthlyCredits),
          dailyLimit: String(p.dailyLimit),
          tagline: p.tagline,
        };
      }
      setPlanDrafts(nextDrafts);
    } catch (err) {
      if (err instanceof RudraApiError) {
        setError(err.message);
      } else {
        setError(
          err instanceof Error ? err.message : 'Admin data लोड नहीं हो सका।'
        );
      }
    } finally {
      setLoading(false);
    }
  }, [search, planFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSavePlan = async (plan: SaasPlanConfig) => {
    const draft = planDrafts[plan.id];
    if (!draft) return;
    setBusyAction(true);
    setError('');
    setNotice('');
    try {
      await adminUpdatePlan(plan.id, {
        monthlyPriceInr: plan.id === 'free' ? 0 : Number(draft.monthlyPriceInr),
        monthlyCredits: Number(draft.monthlyCredits),
        dailyLimit: Number(draft.dailyLimit),
        tagline: draft.tagline,
      });
      setNotice(`${plan.name} अपडेट हो गया।`);
      await loadAll();
      onWalletUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Plan update failed.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleAdjustCredits = async () => {
    if (!selectedUser) return;
    const delta = Number(creditDelta);
    if (!Number.isFinite(delta) || delta === 0) {
      setError('कृपया मान्य non-zero क्रेडिट संख्या लिखें (जैसे 100 या -20)।');
      return;
    }
    setBusyAction(true);
    setError('');
    setNotice('');
    try {
      await adminAdjustCredits(
        selectedUser.uid,
        delta,
        creditReason.trim() || 'Admin credit adjustment'
      );
      setNotice(`${selectedUser.email || selectedUser.uid} के क्रेडिट्स अपडेट हो गए।`);
      setCreditReason('');
      await loadAll();
      onWalletUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Credit update failed.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleUpdateSubscription = async () => {
    if (!selectedUser) return;
    setBusyAction(true);
    setError('');
    setNotice('');
    try {
      await adminUpdateSubscription(selectedUser.uid, {
        planId: subPlanId,
        status: 'active',
        durationDays: Number(subDays) || 30,
        grantPlanCredits,
        note: 'Admin dashboard update',
      });
      setNotice(`${selectedUser.email || selectedUser.uid} का प्लान बदलकर ${subPlanId.toUpperCase()} हो गया।`);
      await loadAll();
      onWalletUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Subscription update failed.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleToggleRole = async (row: SaasAdminUserRow) => {
    const nextRole: SaasRole = row.role === 'admin' ? 'user' : 'admin';
    if (row.uid === currentUserUid && nextRole !== 'admin') {
      setError('आप अपनी स्वयं की Admin भूमिका नहीं हटा सकते।');
      return;
    }
    setBusyAction(true);
    setError('');
    setNotice('');
    try {
      await adminUpdateRole(row.uid, nextRole);
      setNotice(`${row.email || row.uid} की भूमिका अब ${nextRole.toUpperCase()} है।`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Role update failed.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleExportSourceZip = async () => {
    setBusyAction(true);
    setError('');
    setNotice('');
    try {
      const result = await downloadAdminSourceZip();
      setNotice(
        t({
          hi: `${result.filename} डाउनलोड हो गई (${result.fileCount} फाइलें सुरक्षित रूप से शामिल; .env, Secrets और node_modules बाहर रखे गए)।`,
          en: `Downloaded ${result.filename} (${result.fileCount} source files included; .env, secrets, and node_modules excluded).`,
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Safe ZIP export failed.');
    } finally {
      setBusyAction(false);
    }
  };

  const maxDailyGen = overview
    ? Math.max(1, ...overview.dailyStats.map((d) => d.generations))
    : 1;

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="rounded-2xl border border-slate-800 bg-[#0f1624] p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2">
            <button
              type="button"
              onClick={onBackToDashboard}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t({ hi: 'Dashboard पर वापस जाएँ', en: 'Back to Dashboard' })}</span>
            </button>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-50">
                  {t({ hi: 'Admin Control Dashboard', en: 'Admin Control Dashboard' })}
                </h1>
                <p className="text-xs sm:text-sm text-slate-400">
                  {t({
                    hi: 'Role-Based Secure Panel · यूज़र्स, प्लान्स, क्रेडिट्स, सब्सक्रिप्शन और गतिविधि प्रबंधन',
                    en: 'Role-based secure panel · Users, plans, credits, subscriptions & activity',
                  })}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => void handleExportSourceZip()}
              disabled={busyAction}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl border border-emerald-500/45 bg-emerald-500/10 hover:bg-emerald-500/20 disabled:opacity-60 text-emerald-300 text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t({ hi: 'Export Safe ZIP', en: 'Export Safe ZIP' })}</span>
            </button>
            <button
              type="button"
              onClick={() => void loadAll()}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl border border-slate-700 bg-[#151e30] hover:border-slate-500 disabled:opacity-60 text-slate-200 text-xs sm:text-sm font-medium whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{t({ hi: 'Refresh', en: 'Refresh' })}</span>
            </button>
          </div>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="mt-5 flex flex-wrap gap-1.5 border-t border-slate-800 pt-4">
          {[
            { id: 'overview' as AdminTab, label: { hi: 'Overview', en: 'Overview' }, icon: BarChart3 },
            { id: 'users' as AdminTab, label: { hi: 'Users & Credits', en: 'Users & Credits' }, icon: Users },
            { id: 'plans' as AdminTab, label: { hi: 'Plan Pricing', en: 'Plan Pricing' }, icon: CreditCard },
            { id: 'activity' as AdminTab, label: { hi: 'Activity & Ledger', en: 'Activity & Ledger' }, icon: Activity },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'bg-[#0b111d] border border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t(tab.label)}</span>
              </button>
            );
          })}
        </div>
      </section>

      {error && <StatusAlert variant="error" message={error} />}
      {notice && <StatusAlert variant="success" message={notice} />}

      {!overview && !loading && error && (
        <section className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-6 text-center space-y-2">
          <ShieldAlert className="w-8 h-8 text-amber-400 mx-auto" aria-hidden="true" />
          <p className="text-sm font-semibold text-amber-200">
            {t({ hi: 'Admin एक्सेस प्रतिबंधित', en: 'Admin Access Restricted' })}
          </p>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            {t({
              hi: 'Admin Panel केवल सत्यापित ईमेल (`ADMIN_EMAILS`) या `ADMIN_UIDS` में दर्ज अधिकृत खातों के लिए खुलता है।',
              en: 'Admin Panel is strictly restricted to verified `ADMIN_EMAILS` or explicitly listed `ADMIN_UIDS`.',
            })}
          </p>
        </section>
      )}

      {overview && activeTab === 'overview' && (
        <div className="space-y-5">
          {/* KPI Strip */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-2xl border border-slate-800 bg-[#0f1624] p-4">
              <div className="text-xs text-slate-400">Total Users</div>
              <div className="mt-1 text-2xl font-bold text-slate-50 font-mono tabular-nums">
                {overview.totalUsers}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                Free {overview.freeUsers} · Pro {overview.proUsers} · Biz {overview.businessUsers}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-[#0f1624] p-4">
              <div className="text-xs text-slate-400">Total AI Generations</div>
              <div className="mt-1 text-2xl font-bold text-blue-300 font-mono tabular-nums">
                {overview.totalGenerations}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Active Paid: {overview.activePaidSubscriptions}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-[#0f1624] p-4">
              <div className="text-xs text-slate-400">Credits In Circulation</div>
              <div className="mt-1 text-2xl font-bold text-emerald-400 font-mono tabular-nums">
                {overview.totalCreditsInCirculation}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                Used: {overview.totalCreditsUsed}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-[#0f1624] p-4">
              <div className="text-xs text-slate-400">Payment Gateway</div>
              <div className="mt-1 text-base font-bold text-amber-300 inline-flex items-center gap-1.5">
                <Lock className="w-4 h-4" aria-hidden="true" />
                <span>
                  {overview.paymentsStatus.paymentsEnabled ? 'Active' : 'Disabled'}
                </span>
              </div>
              <div className="mt-1 text-[11px] text-slate-500 uppercase">
                {overview.paymentsStatus.provider} · {overview.paymentsStatus.mode}
              </div>
            </div>
          </section>

          {/* 14-day Daily Usage Chart (Pure Tailwind Progress Bars) */}
          <section className="rounded-2xl border border-slate-800 bg-[#0f1624] p-5 space-y-4">
            <h2 className="text-sm sm:text-base font-bold text-slate-100">
              {t({ hi: 'पिछले 14 दिनों का AI उपयोग', en: 'Last 14 Days AI Usage' })}
            </h2>
            <div className="grid grid-cols-7 sm:grid-cols-14 gap-1.5 items-end">
              {overview.dailyStats.map((day) => {
                const pct = Math.round((day.generations / maxDailyGen) * 100);
                return (
                  <div key={day.dayKey} className="flex flex-col items-center gap-1.5">
                    <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                      {day.generations}
                    </span>
                    <div className="w-full h-24 rounded-md bg-[#0b111d] border border-slate-800 flex items-end overflow-hidden">
                      <progress
                        value={pct}
                        max={100}
                        aria-label={`${day.dayKey}: ${day.generations}`}
                        className="w-full h-full opacity-90 [writing-mode:vertical-lr] [direction:rtl] [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-blue-500 [&::-moz-progress-bar]:bg-blue-500"
                      />
                    </div>
                    <span className="text-[10px] font-mono text-slate-500">
                      {day.dayKey.slice(5)}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Razorpay Payment Readiness Card */}
          <section className="rounded-2xl border border-slate-800 bg-[#0f1624] p-5 space-y-2.5">
            <h2 className="text-sm sm:text-base font-bold text-slate-100 inline-flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-400" aria-hidden="true" />
              <span>
                {t({
                  hi: 'Payment System Preparation (Razorpay)',
                  en: 'Payment System Preparation (Razorpay)',
                })}
              </span>
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              {overview.paymentsStatus.message}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1 text-xs">
              <div className="rounded-lg border border-slate-800 bg-[#0b111d] p-2.5">
                <div className="text-slate-500">ENABLE_PAYMENTS</div>
                <div className="font-mono font-semibold text-amber-300 mt-0.5">
                  {String(overview.paymentsStatus.flagEnabled)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0b111d] p-2.5">
                <div className="text-slate-500">RAZORPAY_KEY_ID</div>
                <div className="font-mono font-semibold text-slate-300 mt-0.5">
                  {overview.paymentsStatus.keyIdConfigured ? 'Set' : 'Not Set'}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0b111d] p-2.5">
                <div className="text-slate-500">RAZORPAY_KEY_SECRET</div>
                <div className="font-mono font-semibold text-slate-300 mt-0.5">
                  {overview.paymentsStatus.keySecretConfigured ? 'Set' : 'Not Set'}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0b111d] p-2.5">
                <div className="text-slate-500">WEBHOOK_SECRET</div>
                <div className="font-mono font-semibold text-slate-300 mt-0.5">
                  {overview.paymentsStatus.webhookSecretConfigured ? 'Set' : 'Not Set'}
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {overview && activeTab === 'users' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <section className="xl:col-span-8 rounded-2xl border border-slate-800 bg-[#0f1624] p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="ईमेल, नाम या UID खोजें..."
                  className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#0b111d] pl-9 pr-3 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <select
                value={planFilter}
                onChange={(e) => setPlanFilter(e.target.value)}
                aria-label="Filter users by plan"
                className="min-h-[40px] rounded-xl border border-slate-700 bg-[#0b111d] px-3 text-xs sm:text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                <option value="all">All Plans</option>
                <option value="free">Free</option>
                <option value="pro">Pro</option>
                <option value="business">Business</option>
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-3 font-medium">User</th>
                    <th className="py-2 pr-3 font-medium">Role</th>
                    <th className="py-2 pr-3 font-medium">Plan</th>
                    <th className="py-2 pr-3 font-medium text-right">Credits</th>
                    <th className="py-2 pr-3 font-medium text-right">Gen</th>
                    <th className="py-2 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {users.map((u) => (
                    <tr
                      key={u.uid}
                      className={`hover:bg-slate-800/20 ${
                        selectedUser?.uid === u.uid ? 'bg-blue-600/10' : ''
                      }`}
                    >
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-slate-200 truncate max-w-[180px]">
                          {u.email || u.displayName}
                        </div>
                        <div className="text-[10px] font-mono text-slate-500 truncate max-w-[180px]">
                          {u.uid}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 uppercase text-[11px]">
                        <span className={u.role === 'admin' ? 'text-amber-300 font-bold' : 'text-slate-400'}>
                          {u.role}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 uppercase text-[11px] font-semibold text-blue-300">
                        {u.subscription.planId}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono font-bold text-emerald-400 tabular-nums">
                        {u.wallet.balance}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-slate-300 tabular-nums">
                        {u.totalGenerations}
                      </td>
                      <td className="py-2.5 whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedUser(u);
                            setSubPlanId(u.subscription.planId);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-blue-600/20 border border-blue-500/30 text-blue-300 hover:bg-blue-600/30 text-[11px] font-medium cursor-pointer"
                        >
                          Manage
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleRole(u)}
                          disabled={busyAction}
                          className="px-2 py-1 rounded-lg border border-slate-700 text-slate-300 hover:border-slate-500 text-[11px] cursor-pointer"
                        >
                          {u.role === 'admin' ? 'Make User' : 'Make Admin'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Right Panel: Manage Selected User */}
          <section className="xl:col-span-4 rounded-2xl border border-slate-800 bg-[#0f1624] p-4 sm:p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-100 inline-flex items-center gap-1.5">
              <Coins className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              <span>{t({ hi: 'User & Credit Control', en: 'User & Credit Control' })}</span>
            </h2>

            {!selectedUser ? (
              <p className="text-xs text-slate-400">
                {t({
                  hi: 'क्रेडिट्स या सब्सक्रिप्शन बदलने के लिए बाईं ओर से किसी यूज़र पर "Manage" दबाएँ।',
                  en: 'Select a user on the left and click "Manage" to adjust credits or subscription.',
                })}
              </p>
            ) : (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-3 text-xs space-y-1">
                  <div className="font-semibold text-slate-100 truncate">
                    {selectedUser.email || selectedUser.displayName}
                  </div>
                  <div className="text-slate-400 font-mono tabular-nums">
                    Balance: <span className="text-emerald-400 font-bold">{selectedUser.wallet.balance} cr</span> · Plan: <span className="uppercase text-blue-300">{selectedUser.subscription.planId}</span>
                  </div>
                </div>

                {/* Adjust Credits */}
                <div className="space-y-2 pt-2 border-t border-slate-800">
                  <div className="text-xs font-semibold text-slate-200">Adjust Credits (+/-)</div>
                  <input
                    type="number"
                    value={creditDelta}
                    onChange={(e) => setCreditDelta(e.target.value)}
                    className="w-full min-h-[38px] rounded-xl border border-slate-700 bg-[#0b111d] px-3 text-sm text-slate-100 font-mono focus:border-blue-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={creditReason}
                    onChange={(e) => setCreditReason(e.target.value)}
                    placeholder="कारण (उदा: Bonus credits / Support refund)"
                    className="w-full min-h-[38px] rounded-xl border border-slate-700 bg-[#0b111d] px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAdjustCredits()}
                    disabled={busyAction}
                    className="w-full min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                  >
                    Apply Credit Adjustment
                  </button>
                </div>

                {/* Change Subscription */}
                <div className="space-y-2 pt-3 border-t border-slate-800">
                  <div className="text-xs font-semibold text-slate-200">Change Plan (Admin Grant)</div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={subPlanId}
                      onChange={(e) => setSubPlanId(e.target.value as SaasPlanTier)}
                      aria-label="Subscription plan"
                      className="min-h-[38px] rounded-xl border border-slate-700 bg-[#0b111d] px-2.5 text-xs text-slate-100"
                    >
                      <option value="free">Free</option>
                      <option value="pro">Pro</option>
                      <option value="business">Business</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={subDays}
                      onChange={(e) => setSubDays(e.target.value)}
                      placeholder="Days"
                      className="min-h-[38px] rounded-xl border border-slate-700 bg-[#0b111d] px-2.5 text-xs text-slate-100 font-mono"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={grantPlanCredits}
                      onChange={(e) => setGrantPlanCredits(e.target.checked)}
                    />
                    <span>प्लान के मासिक क्रेडिट्स भी जोड़ें</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleUpdateSubscription()}
                    disabled={busyAction}
                    className="w-full min-h-[38px] rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                  >
                    Save Subscription
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {overview && activeTab === 'plans' && (
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {overview.plans.map((plan) => {
            const draft = planDrafts[plan.id];
            if (!draft) return null;
            return (
              <div
                key={plan.id}
                className="rounded-2xl border border-slate-800 bg-[#0f1624] p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-slate-50">{plan.name}</h3>
                  <span className="text-[11px] font-mono text-amber-300 uppercase">
                    {plan.id}
                  </span>
                </div>

                <div className="space-y-2.5 text-xs">
                  <div>
                    <label className="block text-slate-400 mb-1">
                      Proposed Price (₹/month)
                    </label>
                    <input
                      type="number"
                      min={0}
                      disabled={plan.id === 'free'}
                      value={plan.id === 'free' ? '0' : draft.monthlyPriceInr}
                      onChange={(e) =>
                        setPlanDrafts((prev) => ({
                          ...prev,
                          [plan.id]: { ...draft, monthlyPriceInr: e.target.value },
                        }))
                      }
                      className="w-full min-h-[38px] rounded-xl border border-slate-700 bg-[#0b111d] px-3 text-slate-100 font-mono disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">
                      Monthly AI Credits
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={draft.monthlyCredits}
                      onChange={(e) =>
                        setPlanDrafts((prev) => ({
                          ...prev,
                          [plan.id]: { ...draft, monthlyCredits: e.target.value },
                        }))
                      }
                      className="w-full min-h-[38px] rounded-xl border border-slate-700 bg-[#0b111d] px-3 text-slate-100 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">
                      Overall Daily Limit
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={draft.dailyLimit}
                      onChange={(e) =>
                        setPlanDrafts((prev) => ({
                          ...prev,
                          [plan.id]: { ...draft, dailyLimit: e.target.value },
                        }))
                      }
                      className="w-full min-h-[38px] rounded-xl border border-slate-700 bg-[#0b111d] px-3 text-slate-100 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Tagline</label>
                    <textarea
                      rows={2}
                      value={draft.tagline}
                      onChange={(e) =>
                        setPlanDrafts((prev) => ({
                          ...prev,
                          [plan.id]: { ...draft, tagline: e.target.value },
                        }))
                      }
                      className="w-full rounded-xl border border-slate-700 bg-[#0b111d] px-3 py-2 text-slate-100 resize-y"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleSavePlan(plan)}
                  disabled={busyAction}
                  className="w-full min-h-[40px] rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  Save {plan.name}
                </button>
              </div>
            );
          })}
        </section>
      )}

      {overview && activeTab === 'activity' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          <section className="rounded-2xl border border-slate-800 bg-[#0f1624] p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-100 inline-flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-blue-400" aria-hidden="true" />
              <span>Platform Activity</span>
            </h2>
            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {overview.recentActivity.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-slate-800 bg-[#0b111d] p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-slate-500">
                    <span className="uppercase text-blue-300">{ev.type}</span>
                    <span>
                      {new Date(ev.createdAt).toLocaleString(lang === 'hi' ? 'hi-IN' : 'en-IN')}
                    </span>
                  </div>
                  <p className="text-slate-300 leading-relaxed">{ev.summary}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-800 bg-[#0f1624] p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-100 inline-flex items-center gap-1.5">
              <History className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              <span>Global Credit Ledger</span>
            </h2>
            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {transactions.map((tx) => (
                <div
                  key={tx.id}
                  className="rounded-xl border border-slate-800 bg-[#0b111d] p-3 flex items-start justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-200 truncate">
                      {tx.email || tx.uid}
                    </div>
                    <div className="text-slate-400 truncate">{tx.reason}</div>
                  </div>
                  <div className="text-right shrink-0 font-mono">
                    <div className={tx.amount > 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                      {tx.amount > 0 ? `+${tx.amount}` : tx.amount}
                    </div>
                    <div className="text-[10px] text-slate-500">{tx.status}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
