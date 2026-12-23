import { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Clock,
  Coins,
  CreditCard,
  History,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import {
  PLATFORM_GROUPS,
  RUDRA_MODULES,
  type PlatformGroup,
  type RudraModuleDef,
} from '../config/moduleRegistry';
import { useLanguage } from '../i18n/LanguageContext';
import type { SavedProject } from '../types';
import type { SaasWalletSnapshot } from '../utils/api';

export type DashboardDevFeature = {
  id: string;
  label: string;
  subtitle: string;
  icon: typeof Zap;
};

type RudraDashboardProps = {
  userName: string;
  userEmail: string | null;
  visibleProjects: SavedProject[];
  projectHtmlMap: Map<number, string>;
  projectsLoading: boolean;
  devFeatures: DashboardDevFeature[];
  selectedFeatureId: string;
  onOpenModule: (mod: RudraModuleDef) => void;
  onSelectDevFeature: (id: string) => void;
  onOpenAutoDev: () => void;
  onOpenStudio: () => void;
  onOpenProjects: () => void;
  onOpenPlans: () => void;
  onOpenAdmin: () => void;
  onOpenLeadManager: () => void;
  onRefreshProjects: () => void;
  onOpenProject: (project: SavedProject) => void;
  onEditProjectInAutoDev: (project: SavedProject, html: string) => void;
  walletData: SaasWalletSnapshot | null;
  walletLoading: boolean;
  verificationSending?: boolean;
  onRefreshWallet?: () => void;
  onSendVerificationEmail?: () => void;
};

export default function RudraDashboard({
  userName,
  userEmail,
  visibleProjects,
  projectHtmlMap,
  projectsLoading,
  devFeatures,
  selectedFeatureId,
  onOpenModule,
  onSelectDevFeature,
  onOpenAutoDev,
  onOpenStudio,
  onOpenProjects,
  onOpenPlans,
  onOpenAdmin,
  onOpenLeadManager,
  onRefreshProjects,
  onOpenProject,
  onEditProjectInAutoDev,
  walletData,
  walletLoading,
  verificationSending = false,
  onRefreshWallet,
  onSendVerificationEmail,
}: RudraDashboardProps) {
  const { lang, t } = useLanguage();
  const [groupFilter, setGroupFilter] = useState<'all' | PlatformGroup>('all');

  const liveCount = RUDRA_MODULES.filter((m) => m.status === 'live').length;
  const filteredModules =
    groupFilter === 'all'
      ? RUDRA_MODULES
      : RUDRA_MODULES.filter((m) => m.group === groupFilter);

  return (
    <div className="space-y-6">
      {/* Direct link to the companion RUDRA AI Platform */}
      <a
        href="https://rudra-ai-platform.onrender.com"
        target="_blank"
        rel="noopener noreferrer"
        className="flex w-full items-center justify-center gap-2.5 rounded-2xl border border-cyan-400/40 bg-gradient-to-r from-blue-700 via-indigo-600 to-violet-600 px-5 py-4 text-center text-sm sm:text-base font-bold text-white shadow-lg shadow-blue-950/30 transition hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-cyan-300"
      >
        <ExternalLink className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span>🚀 OPEN RUDRA AI PLATFORM</span>
      </a>

      {/* Welcome Hero */}
      <section className="rounded-2xl border border-slate-800 bg-[#0f1624] p-5 sm:p-7">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div className="max-w-2xl min-w-0">
            <div className="text-xs font-medium text-blue-400 truncate">
              {t({
                hi: `नमस्ते, ${userName} · ${userEmail || 'Cloud Workspace'}`,
                en: `Welcome, ${userName} · ${userEmail || 'Cloud Workspace'}`,
              })}
            </div>
            <h1 className="mt-2 text-2xl sm:text-3xl font-bold text-slate-50 leading-tight text-balance">
              RUDRA AI – Create • Grow • Earn
            </h1>
            <p className="mt-2 text-sm sm:text-base text-slate-400 leading-relaxed">
              {t({
                hi: 'एक ही सुरक्षित प्लेटफॉर्म पर सभी 5 मुख्य मॉड्यूल अब लाइव हैं — वेबसाइट/ऐप बिल्डर, पोस्टर/लोगो मेकर, सोशल कंटेंट क्रिएटर, बिज़नेस लॉन्चर और WhatsApp मार्केटिंग असिस्टेंट।',
                en: 'All 5 core modules are live in one secure workspace — Website & App Builder, Poster & Logo Maker, Social Content Creator, Business Launcher & WhatsApp Marketing Assistant.',
              })}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenAutoDev}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer"
            >
              <Zap className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {t({
                  hi: 'AI Auto Dev खोलें',
                  en: 'Open AI Auto Dev',
                })}
              </span>
            </button>
            <button
              type="button"
              onClick={onOpenLeadManager}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl border border-emerald-500/45 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer"
            >
              <BarChart3 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>RUDRA LEAD MANAGER</span>
            </button>
            <button
              type="button"
              onClick={onOpenPlans}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-700 bg-[#151e30] hover:border-slate-500 text-slate-200 text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer"
            >
              <CreditCard className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {t({
                  hi: 'Upgrade / Credit History',
                  en: 'Upgrade / Credit History',
                })}
              </span>
            </button>
            {walletData?.isAdmin === true && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t({ hi: 'Admin Panel', en: 'Admin Panel' })}</span>
              </button>
            )}
          </div>
        </div>

        {!walletData?.isAdmin && walletData?.adminHint && (
          <div className="mt-4 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3.5 space-y-2.5 text-xs sm:text-sm text-amber-100">
            <div className="space-y-1">
              <div className="font-semibold text-amber-200">
                {t({
                  hi: 'Firebase Email Verification लंबित है (email_verified: false)',
                  en: 'Firebase Email Verification Pending (email_verified: false)',
                })}
              </div>
              <p className="text-xs text-amber-200/90 leading-relaxed">
                {t({
                  hi: `${walletData.user.email || userEmail || 'आपका अकाउंट'} के Firebase ID टोकन में अभी email_verified = false है। Admin Panel सुरक्षा के लिए केवल Verified ईमेल पर खुलता है। नीचे से Firebase Verification लिंक भेजें, Gmail (Inbox/Spam) में लिंक खोलें, फिर Refresh दबाएँ।`,
                  en: `Firebase currently reports email_verified = false in the ID token for ${walletData.user.email || userEmail || 'this account'}. For security, Admin Panel unlocks only after email verification. Send the Firebase verification email below, click the link in Gmail (Inbox/Spam), then tap Refresh.`,
                })}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {onSendVerificationEmail && (
                <button
                  type="button"
                  onClick={onSendVerificationEmail}
                  disabled={verificationSending || walletLoading}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  {verificationSending
                    ? t({ hi: 'भेजा जा रहा है...', en: 'Sending...' })
                    : t({ hi: 'Verification Email भेजें', en: 'Send Verification Email' })}
                </button>
              )}
              {onRefreshWallet && (
                <button
                  type="button"
                  onClick={onRefreshWallet}
                  disabled={walletLoading || verificationSending}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-60 text-amber-100 text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  {walletLoading
                    ? t({ hi: 'जाँच हो रही है...', en: 'Checking...' })
                    : t({ hi: 'Verify के बाद Refresh करें', en: 'Refresh After Verify' })}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Live SaaS Metrics Strip */}
        <div className="mt-6 pt-5 border-t border-slate-800 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-x-4 gap-y-5">
          <div>
            <div className="text-xs text-slate-400">
              {t({ hi: 'Current Plan', en: 'Current Plan' })}
            </div>
            <div className="mt-1 text-xl font-bold text-slate-50 uppercase">
              {walletData?.subscription.planId || 'Free'}
            </div>
            <div className="mt-0.5 text-[11px] text-emerald-400 capitalize">
              {walletData?.subscription.status || 'active'}
            </div>
          </div>

          <div>
            <div className="text-xs text-blue-300 inline-flex items-center gap-1">
              <Coins className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t({ hi: 'Available Credits', en: 'Available Credits' })}</span>
            </div>
            <div className="mt-1 text-2xl font-bold text-blue-300 font-mono tabular-nums">
              {walletData ? walletData.wallet.balance : walletLoading ? '...' : '—'}
            </div>
            <button
              type="button"
              onClick={onOpenPlans}
              className="mt-0.5 text-[11px] text-slate-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              <History className="w-3 h-3" aria-hidden="true" />
              <span>{t({ hi: 'History देखें', en: 'View History' })}</span>
            </button>
          </div>

          <div>
            <div className="text-xs text-slate-400">
              {t({ hi: 'Daily Usage', en: 'Daily Usage' })}
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-50 font-mono tabular-nums">
              {walletData ? `${walletData.usageToday.total}/${walletData.usageToday.limit}` : '—'}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
              {walletData
                ? t({
                    hi: `${walletData.usageToday.creditsUsed} cr आज`,
                    en: `${walletData.usageToday.creditsUsed} cr today`,
                  })
                : t({ hi: 'आज की सीमा', en: 'Daily cap' })}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-400">
              {t({ hi: 'Total AI Generations', en: 'Total AI Generations' })}
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-50 font-mono tabular-nums">
              {walletData ? walletData.totalGenerations : '0'}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500">
              {liveCount}/{RUDRA_MODULES.length} {t({ hi: 'Modules लाइव', en: 'Modules live' })}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-400">
              {t({ hi: 'Saved Projects', en: 'Saved Projects' })}
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-50 font-mono tabular-nums">
              {visibleProjects.length}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
              {t({
                hi: `${projectHtmlMap.size} लाइव प्रीव्यू`,
                en: `${projectHtmlMap.size} live previews`,
              })}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-400">
              {t({ hi: 'Cloud & Billing', en: 'Cloud & Billing' })}
            </div>
            <div
              className={`mt-1 text-sm font-semibold ${
                projectsLoading ? 'text-blue-400' : 'text-emerald-400'
              }`}
            >
              {projectsLoading
                ? t({ hi: 'Sync हो रहा है...', en: 'Syncing...' })
                : t({ hi: 'Firestore Connected', en: 'Firestore Connected' })}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 inline-flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>
                {walletData?.paymentsStatus.paymentsEnabled
                  ? t({ hi: 'Payment Active', en: 'Billing Active' })
                  : t({ hi: 'Free Safe Mode', en: 'No Billing Active' })}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 5 Core Modules Workspace Grid */}
      <section className="space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-100">
              {t({
                hi: 'प्लेटफॉर्म मॉड्यूल (5 Core Modules)',
                en: 'Platform Modules (5 Core Modules)',
              })}
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
              {t({
                hi: 'हर मॉड्यूल को पूरा बनाने और टेस्ट करने के बाद अगला मॉड्यूल सक्रिय होगा।',
                en: 'Each module is built, tested, and verified before the next one goes live.',
              })}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter modules by group"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#0f1624] border border-slate-800 self-start sm:self-auto overflow-x-auto max-w-full"
          >
            <button
              type="button"
              role="tab"
              aria-selected={groupFilter === 'all'}
              onClick={() => setGroupFilter('all')}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                groupFilter === 'all'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {t({ hi: 'सभी', en: 'All' })}
            </button>
            {PLATFORM_GROUPS.map((g) => (
              <button
                key={g.id}
                type="button"
                role="tab"
                aria-selected={groupFilter === g.id}
                onClick={() => setGroupFilter(g.id)}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  groupFilter === g.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {t(g.label)}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredModules.map((mod) => {
            const Icon = mod.icon;
            const isLive = mod.status === 'live';
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => onOpenModule(mod)}
                className={`group text-left rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-colors cursor-pointer min-h-[176px] ${
                  isLive
                    ? 'border-blue-500/50 bg-[#0f1624] hover:border-blue-400'
                    : 'border-slate-800 bg-[#0f1624] hover:border-slate-600'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                        isLive
                          ? 'bg-blue-600/15 border-blue-500/40 text-blue-400'
                          : 'bg-[#151e30] border-slate-700 text-slate-300'
                      }`}
                    >
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <span
                      className={`text-xs font-medium flex items-center gap-1 whitespace-nowrap ${
                        isLive ? 'text-emerald-400' : 'text-slate-400'
                      }`}
                    >
                      {!isLive && <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />}
                      <span>
                        {isLive
                          ? t({ hi: 'सक्रिय', en: 'Active' })
                          : t({ hi: 'आगामी', en: 'Planned' })}
                      </span>
                    </span>
                  </div>

                  <h3 className="mt-3.5 text-base font-semibold text-slate-100 group-hover:text-blue-300 transition-colors">
                    {t(mod.name)}
                  </h3>
                  <p className="mt-1.5 text-xs sm:text-sm text-slate-400 leading-relaxed line-clamp-3">
                    {t(mod.description)}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-400 capitalize font-mono">
                    {mod.group} · {mod.requiredTier}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      isLive ? 'text-blue-400' : 'text-slate-300'
                    }`}
                  >
                    <span>
                      {isLive
                        ? t({ hi: 'खोलें', en: 'Launch' })
                        : t({ hi: 'रोडमैप देखें', en: 'View Plan' })}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Preserved Live Developer Suite (Module 1 Sub-Tools) */}
      <section className="rounded-2xl border border-slate-800 bg-[#0f1624] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-800">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-100">
              {t({
                hi: 'AI Website & App Builder — सभी लाइव टूल्स',
                en: 'AI Website & App Builder — All Live Tools',
              })}
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
              {t({
                hi: 'आपके सभी मौजूदा RUDRA AI DEVELOPER टूल्स यहाँ 100% सुरक्षित व उपलब्ध हैं।',
                en: 'All existing RUDRA AI DEVELOPER tools remain 100% preserved and ready here.',
              })}
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            {devFeatures.length} {lang === 'en' ? 'tools' : 'टूल्स'}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {devFeatures.map((feat) => {
            const Icon = feat.icon;
            const isSelected = selectedFeatureId === feat.id;
            return (
              <button
                key={feat.id}
                type="button"
                onClick={() => onSelectDevFeature(feat.id)}
                className={`text-left rounded-xl border p-3.5 sm:p-4 transition-colors cursor-pointer flex items-start gap-3 min-h-[76px] ${
                  isSelected
                    ? 'border-blue-500 bg-blue-950/30'
                    : 'border-slate-800 bg-[#0b111d] hover:border-slate-600'
                }`}
              >
                <div className="w-9 h-9 rounded-lg bg-[#151e30] border border-slate-700/80 flex items-center justify-center text-blue-400 shrink-0">
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-100 truncate">
                    {feat.label}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-400 leading-relaxed">
                    {feat.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Cloud Projects */}
      <section className="rounded-2xl border border-slate-800 bg-[#0f1624] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
          <h2 className="text-base sm:text-lg font-bold text-slate-100 tabular-nums">
            {t({
              hi: `हाल के प्रोजेक्ट (${visibleProjects.length})`,
              en: `Recent Projects (${visibleProjects.length})`,
            })}
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefreshProjects}
              disabled={projectsLoading}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-700 bg-[#151e30] hover:border-slate-500 disabled:opacity-55 text-slate-200 text-xs font-medium whitespace-nowrap cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${projectsLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={onOpenProjects}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              <span>{t({ hi: 'सभी देखें', en: 'View All' })}</span>
            </button>
          </div>
        </div>

        {projectsLoading && visibleProjects.length === 0 ? (
          <div className="mt-4 space-y-2.5">
            {[1, 2, 3].map((row) => (
              <div
                key={row}
                className="h-14 rounded-xl bg-slate-800/50 animate-pulse"
              />
            ))}
          </div>
        ) : visibleProjects.length === 0 ? (
          <div className="mt-4 text-sm text-slate-400 flex flex-wrap items-center justify-between gap-3">
            <span>
              {t({
                hi: 'अभी कोई Project Save नहीं है। अपना पहला प्रोजेक्ट बनाएँ।',
                en: 'No saved projects yet. Start creating your first project.',
              })}
            </span>
            <button
              type="button"
              onClick={onOpenStudio}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              {t({ hi: 'AI Studio में शुरू करें', en: 'Start in AI Studio' })}
            </button>
          </div>
        ) : (
          <div className="mt-3 divide-y divide-slate-800/80">
            {visibleProjects.slice(0, 5).map((project) => {
              const projectHtml = projectHtmlMap.get(project.id);
              return (
                <div
                  key={project.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProject(project)}
                    className="text-left min-w-0 flex-1 cursor-pointer group"
                  >
                    <div className="text-sm font-semibold text-slate-100 group-hover:text-blue-400 truncate transition-colors">
                      {project.title}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400 flex items-center gap-2 font-mono tabular-nums truncate">
                      {project.feature && <span>{project.feature}</span>}
                      {project.feature && <span aria-hidden="true">·</span>}
                      <span>{project.date}</span>
                    </div>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    {projectHtml && (
                      <button
                        type="button"
                        onClick={() => onEditProjectInAutoDev(project, projectHtml)}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-700 bg-[#151e30] hover:border-blue-500 text-slate-200 text-xs font-medium whitespace-nowrap cursor-pointer"
                      >
                        {t({ hi: 'Edit in Auto Dev', en: 'Edit in Auto Dev' })}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
