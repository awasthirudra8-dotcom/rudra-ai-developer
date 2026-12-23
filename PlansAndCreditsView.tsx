import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Clock,
  Coins,
  CreditCard,
  History,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import {
  fetchPublicPlans,
  type SaasModuleKey,
  type SaasPlanConfig,
  type SaasWalletSnapshot,
} from '../utils/api';
import StatusAlert from './StatusAlert';

type PlansAndCreditsViewProps = {
  userEmail: string | null;
  projectCount: number;
  walletData: SaasWalletSnapshot | null;
  walletLoading: boolean;
  onRefreshWallet: () => void;
  onBackToDashboard: () => void;
};

const MODULE_COST_LABELS: Array<{ key: SaasModuleKey; hi: string; en: string }> = [
  { key: 'chat', hi: 'AI Studio / Auto Dev / Code Editor / Terminal', en: 'AI Studio / Auto Dev / Code Editor / Terminal' },
  { key: 'poster', hi: 'AI Poster & Logo Maker (Layout)', en: 'AI Poster & Logo Maker (Layout)' },
  { key: 'image', hi: 'Real AI Image Generation (अभी बंद)', en: 'Real AI Image Generation (Disabled)' },
  { key: 'social', hi: 'Social Media Content Creator', en: 'Social Media Content Creator' },
  { key: 'business', hi: 'AI Business Launcher', en: 'AI Business Launcher' },
  { key: 'whatsapp', hi: 'WhatsApp Marketing Assistant', en: 'WhatsApp Marketing Assistant' },
];

