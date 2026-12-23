import { ArrowLeft, CheckCircle2, Clock, ShieldCheck, Zap } from 'lucide-react';
import { RUDRA_MODULES, type RudraModuleDef } from '../config/moduleRegistry';
import { useLanguage } from '../i18n/LanguageContext';

type UpcomingModuleViewProps = {
  moduleDef: RudraModuleDef;
  onBackToDashboard: () => void;
  onOpenBuilder: () => void;
  onOpenPlans: () => void;
};

export default function UpcomingModuleView({
  moduleDef,
  onBackToDashboard,
  onOpenBuilder,
  onOpenPlans,
}: UpcomingModuleViewProps) {
  const { t } = useLanguage();
  const Icon = moduleDef.icon;

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={onBackToDashboard}
        className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-800 bg-[#0f1624] hover:border-slate-600 text-slate-300 hover:text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{t({ hi: 'Dashboard पर वापस जाएँ', en: 'Back to Dashboard' })}</span>
      </button>

      <section className="rounded-2xl border border-slate-800 bg-[#0f1624] p-5 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-800 pb-5">
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-[#151e30] border border-slate-700 flex items-center justify-center text-indigo-400 shrink-0">
              <Icon className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-mono text-slate-400 uppercase tracking-wider">
                {t({
                  hi: `Module ${moduleDef.order} of ${RUDRA_MODULES.length} · ${moduleDef.group} · ${moduleDef.requiredTier}`,
                  en: `Module ${moduleDef.order} of ${RUDRA_MODULES.length} · ${moduleDef.group} · ${moduleDef.requiredTier}`,
                })}
              </div>
              <h1 className="mt-1 text-xl sm:text-2xl font-bold text-slate-50">
                {t(moduleDef.name)}
              </h1>
              <p className="mt-2 text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
                {t(moduleDef.description)}
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300 shrink-0 self-start">
            <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {t({ hi: 'रोडमैप में निर्धारित', en: 'Scheduled on Roadmap' })}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div>
            <h2 className="text-sm font-semibold text-slate-100 mb-3">
              {t({
                hi: 'इस मॉड्यूल में शामिल होने वाली सुविधाएँ',
                en: 'Planned Capabilities',
              })}
            </h2>
            <ul className="space-y-2.5">
              {moduleDef.plannedHighlights.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-sm text-slate-300 leading-relaxed"
                >
                  <CheckCircle2
                    className="w-4 h-4 text-blue-400 mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{t(item)}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-4">
            <div className="border-l-2 border-blue-500/60 pl-4 space-y-1">
              <div className="text-xs font-semibold text-slate-200">
                {t({ hi: 'AI क्रेडिट और उपयोग नीति', en: 'AI Credit & Usage Policy' })}
              </div>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                {t(moduleDef.creditRule)}
              </p>
            </div>

            <div className="border-l-2 border-emerald-500/60 pl-4 space-y-1">
              <div className="text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                <span>{t({ hi: 'सुरक्षा गारंटी', en: 'Security Guarantee' })}</span>
              </div>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                {t(moduleDef.safetyNote)}
              </p>
            </div>
          </div>
        </div>

        <div className="pt-5 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-slate-400">
            {t({
              hi: 'यह मॉड्यूल चरणबद्ध विकास योजना के तहत एक-एक करके बनाया और टेस्ट किया जाएगा। अभी कोई सशुल्क सेवा चालू नहीं है।',
              en: 'This module will be built and tested one at a time in the rollout roadmap. No paid services are active yet.',
            })}
          </p>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenPlans}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-700 bg-[#151e30] hover:border-slate-500 text-slate-200 text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer"
            >
              {t({ hi: 'Plans & Credits देखें', en: 'View Plans & Credits' })}
            </button>
            <button
              type="button"
              onClick={onOpenBuilder}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer"
            >
              <Zap className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {t({
                  hi: 'लाइव Website & App Builder खोलें',
                  en: 'Open Live Builder',
                })}
              </span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