export default function PlansAndCreditsView({
  userEmail,
  projectCount,
  walletData,
  walletLoading,
  onRefreshWallet,
  onBackToDashboard,
}: PlansAndCreditsViewProps) {
  const { lang, t } = useLanguage();
  const [plans, setPlans] = useState<SaasPlanConfig[]>([]);
  const [creditCosts, setCreditCosts] = useState<Record<SaasModuleKey, number> | null>(null);
  const [plansError, setPlansError] = useState('');
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [upgradeModalPlan, setUpgradeModalPlan] = useState<SaasPlanConfig | null>(null);

  const loadPlans = useCallback(async () => {
    setLoadingPlans(true);
    setPlansError('');
    try {
      const res = await fetchPublicPlans();
      setPlans(res.plans);
      setCreditCosts(res.creditCosts);
    } catch (err) {
      setPlansError(
        err instanceof Error ? err.message : 'Plans लोड नहीं हो सके।'
      );
    } finally {
      setLoadingPlans(false);
    }
  }, []);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  const currentPlanId = walletData?.subscription.planId || 'free';
  const currentBalance = walletData?.wallet.balance ?? 0;
  const effectiveCosts = walletData?.creditCosts || creditCosts;
  const paymentsEnabled = walletData?.paymentsStatus.paymentsEnabled === true;

  const formatDate = (iso: string | null | undefined) => {
    if (!iso) return t({ hi: 'कोई समाप्ति नहीं', en: 'No expiry' });
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToDashboard}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-800 bg-[#0f1624] hover:border-slate-600 text-slate-300 hover:text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t({ hi: 'Dashboard पर वापस जाएँ', en: 'Back to Dashboard' })}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onRefreshWallet();
            void loadPlans();
          }}
          disabled={walletLoading || loadingPlans}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-lg border border-slate-700 bg-[#151e30] hover:border-slate-500 disabled:opacity-60 text-slate-200 text-xs sm:text-sm font-medium cursor-pointer"
        >
          <RefreshCw
            className={`w-4 h-4 shrink-0 ${walletLoading || loadingPlans ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>{t({ hi: 'Refresh Wallet', en: 'Refresh Wallet' })}</span>
        </button>
      </div>

      {/* Live AI Credit Wallet Summary */}
      <section className="rounded-2xl border border-slate-800 bg-[#0f1624] p-5 sm:p-7 space-y-5">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-50">
              {t({
                hi: 'AI Credit Wallet & Subscription Plans',
                en: 'AI Credit Wallet & Subscription Plans',
              })}
            </h1>
            <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">
              {t({
                hi: 'आपका वास्तविक AI Credit Wallet और Subscription स्थिति सर्वर पर सुरक्षित है। Payment Gateway (Razorpay) का आर्किटेक्चर तैयार है, पर आपकी स्पष्ट अनुमति मिलने तक यह पूरी तरह निष्क्रिय है।',
                en: 'Your real AI Credit Wallet and subscription status are server-validated. Razorpay architecture is prepared but strictly disabled until your explicit approval.',
              })}
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 shrink-0">
            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {paymentsEnabled
                ? t({ hi: 'Payment Active', en: 'Payment Active' })
                : t({ hi: 'Payment निष्क्रिय (Free Safe Mode)', en: 'Payments Disabled (Safe Mode)' })}
            </span>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-800 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-4">
            <div className="text-xs text-slate-400">
              {t({ hi: 'Current Plan', en: 'Current Plan' })}
            </div>
            <div className="mt-1 text-xl font-bold text-slate-50 uppercase">
              {walletData?.subscription.planName || 'Free Plan'}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 truncate">
              {userEmail || t({ hi: 'सत्यापित अकाउंट', en: 'Verified account' })}
            </div>
          </div>

          <div className="rounded-xl border border-blue-500/30 bg-blue-500/5 p-4">
            <div className="text-xs text-blue-300 inline-flex items-center gap-1">
              <Coins className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t({ hi: 'Available Credits', en: 'Available Credits' })}</span>
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-50 font-mono tabular-nums">
              {walletData ? currentBalance : '—'}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400 font-mono tabular-nums">
              {walletData
                ? t({
                    hi: `कुल प्राप्त: ${walletData.wallet.lifetimeGranted} · वापस: ${walletData.wallet.lifetimeRefunded}`,
                    en: `Granted: ${walletData.wallet.lifetimeGranted} · Refunded: ${walletData.wallet.lifetimeRefunded}`,
                  })
                : 'Loading...'}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-4">
            <div className="text-xs text-slate-400">
              {t({ hi: 'Daily Usage (आज)', en: 'Daily Usage (Today)' })}
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-50 font-mono tabular-nums">
              {walletData
                ? `${walletData.usageToday.total} / ${walletData.usageToday.limit}`
                : '—'}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
              {walletData
                ? t({
                    hi: `आज क्रेडिट उपयोग: ${walletData.usageToday.creditsUsed}`,
                    en: `Credits used today: ${walletData.usageToday.creditsUsed}`,
                  })
                : 'Loading...'}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-4">
            <div className="text-xs text-slate-400">
              {t({ hi: 'Subscription Status', en: 'Subscription Status' })}
            </div>
            <div className="mt-1 text-base font-bold text-emerald-400 capitalize">
              {walletData?.subscription.status || 'active'}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500">
              {t({
                hi: `${walletData?.totalGenerations ?? 0} AI · ${projectCount} Projects`,
                en: `${walletData?.totalGenerations ?? 0} AI · ${projectCount} Projects`,
              })}
            </div>
          </div>
        </div>
      </section>

      {plansError && <StatusAlert variant="error" message={plansError} />}

      {/* Dynamic Subscription Plans Grid (Editable from Admin Dashboard) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base sm:text-lg font-bold text-slate-100">
            {t({
              hi: 'Subscription Plans (प्रस्तावित कीमतें)',
              en: 'Subscription Plans (Proposed Pricing)',
            })}
          </h2>
          <span className="text-xs text-slate-400">
            {t({
              hi: 'Admin Panel से कीमत व क्रेडिट्स बदले जा सकते हैं',
              en: 'Prices & credits editable from Admin Panel',
            })}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
          {plans.map((plan) => {
            const isActive = plan.id === currentPlanId;
            return (
              <article
                key={plan.id}
                className={`rounded-2xl border p-5 sm:p-6 flex flex-col justify-between gap-5 ${
                  isActive
                    ? 'border-blue-500 bg-[#0f1624]'
                    : 'border-slate-800 bg-[#0f1624]'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-bold text-slate-50">{plan.name}</h3>
                      <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                        {plan.tagline}
                      </p>
                    </div>
                    <span
                      className={`text-[11px] font-semibold whitespace-nowrap ${
                        isActive ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      {isActive
                        ? t({ hi: 'सक्रिय प्लान', en: 'Active Plan' })
                        : plan.isProposedPricing
                          ? t({ hi: 'प्रस्तावित', en: 'Proposed' })
                          : plan.badge}
                    </span>
                  </div>

                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl font-bold text-slate-50 font-mono tabular-nums">
                      ₹{plan.monthlyPriceInr}
                    </span>
                    <span className="text-xs text-slate-400">
                      {t({ hi: '/ महीना', en: '/ month' })}
                    </span>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-[#0b111d] px-3.5 py-2.5 flex items-center justify-between text-xs">
                    <span className="text-slate-400">
                      {t({ hi: 'AI Credits / माह', en: 'AI Credits / mo' })}
                    </span>
                    <span className="font-mono font-bold text-blue-300 tabular-nums">
                      {plan.monthlyCredits}
                    </span>
                  </div>

                  <div className="space-y-2.5 pt-2 border-t border-slate-800">
                    {plan.features.map((feat, idx) => (
                      <div key={idx} className="flex items-start gap-2 text-xs sm:text-sm">
                        <Check
                          className={`w-4 h-4 mt-0.5 shrink-0 ${
                            isActive ? 'text-emerald-400' : 'text-blue-400'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="text-slate-300">{feat}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-800">
                  {isActive ? (
                    <div className="w-full min-h-[42px] rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-xs font-semibold flex items-center justify-center gap-1.5">
                      <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {t({ hi: 'आपका वर्तमान सक्रिय प्लान', en: 'Your current active plan' })}
                      </span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setUpgradeModalPlan(plan)}
                      className="w-full min-h-[42px] rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <CreditCard className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {t({ hi: `${plan.name} चुनें / Upgrade`, en: `Upgrade to ${plan.name}` })}
                      </span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Transparent Credit Cost Table */}
      <section className="rounded-2xl border border-slate-800 bg-[#0f1624] p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-blue-400" aria-hidden="true" />
          <h2 className="text-sm sm:text-base font-bold text-slate-100">
            {t({
              hi: 'प्रति AI अनुरोध क्रेडिट दर (Server-Verified)',
              en: 'Credit Cost per AI Request (Server-Verified)',
            })}
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {MODULE_COST_LABELS.map((item) => (
            <div
              key={item.key}
              className="rounded-xl border border-slate-800 bg-[#0b111d] px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
            >
              <span className="text-slate-300 leading-snug">{item[lang]}</span>
              <span className="font-mono font-bold text-blue-300 whitespace-nowrap tabular-nums">
                {effectiveCosts ? `${effectiveCosts[item.key]} cr` : '—'}
              </span>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-slate-400">
          {t({
            hi: 'असफल Gemini API कॉल या ब्लॉक होने पर आपके क्रेडिट अपने आप वापस (Auto-Refund) कर दिए जाते हैं और इसकी एंट्री नीचे Transaction History में दिखती है।',
            en: 'If a Gemini API call fails or is blocked, reserved credits are automatically refunded and recorded in your transaction history below.',
          })}
        </p>
      </section>

      {/* Credit Transaction History */}
      <section
        id="credit-history-section"
        className="rounded-2xl border border-slate-800 bg-[#0f1624] p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-blue-400" aria-hidden="true" />
            <h2 className="text-sm sm:text-base font-bold text-slate-100">
              {t({
                hi: 'Credit Transaction History (लाइव लेज़र)',
                en: 'Credit Transaction History (Live Ledger)',
              })}
            </h2>
          </div>
          <span className="text-xs text-slate-400 font-mono tabular-nums">
            {walletData ? `${walletData.transactions.length} records` : '0 records'}
          </span>
        </div>

        {!walletData || walletData.transactions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 bg-[#0b111d] p-6 text-center text-xs text-slate-400">
            {t({
              hi: 'अभी कोई क्रेडिट लेनदेन दर्ज नहीं है।',
              en: 'No credit transactions recorded yet.',
            })}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2.5 pr-3 font-medium">
                    {t({ hi: 'प्रकार', en: 'Type' })}
                  </th>
                  <th className="py-2.5 pr-3 font-medium">
                    {t({ hi: 'विवरण', en: 'Details' })}
                  </th>
                  <th className="py-2.5 pr-3 font-medium text-right">
                    {t({ hi: 'Credits', en: 'Credits' })}
                  </th>
                  <th className="py-2.5 pr-3 font-medium text-right">
                    {t({ hi: 'Balance', en: 'Balance' })}
                  </th>
                  <th className="py-2.5 pr-3 font-medium">
                    {t({ hi: 'Status', en: 'Status' })}
                  </th>
                  <th className="py-2.5 font-medium whitespace-nowrap">
                    {t({ hi: 'समय', en: 'Time' })}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {walletData.transactions.map((tx) => {
                  const isPositive = tx.amount > 0;
                  return (
                    <tr key={tx.id} className="hover:bg-slate-800/20">
                      <td className="py-2.5 pr-3 font-semibold uppercase text-[11px] text-slate-300 whitespace-nowrap">
                        {tx.type}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-300 max-w-xs truncate">
                        {tx.reason}
                      </td>
                      <td
                        className={`py-2.5 pr-3 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                          isPositive ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {isPositive ? `+${tx.amount}` : tx.amount}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-slate-200 tabular-nums whitespace-nowrap">
                        {tx.balanceAfter}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <span
                          className={`text-[11px] font-medium ${
                            tx.status === 'refunded'
                              ? 'text-amber-300'
                              : tx.status === 'completed'
                                ? 'text-emerald-400'
                                : 'text-blue-300'
                          }`}
                        >
                          {tx.status}
                        </span>
                      </td>
                      <td className="py-2.5 text-slate-400 whitespace-nowrap font-mono text-[11px]">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          {formatDate(tx.createdAt)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Honest Upgrade / Payment Approval Modal */}
      {upgradeModalPlan && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#0f1624] p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-50">
                  {upgradeModalPlan.name} (₹{upgradeModalPlan.monthlyPriceInr}/
                  {t({ hi: 'माह', en: 'mo' })})
                </h3>
                <p className="text-xs text-amber-300 mt-0.5 inline-flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {t({
                      hi: 'Payment Gateway अभी सक्रिय नहीं है',
                      en: 'Payment Gateway Not Active Yet',
                    })}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUpgradeModalPlan(null)}
                aria-label="Close dialog"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-4 space-y-2 text-xs text-slate-300 leading-relaxed">
              <p>
                {t({
                  hi: `यह कीमत (${upgradeModalPlan.monthlyPriceInr > 0 ? `₹${upgradeModalPlan.monthlyPriceInr}/महीना` : '₹0'}) और ${upgradeModalPlan.monthlyCredits} AI Credits अभी प्रस्तावित (Proposed) हैं।`,
                  en: `This price (₹${upgradeModalPlan.monthlyPriceInr}/month) and ${upgradeModalPlan.monthlyCredits} AI Credits are currently proposed.`,
                })}
              </p>
              <p className="text-slate-400">
                {t({
                  hi: 'सुरक्षा नियम के अनुसार Razorpay Payment Gateway को आपकी स्पष्ट अनुमति के बिना चालू नहीं किया गया है। कोई पैसा नहीं कटेगा और कोई नकली सब्सक्रिप्शन चालू नहीं होगा।',
                  en: 'Per safety rules, Razorpay checkout is strictly disabled pending owner approval. No money is charged and no fake subscription is activated.',
                })}
              </p>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUpgradeModalPlan(null)}
                className="min-h-[40px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-semibold cursor-pointer"
              >
                {t({ hi: 'ठीक है, समझ गया', en: 'Got it' })}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
