import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Briefcase,
  CalendarDays,
  Check,
  ClipboardCopy,
  Download,
  ExternalLink,
  FolderPlus,
  Globe,
  Loader2,
  Megaphone,
  MessageCircle,
  Package,
  RefreshCw,
  Rocket,
  Share2,
  ShieldCheck,
  Sparkles,
  Tag,
  Users,
} from 'lucide-react';
import {
  buildSafeWhatsAppShareUrl,
  buildWebsitePromptFromBusinessResult,
  BUSINESS_BUDGETS,
  BUSINESS_CATEGORIES,
  BUSINESS_LANGUAGES,
  BUSINESS_LEVELS,
  BUSINESS_TOOLS,
  BUSINESS_TYPES,
  formatBusinessResultAsMarkdown,
  type BusinessBudgetId,
  type BusinessCategoryId,
  type BusinessGeneratedResult,
  type BusinessLanguage,
  type BusinessLevel,
  type BusinessResultMeta,
  type BusinessToolId,
  type BusinessTypeId,
} from '../config/businessTemplates';
import { auth } from '../firebase';
import { useLanguage } from '../i18n/LanguageContext';
import type { SavedProject } from '../types';
import {
  fetchBusinessUsage,
  generateBusinessContent,
  RudraApiError,
  type BusinessUsageInfo,
} from '../utils/api';
import { upsertFirestoreUserProjectResult } from '../utils/firestoreProjects';
import { downloadSingleFile } from '../utils/multiFileProject';
import { createUserProject } from '../utils/projectStorage';
import StatusAlert from './StatusAlert';

type BusinessLauncherProps = {
  userUid: string;
  onBackToDashboard: () => void;
  onProjectSaved: (updated: SavedProject[]) => void;
  onSyncError: (errMsg: string) => void;
  onSendBriefToStudio: (briefPrompt: string) => void;
};

const MAX_FIRESTORE_ANSWER_BYTES = 480_000;

export default function BusinessLauncher({
  userUid,
  onBackToDashboard,
  onProjectSaved,
  onSyncError,
  onSendBriefToStudio,
}: BusinessLauncherProps) {
  const { lang, t } = useLanguage();

  const [mode, setMode] = useState<'starter-kit' | 'tools'>('starter-kit');
  const [selectedToolId, setSelectedToolId] =
    useState<Exclude<BusinessToolId, 'starter-kit'>>('business-idea');

  const activeToolId: BusinessToolId =
    mode === 'starter-kit' ? 'starter-kit' : selectedToolId;

  const [businessIdea, setBusinessIdea] = useState('');
  const [category, setCategory] = useState<BusinessCategoryId>('digital-agency');
  const [businessType, setBusinessType] = useState<BusinessTypeId>('hybrid');
  const [budget, setBudget] = useState<BusinessBudgetId>('10k-50k');
  const [location, setLocation] = useState('');
  const [targetAudience, setTargetAudience] = useState('');
  const [level, setLevel] = useState<BusinessLevel>('beginner');
  const [contentLang, setContentLang] = useState<BusinessLanguage>(
    lang === 'en' ? 'en' : 'hi'
  );
  const [extraNotes, setExtraNotes] = useState('');

  const [usage, setUsage] = useState<BusinessUsageInfo | null>(null);
  const [usageError, setUsageError] = useState('');

  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<{
    message: string;
    hint?: string;
    isCopyrightBlocked: boolean;
  } | null>(null);

  const [result, setResult] = useState<BusinessGeneratedResult | null>(null);
  const [resultMeta, setResultMeta] = useState<BusinessResultMeta | null>(null);

  const [saving, setSaving] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<{
    type: 'ok' | 'err' | 'info';
    text: string;
  } | null>(null);

  const activeToolSpec = BUSINESS_TOOLS.find((tool) => tool.id === selectedToolId) || BUSINESS_TOOLS[0];
  const activeCategory =
    BUSINESS_CATEGORIES.find((c) => c.id === category) || BUSINESS_CATEGORIES[0];
  const activeType =
    BUSINESS_TYPES.find((bt) => bt.id === businessType) || BUSINESS_TYPES[0];
  const activeBudget =
    BUSINESS_BUDGETS.find((b) => b.id === budget) || BUSINESS_BUDGETS[0];

  const loadUsage = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      setUsageError('');
      const info = await fetchBusinessUsage();
      setUsage(info);
    } catch (err) {
      setUsageError(
        err instanceof Error
          ? err.message
          : t({
              hi: 'Usage limit लोड नहीं हो सका।',
              en: 'Could not load usage limits.',
            })
      );
    }
  }, [t]);

  useEffect(() => {
    void loadUsage();
  }, [loadUsage]);

  const markCopied = useCallback((key: string, msg?: string) => {
    setCopiedKey(key);
    if (msg) {
      setStatusNotice({ type: 'ok', text: msg });
    }
    window.setTimeout(() => {
      setCopiedKey((curr) => (curr === key ? null : curr));
    }, 2000);
  }, []);

  const copyText = useCallback(
    async (text: string, key: string, successLabel?: string) => {
      if (!text.trim()) return;
      try {
        await navigator.clipboard.writeText(text);
        markCopied(key, successLabel);
      } catch {
        setStatusNotice({
          type: 'err',
          text: t({
            hi: 'Clipboard में Copy नहीं हो सका। कृपया टेक्स्ट चुनकर Copy करें।',
            en: 'Could not copy to clipboard. Please select and copy manually.',
          }),
        });
      }
    },
    [markCopied, t]
  );

  const markdownOutput = useMemo(() => {
    if (!result || !resultMeta) return '';
    return formatBusinessResultAsMarkdown(result, resultMeta);
  }, [result, resultMeta]);

  async function handleGenerate() {
    const cleanIdea = businessIdea.trim();
    if (!cleanIdea) {
      setGenError({
        message: t({
          hi: 'कृपया पहले अपना Business Idea या विवरण लिखें।',
          en: 'Please enter your business idea or brief first.',
        }),
        isCopyrightBlocked: false,
      });
      return;
    }

    if (generating) return;
    setGenerating(true);
    setGenError(null);
    setStatusNotice(null);

    try {
      const response = await generateBusinessContent({
        toolId: activeToolId,
        businessIdea: cleanIdea,
        category,
        businessType,
        budget,
        location: location.trim() || undefined,
        targetAudience: targetAudience.trim() || undefined,
        level,
        language: contentLang,
        extraNotes: extraNotes.trim() || undefined,
      });

      setResult(response.result);
      setResultMeta({
        toolId: activeToolId,
        toolLabel:
          activeToolId === 'starter-kit'
            ? 'Smart Business Starter Kit'
            : activeToolSpec.label.en,
        businessIdea: cleanIdea,
        categoryLabel: activeCategory.label.en,
        businessTypeLabel: activeType.label.en,
        budgetLabel: activeBudget.label.en,
        location: location.trim(),
        targetAudience: targetAudience.trim(),
        level,
        language: contentLang,
      });
      setUsage(response.usage);
      setStatusNotice({
        type: 'ok',
        text: t({
          hi:
            activeToolId === 'starter-kit'
              ? 'आपका Complete Business Starter Kit तैयार है! Copy, Download, Share या My Projects में Save करें।'
              : 'आपकी AI Business योजना तैयार है! Copy, Download, Share या My Projects में Save करें।',
          en:
            activeToolId === 'starter-kit'
              ? 'Your Complete Business Starter Kit is ready! Copy, download, share, or save to My Projects.'
              : 'Your AI business output is ready! Copy, download, share, or save to My Projects.',
        }),
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : t({
              hi: 'योजना तैयार करने में समस्या आई। कृपया पुनः प्रयास करें।',
              en: 'Could not generate business plan. Please try again.',
            });
      const hint = err instanceof RudraApiError ? err.hint : undefined;
      const isCopyrightBlocked =
        err instanceof RudraApiError && err.isCopyrightBlocked;
      setGenError({ message, hint, isCopyrightBlocked });
      void loadUsage();
    } finally {
      setGenerating(false);
    }
  }

  function buildSlug(): string {
    const base = (result?.businessName || resultMeta?.businessIdea || 'business-plan')
      .toLowerCase()
      .replace(/[^a-z0-9\u0900-\u097f]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
    return base || 'rudra-business-plan';
  }

  function handleDownload(ext: 'txt' | 'md') {
    if (!markdownOutput) return;
    const body =
      ext === 'md'
        ? markdownOutput
        : markdownOutput
            .replace(/^#{1,3}\s+/gm, '')
            .replace(/\*\*([^*]+)\*\*/g, '$1')
            .replace(/^>\s+/gm, '');
    downloadSingleFile(
      body,
      `${buildSlug()}.${ext}`,
      ext === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8'
    );
    setStatusNotice({
      type: 'ok',
      text: t({
        hi: `बिज़नेस प्लान .${ext} फ़ाइल के रूप में डाउनलोड शुरू हुआ।`,
        en: `Downloaded business plan as .${ext}.`,
      }),
    });
  }

  async function handleShare() {
    if (!markdownOutput || !result) return;
    const shareTitle = `${result.businessName || 'RUDRA AI Business Plan'}`;
    const shareSnippet = `${result.businessName}\n${result.tagline}\n\n${result.summary}`.trim();
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareSnippet.slice(0, 1500),
        });
        return;
      } catch {
        // Fallback to clipboard if share cancelled or unsupported
      }
    }
    await copyText(
      shareSnippet,
      'share',
      t({
        hi: 'शेयर करने योग्य सारांश Clipboard पर Copy हो गया।',
        en: 'Shareable summary copied to clipboard.',
      })
    );
  }

  async function handleSaveToProjects() {
    if (!result || !resultMeta || !markdownOutput || saving) return;

    const uid = auth.currentUser?.uid || userUid;
    if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) {
      const msg = t({
        hi: 'प्रोजेक्ट सेव करने के लिए कृपया फिर से Firebase Login करें।',
        en: 'Please sign in again with Firebase to save projects.',
      });
      setStatusNotice({ type: 'err', text: msg });
      onSyncError(msg);
      return;
    }

    const answerBytes = new TextEncoder().encode(markdownOutput).length;
    if (answerBytes > MAX_FIRESTORE_ANSWER_BYTES) {
      setStatusNotice({
        type: 'err',
        text: t({
          hi: 'यह योजना Cloud सीमा से बड़ी है। कृपया Beginner विकल्प से संक्षिप्त योजना बनाएँ।',
          en: 'Plan exceeds cloud storage limit. Please try Beginner level for a shorter plan.',
        }),
      });
      return;
    }

    setSaving(true);
    setStatusNotice(null);

    try {
      const title = `[Business] ${result.businessName || resultMeta.toolLabel}`
        .trim()
        .slice(0, 180);
      const promptSummary = `${resultMeta.toolLabel} | Idea: ${resultMeta.businessIdea} | Budget: ${resultMeta.budgetLabel} | Type: ${resultMeta.businessTypeLabel}${
        resultMeta.location ? ` | Market: ${resultMeta.location}` : ''
      }`.slice(0, 4000);

      const { project, projects: updatedProjects } = createUserProject(uid, {
        title,
        prompt: promptSummary,
        answer: markdownOutput,
        feature: 'AI Business Launcher',
      });

      onProjectSaved(updatedProjects);
      const cloudRes = await upsertFirestoreUserProjectResult(uid, project, true);

      if (cloudRes.ok) {
        setStatusNotice({
          type: 'ok',
          text: t({
            hi: `"${project.title}" My Projects और Cloud Firestore में सुरक्षित सेव हो गया।`,
            en: `"${project.title}" saved to My Projects and Cloud Firestore.`,
          }),
        });
      } else {
        const errMsg = cloudRes.error || 'Unknown Cloud sync error';
        setStatusNotice({
          type: 'err',
          text: t({
            hi: `लोकल सेव हुआ लेकिन Cloud सिंक त्रुटि: ${errMsg}`,
            en: `Saved locally, but Cloud sync failed: ${errMsg}`,
          }),
        });
        onSyncError(errMsg);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Save error';
      setStatusNotice({ type: 'err', text: msg });
      onSyncError(msg);
    } finally {
      setSaving(false);
    }
  }

  const limitReached = usage ? usage.remaining <= 0 : false;
  const usagePercent = usage
    ? Math.min(100, Math.round((usage.used / Math.max(1, usage.limit)) * 100))
    : 0;

  return (
    <div className="space-y-6">
      {/* Top Header & Honest Usage Meter */}
      <section className="rounded-2xl border border-slate-800 bg-[#0f1624] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <button
              type="button"
              onClick={onBackToDashboard}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1 rounded-lg border border-slate-800 bg-[#0b111d] hover:border-slate-600 text-slate-300 hover:text-white text-xs font-medium cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t({ hi: 'Dashboard पर जाएँ', en: 'Back to Dashboard' })}</span>
            </button>

            <div className="flex items-center gap-2.5 pt-1">
              <div className="w-10 h-10 rounded-xl bg-blue-600/15 border border-blue-500/40 flex items-center justify-center text-blue-400 shrink-0">
                <Briefcase className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-50 leading-tight">
                  {t({
                    hi: 'AI Business Launcher',
                    en: 'AI Business Launcher',
                  })}
                </h1>
                <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
                  {t({
                    hi: 'Smart Business Setup Starter Kit और 12 AI टूल्स — आइडिया, नाम, टैगलाइन, बिज़नेस प्लान, मार्केटिंग, WhatsApp मैसेज और 30-दिन का रोडमैप।',
                    en: 'Smart Business Setup Starter Kit & 12 AI tools — ideas, names, taglines, plans, marketing, WhatsApp copy & 30-day roadmap.',
                  })}
                </p>
              </div>
            </div>
          </div>

          <div className="w-full md:w-72 rounded-xl border border-slate-800 bg-[#0b111d] p-3.5 shrink-0 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-200">
                {t({ hi: 'Free दैनिक सीमा', en: 'Free Daily Limit' })}
              </span>
              <button
                type="button"
                onClick={() => void loadUsage()}
                aria-label={t({ hi: 'Usage रीफ्रेश करें', en: 'Refresh usage' })}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
            {usage ? (
              <>
                <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums">
                  <span className="text-lg font-bold text-slate-50">
                    {usage.used} / {usage.limit}
                  </span>
                  <span className="text-[11px] text-emerald-400">
                    {t({
                      hi: `${usage.remaining} शेष`,
                      en: `${usage.remaining} left`,
                    })}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      limitReached ? 'bg-red-500' : 'bg-blue-500'
                    }`}
                    style={{ width: `${usagePercent}%` }}
                  />
                </div>
                <div className="text-[11px] text-slate-500 leading-snug">
                  {t({
                    hi: `Pro (${usage.tiers.pro}/दिन) व Business (${usage.tiers.business}/दिन) निष्क्रिय · कोई बिलिंग सक्रिय नहीं।`,
                    en: `Pro (${usage.tiers.pro}/day) & Business (${usage.tiers.business}/day) inactive · No billing active.`,
                  })}
                </div>
              </>
            ) : (
              <div className="text-xs text-slate-400">
                {usageError ||
                  t({
                    hi: 'सर्वर सीमा लोड हो रही है...',
                    en: 'Loading server limits...',
                  })}
              </div>
            )}
          </div>
        </div>

        {/* Mode Switcher: Smart Setup vs 12 Tools */}
        <div
          role="tablist"
          aria-label="Business Launcher mode"
          className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-800/80"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'starter-kit'}
            onClick={() => {
              setMode('starter-kit');
              setGenError(null);
            }}
            className={`min-h-[48px] px-4 py-2.5 rounded-xl border text-left flex items-center gap-3 transition-colors cursor-pointer ${
              mode === 'starter-kit'
                ? 'border-blue-500 bg-blue-950/40 text-white'
                : 'border-slate-800 bg-[#0b111d] text-slate-300 hover:border-slate-600'
            }`}
          >
            <Sparkles
              className={`w-5 h-5 shrink-0 ${
                mode === 'starter-kit' ? 'text-blue-400' : 'text-slate-400'
              }`}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="text-sm font-semibold">
                {t({
                  hi: 'Smart Business Setup (Starter Kit)',
                  en: 'Smart Business Setup (Starter Kit)',
                })}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {t({
                  hi: 'सिर्फ 4 जानकारी दें — पूरा 7-पार्ट स्टार्टर किट पाएँ',
                  en: 'Enter 4 quick details — get a full 7-part starter kit',
                })}
              </div>
            </div>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'tools'}
            onClick={() => {
              setMode('tools');
              setGenError(null);
            }}
            className={`min-h-[48px] px-4 py-2.5 rounded-xl border text-left flex items-center gap-3 transition-colors cursor-pointer ${
              mode === 'tools'
                ? 'border-blue-500 bg-blue-950/40 text-white'
                : 'border-slate-800 bg-[#0b111d] text-slate-300 hover:border-slate-600'
            }`}
          >
            <Briefcase
              className={`w-5 h-5 shrink-0 ${
                mode === 'tools' ? 'text-blue-400' : 'text-slate-400'
              }`}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="text-sm font-semibold">
                {t({
                  hi: '12 AI Business Tools',
                  en: '12 AI Business Tools',
                })}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {t({
                  hi: 'नाम, प्लान, प्राइसिंग, स्क्रिप्ट, लैंडिंग कॉपी और कॉम्पिटिटर ढाँचा',
                  en: 'Name, plan, pricing, scripts, landing copy & competitor check',
                })}
              </div>
            </div>
          </button>
        </div>
      </section>

      {/* 12 AI Tools Selector Grid */}
      {mode === 'tools' && (
        <section className="rounded-2xl border border-slate-800 bg-[#0f1624] p-4 sm:p-6 space-y-3">
          <h2 className="text-sm sm:text-base font-bold text-slate-100">
            {t({
              hi: 'अपना AI Business टूल चुनें (12 टूल्स)',
              en: 'Select an AI Business Tool (12 Tools)',
            })}
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
            {BUSINESS_TOOLS.map((tool) => {
              const Icon = tool.icon;
              const selected = tool.id === selectedToolId;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => {
                    setSelectedToolId(tool.id);
                    setGenError(null);
                  }}
                  aria-pressed={selected}
                  className={`text-left rounded-xl border p-3 flex flex-col justify-between gap-2 min-h-[82px] transition-colors cursor-pointer ${
                    selected
                      ? 'border-blue-500 bg-blue-950/35 text-white'
                      : 'border-slate-800 bg-[#0b111d] hover:border-slate-600 text-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        selected ? 'text-blue-400' : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="text-[10px] font-mono text-slate-500">
                      #{tool.order}
                    </span>
                  </div>
                  <div>
                    <div className="text-xs font-semibold leading-snug">
                      {t(tool.shortLabel)}
                    </div>
                    <div className="text-[10px] text-slate-400 line-clamp-2 mt-0.5 leading-snug hidden sm:block">
                      {t(tool.description)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Main Two-Column Studio */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Form Inputs */}
        <section className="xl:col-span-5 rounded-2xl border border-slate-800 bg-[#0f1624] p-4 sm:p-6 space-y-4">
          <div className="pb-3 border-b border-slate-800/80">
            <h2 className="text-base font-bold text-slate-100">
              {mode === 'starter-kit'
                ? t({
                    hi: 'Smart Business Setup विवरण',
                    en: 'Smart Business Setup Details',
                  })
                : t(activeToolSpec.label)}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {mode === 'starter-kit'
                ? t({
                    hi: 'नाम, टैगलाइन, बिज़नेस प्लान, टारगेट ग्राहक, मार्केटिंग, प्रमोशन कॉपी और 30-दिन का एक्शन प्लान एक साथ पाएँ।',
                    en: 'Get name, tagline, business plan, target customers, marketing, promo copy & 30-day action plan in one go.',
                  })
                : t(activeToolSpec.description)}
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="biz-idea"
                className="text-xs font-semibold text-slate-200"
              >
                {t({
                  hi: '1. Business Idea / विवरण *',
                  en: '1. Business Idea / Brief *',
                })}
              </label>
              <button
                type="button"
                onClick={() => {
                  setBusinessIdea(
                    mode === 'starter-kit'
                      ? contentLang === 'hi'
                        ? 'मेरे शहर में छोटे दुकानदारों के लिए वेबसाइट, पोस्टर और WhatsApp मार्केटिंग सेटअप सर्विस'
                        : contentLang === 'hinglish'
                          ? 'Mere shehar mein local shopkeepers ke liye website, poster aur WhatsApp marketing setup service'
                          : 'Website, poster design & WhatsApp marketing setup service for local shopkeepers'
                      : activeToolSpec.sampleIdea[contentLang]
                  );
                  setGenError(null);
                }}
                className="text-[11px] font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
              >
                {t({ hi: 'उदाहरण भरें', en: 'Try sample' })}
              </button>
            </div>
            <textarea
              id="biz-idea"
              rows={3}
              maxLength={800}
              value={businessIdea}
              onChange={(e) => {
                setBusinessIdea(e.target.value);
                if (genError) setGenError(null);
              }}
              placeholder={
                mode === 'starter-kit'
                  ? t({
                      hi: 'आप कौन-सा बिज़नेस शुरू करना या बढ़ाना चाहते हैं?',
                      en: 'What business do you want to start or grow?',
                    })
                  : activeToolSpec.sampleIdea[contentLang]
              }
              className="w-full rounded-xl border border-slate-700 bg-[#0b111d] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none resize-y"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="biz-budget"
                className="text-xs font-semibold text-slate-200"
              >
                {t({ hi: '2. Available Budget', en: '2. Available Budget' })}
              </label>
              <select
                id="biz-budget"
                value={budget}
                onChange={(e) => setBudget(e.target.value as BusinessBudgetId)}
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#0b111d] px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                {BUSINESS_BUDGETS.map((b) => (
                  <option key={b.id} value={b.id}>
                    {t(b.label)}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="biz-type"
                className="text-xs font-semibold text-slate-200"
              >
                {t({ hi: '3. Business Type', en: '3. Business Type' })}
              </label>
              <select
                id="biz-type"
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value as BusinessTypeId)}
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#0b111d] px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                {BUSINESS_TYPES.map((bt) => (
                  <option key={bt.id} value={bt.id}>
                    {t(bt.label)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="biz-location"
              className="text-xs font-semibold text-slate-200"
            >
              {t({
                hi: '4. Location / Target Market',
                en: '4. Location / Target Market',
              })}
            </label>
            <input
              id="biz-location"
              type="text"
              maxLength={200}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder={t({
                hi: 'जैसे: जयपुर, पूरे भारत में ऑनलाइन, लोकल मार्केट',
                en: 'e.g. Jaipur, Pan-India online, Local neighborhood',
              })}
              className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#0b111d] px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="biz-category"
                className="text-xs font-semibold text-slate-200"
              >
                {t({ hi: 'Business Category', en: 'Business Category' })}
              </label>
              <select
                id="biz-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as BusinessCategoryId)}
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#0b111d] px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                {BUSINESS_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {t(c.label)}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="biz-audience"
                className="text-xs font-semibold text-slate-200"
              >
                {t({
                  hi: 'Target Audience (वैकल्पिक)',
                  en: 'Target Audience (Optional)',
                })}
              </label>
              <input
                id="biz-audience"
                type="text"
                maxLength={300}
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value)}
                placeholder={t({
                  hi: 'जैसे: छात्र, दुकानदार, परिवार',
                  en: 'e.g. Students, shopkeepers, families',
                })}
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#0b111d] px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Beginner vs Advanced */}
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-200">
              {t({ hi: 'बिज़नेस स्तर', en: 'Business Level' })}
            </div>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0b111d] border border-slate-800">
              {BUSINESS_LEVELS.map((lv) => (
                <button
                  key={lv.id}
                  type="button"
                  onClick={() => setLevel(lv.id)}
                  className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    level === lv.id
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {t(lv.label)}
                </button>
              ))}
            </div>
          </div>

          {/* Output Language */}
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-200">
              {t({ hi: 'आउटपुट भाषा', en: 'Output Language' })}
            </div>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#0b111d] border border-slate-800">
              {BUSINESS_LANGUAGES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setContentLang(item.id)}
                  className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    contentLang === item.id
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="biz-extra"
              className="text-xs font-semibold text-slate-200"
            >
              {t({
                hi: 'अतिरिक्त जानकारी (वैकल्पिक)',
                en: 'Extra Details (Optional)',
              })}
            </label>
            <textarea
              id="biz-extra"
              rows={2}
              maxLength={1000}
              value={extraNotes}
              onChange={(e) => setExtraNotes(e.target.value)}
              placeholder={t({
                hi: 'कोई खास स्किल, मौजूदा ग्राहक या लक्ष्य...',
                en: 'Any skills, existing customers, or goals...',
              })}
              className="w-full rounded-xl border border-slate-700 bg-[#0b111d] px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none resize-y"
            />
          </div>

          <button
            type="button"
            onClick={() => void handleGenerate()}
            disabled={generating || limitReached}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {generating ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
            ) : (
              <Rocket className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>
              {generating
                ? t({
                    hi: 'AI बिज़नेस योजना बना रहा है...',
                    en: 'Building with Gemini AI...',
                  })
                : limitReached
                  ? t({
                      hi: 'दैनिक Free सीमा पूरी',
                      en: 'Daily Free limit reached',
                    })
                  : mode === 'starter-kit'
                    ? t({
                        hi: 'Complete Business Starter Kit बनाएँ',
                        en: 'Generate Business Starter Kit',
                      })
                    : t({
                        hi: 'AI से परिणाम बनाएँ',
                        en: 'Generate with AI',
                      })}
            </span>
          </button>

          {genError && (
            <StatusAlert
              variant={genError.isCopyrightBlocked ? 'warning' : 'error'}
              message={
                genError.hint ? `${genError.message} ${genError.hint}` : genError.message
              }
            />
          )}

          <div className="pt-2 border-t border-slate-800 flex items-start gap-2 text-[11px] text-slate-400 leading-relaxed">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              {t({
                hi: 'सुरक्षित Server-side Gemini प्रॉक्सी। असफल API कॉल पर आपका दैनिक स्लॉट अपने आप वापस हो जाता है। कोई Paid API या Payment Gateway सक्रिय नहीं है।',
                en: 'Secure server-side Gemini proxy. Failed API calls auto-refund your daily slot. No paid billing or payment gateway is active.',
              })}
            </span>
          </div>
        </section>

        {/* Output Workspace */}
        <section className="xl:col-span-7 rounded-2xl border border-slate-800 bg-[#0f1624] p-4 sm:p-6 space-y-5 min-w-0">
          <div className="flex flex-col gap-3 pb-3 border-b border-slate-800/80">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-100">
                  {t({ hi: 'Business Launch Blueprint', en: 'Business Launch Blueprint' })}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {resultMeta
                    ? `${resultMeta.toolLabel} · ${resultMeta.budgetLabel} · ${resultMeta.language.toUpperCase()}`
                    : t({
                        hi: 'अपनी जानकारी भरें और "Generate" दबाएँ',
                        en: 'Fill in your details and click generate',
                      })}
                </p>
              </div>
            </div>

            {result && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void copyText(
                      markdownOutput,
                      'all',
                      t({
                        hi: 'पूरा Business Plan Clipboard पर Copy हो गया।',
                        en: 'Full business plan copied to clipboard.',
                      })
                    )
                  }
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-700 bg-[#151e30] hover:border-slate-500 text-slate-100 text-xs font-medium whitespace-nowrap cursor-pointer"
                >
                  {copiedKey === 'all' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>Copy All</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDownload('txt')}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-700 bg-[#151e30] hover:border-slate-500 text-slate-100 text-xs font-medium whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>.TXT</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDownload('md')}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-700 bg-[#151e30] hover:border-slate-500 text-slate-100 text-xs font-medium whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>.MD</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleShare()}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-700 bg-[#151e30] hover:border-slate-500 text-slate-100 text-xs font-medium whitespace-nowrap cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t({ hi: 'Share', en: 'Share' })}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleSaveToProjects()}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{t({ hi: 'My Projects में सेव करें', en: 'Save to My Projects' })}</span>
                </button>

                {resultMeta && (
                  <button
                    type="button"
                    onClick={() =>
                      onSendBriefToStudio(
                        buildWebsitePromptFromBusinessResult(result, resultMeta)
                      )
                    }
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-indigo-500/50 bg-indigo-950/40 hover:bg-indigo-900/40 text-indigo-200 text-xs font-semibold whitespace-nowrap cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {t({
                        hi: 'वेबसाइट बनाएँ (AI Studio)',
                        en: 'Build Website (AI Studio)',
                      })}
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>

          {statusNotice && (
            <StatusAlert
              variant={
                statusNotice.type === 'ok'
                  ? 'success'
                  : statusNotice.type === 'err'
                    ? 'error'
                    : 'info'
              }
              message={statusNotice.text}
            />
          )}

          {generating && (
            <StatusAlert
              variant="loading"
              message={t({
                hi: 'Gemini AI आपका बिज़नेस नाम, टैगलाइन, प्लान, ग्राहक, मार्केटिंग, WhatsApp मैसेज और 30-दिन का रोडमैप तैयार कर रहा है...',
                en: 'Gemini AI is building your business name, tagline, plan, customers, marketing, WhatsApp messages & 30-day roadmap...',
              })}
            />
          )}

          {!result && !generating && (
            <div className="rounded-xl border border-dashed border-slate-700 bg-[#0b111d] p-8 sm:p-10 text-center space-y-3">
              <Sparkles className="w-8 h-8 text-blue-400 mx-auto" aria-hidden="true" />
              <div className="text-sm font-semibold text-slate-200">
                {t({
                  hi: 'अपना Business Starter Kit या Plan शुरू करें',
                  en: 'Start Your Business Starter Kit or Plan',
                })}
              </div>
              <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                {t({
                  hi: 'बाईं ओर अपना Business Idea, बजट, बिज़नेस टाइप और लोकेशन लिखकर Gemini AI से व्यावहारिक, हिंदी/Hinglish/English बिज़नेस रोडमैप पाएँ।',
                  en: 'Enter your idea, budget, business type, and location on the left to generate a practical launch roadmap in Hindi, Hinglish, or English.',
                })}
              </p>
            </div>
          )}

          {result && (
            <div className="space-y-4">
              {/* Brand Identity Hero Card */}
              <div className="rounded-xl border border-blue-500/40 bg-blue-950/20 p-4 sm:p-5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-semibold text-blue-300 uppercase tracking-wider">
                      {t({ hi: 'Business Name & Brand Tagline', en: 'Business Name & Brand Tagline' })}
                    </div>
                    <h3 className="mt-1 text-xl sm:text-2xl font-bold text-slate-50">
                      {result.businessName}
                    </h3>
                    {result.tagline && (
                      <p className="text-sm font-medium text-blue-200 mt-0.5">
                        “{result.tagline}”
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void copyText(
                        `${result.businessName}${result.tagline ? ` — ${result.tagline}` : ''}`,
                        'brand'
                      )
                    }
                    className="text-xs text-blue-200 hover:text-white inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    {copiedKey === 'brand' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>Copy</span>
                  </button>
                </div>
                {result.summary && (
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed pt-1">
                    {result.summary}
                  </p>
                )}
              </div>

              {/* Name & Tagline Ideas */}
              {result.nameIdeas.length > 0 && (
                <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-4 space-y-2.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-300 uppercase tracking-wide">
                    <Tag className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t({ hi: 'Name & Tagline Options', en: 'Name & Tagline Options' })}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {result.nameIdeas.map((idea, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-slate-800 bg-[#0f1624] p-3 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-slate-100">{idea.name}</span>
                          <button
                            type="button"
                            onClick={() =>
                              void copyText(`${idea.name} — ${idea.tagline}`, `name-${idx}`)
                            }
                            aria-label={`Copy ${idea.name}`}
                            className="text-slate-400 hover:text-white cursor-pointer"
                          >
                            {copiedKey === `name-${idx}` ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                            ) : (
                              <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                        {idea.tagline && (
                          <div className="text-xs text-blue-300">{idea.tagline}</div>
                        )}
                        {idea.reason && (
                          <div className="text-[11px] text-slate-400 leading-snug">{idea.reason}</div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Main Plan / Detailed Output */}
              {result.mainPlan && (
                <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-emerald-400 uppercase tracking-wide">
                      {t({
                        hi: 'विस्तृत Business Plan / मुख्य आउटपुट',
                        en: 'Detailed Business Plan / Core Output',
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyText(result.mainPlan, 'plan')}
                      className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white cursor-pointer"
                    >
                      {copiedKey === 'plan' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                      ) : (
                        <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>Copy</span>
                    </button>
                  </div>
                  <div className="whitespace-pre-wrap break-words text-sm text-slate-200 leading-relaxed">
                    {result.mainPlan}
                  </div>
                </div>
              )}

              {/* Target Customers */}
              {result.targetCustomers.length > 0 && (
                <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-4 space-y-2.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-400 uppercase tracking-wide">
                    <Users className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t({ hi: 'Target Customers', en: 'Target Customers' })}</span>
                  </div>
                  <div className="space-y-2">
                    {result.targetCustomers.map((cust, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-slate-800 bg-[#0f1624] p-3 text-xs sm:text-sm space-y-1"
                      >
                        <div className="font-semibold text-slate-100">{cust.segment}</div>
                        {cust.needs && (
                          <div className="text-slate-400">
                            <span className="text-slate-300 font-medium">
                              {t({ hi: 'ज़रूरत:', en: 'Needs:' })}{' '}
                            </span>
                            {cust.needs}
                          </div>
                        )}
                        {cust.channel && (
                          <div className="text-slate-400">
                            <span className="text-blue-300 font-medium">
                              {t({ hi: 'चैनल:', en: 'Channel:' })}{' '}
                            </span>
                            {cust.channel}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Products / Offers & Pricing */}
              {result.productsOrOffers.length > 0 && (
                <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-4 space-y-2.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400 uppercase tracking-wide">
                    <Package className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {t({
                        hi: 'Product, Service & Pricing Ideas (अनुमानित)',
                        en: 'Product, Service & Pricing Ideas (Estimates)',
                      })}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {result.productsOrOffers.map((item, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-slate-800 bg-[#0f1624] p-3 space-y-1"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-100">
                            {item.name}
                          </span>
                          {item.priceSuggestion && (
                            <span className="text-xs font-mono text-amber-300 shrink-0">
                              {item.priceSuggestion}
                            </span>
                          )}
                        </div>
                        {item.value && (
                          <p className="text-xs text-slate-400 leading-relaxed">{item.value}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Marketing Strategy & Social Media Promotion Plan */}
              {(result.marketingStrategy.length > 0 ||
                result.socialMediaPlan.length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {result.marketingStrategy.length > 0 && (
                    <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-4 space-y-2">
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-400 uppercase tracking-wide">
                        <Megaphone className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t({ hi: 'Marketing Strategy', en: 'Marketing Strategy' })}</span>
                      </div>
                      <ul className="list-disc list-inside space-y-1.5 text-xs sm:text-sm text-slate-300 leading-relaxed">
                        {result.marketingStrategy.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {result.socialMediaPlan.length > 0 && (
                    <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-4 space-y-2">
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-300 uppercase tracking-wide">
                        <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {t({
                            hi: 'Social Media Promotion Plan',
                            en: 'Social Media Promotion Plan',
                          })}
                        </span>
                      </div>
                      <ul className="list-disc list-inside space-y-1.5 text-xs sm:text-sm text-slate-300 leading-relaxed">
                        {result.socialMediaPlan.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* WhatsApp Marketing Messages */}
              {result.whatsappMessages.length > 0 && (
                <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-4 space-y-2.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 uppercase tracking-wide">
                    <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {t({
                        hi: 'WhatsApp Marketing Messages',
                        en: 'WhatsApp Marketing Messages',
                      })}
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {result.whatsappMessages.map((msg, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-slate-800 bg-[#0f1624] p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                          <span className="font-mono">Message {idx + 1}</span>
                          <div className="flex items-center gap-3">
                            <a
                              href={buildSafeWhatsAppShareUrl(msg)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-medium"
                            >
                              <span>wa.me</span>
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            </a>
                            <button
                              type="button"
                              onClick={() => void copyText(msg, `wa-${idx}`)}
                              className="text-slate-400 hover:text-white cursor-pointer"
                            >
                              {copiedKey === `wa-${idx}` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                              ) : (
                                <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                            </button>
                          </div>
                        </div>
                        <p className="text-xs sm:text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">
                          {msg}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 30-Day Action Plan / Roadmap */}
              {result.roadmap30Days.length > 0 && (
                <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-4 space-y-3">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-300 uppercase tracking-wide">
                    <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {t({
                        hi: '30-Day Step-by-Step Action Plan',
                        en: '30-Day Step-by-Step Action Plan',
                      })}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {result.roadmap30Days.map((phase, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-slate-800 bg-[#0f1624] p-3 space-y-1.5"
                      >
                        <div className="text-xs font-bold text-blue-300">
                          {phase.phase}
                        </div>
                        <ul className="list-disc list-inside space-y-1 text-xs text-slate-300 leading-relaxed">
                          {phase.actions.map((act, aIdx) => (
                            <li key={aIdx}>{act}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Landing Page Content Draft */}
              {result.landingPageDraft.headline && (
                <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-300 uppercase tracking-wide">
                      <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {t({
                          hi: 'Landing Page Content Draft',
                          en: 'Landing Page Content Draft',
                        })}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void copyText(
                          [
                            result.landingPageDraft.headline,
                            result.landingPageDraft.subheadline,
                            ...result.landingPageDraft.benefits.map((b) => `- ${b}`),
                            result.landingPageDraft.cta
                              ? `CTA: ${result.landingPageDraft.cta}`
                              : '',
                          ]
                            .filter(Boolean)
                            .join('\n'),
                          'landing'
                        )
                      }
                      className="text-xs text-slate-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedKey === 'landing' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                      ) : (
                        <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>Copy</span>
                    </button>
                  </div>
                  <div className="text-base font-bold text-slate-50">
                    {result.landingPageDraft.headline}
                  </div>
                  {result.landingPageDraft.subheadline && (
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                      {result.landingPageDraft.subheadline}
                    </p>
                  )}
                  {result.landingPageDraft.benefits.length > 0 && (
                    <ul className="list-disc list-inside text-xs sm:text-sm text-slate-300 space-y-1">
                      {result.landingPageDraft.benefits.map((b, idx) => (
                        <li key={idx}>{b}</li>
                      ))}
                    </ul>
                  )}
                  {result.landingPageDraft.cta && (
                    <div className="text-xs font-semibold text-blue-300">
                      CTA: {result.landingPageDraft.cta}
                    </div>
                  )}
                </div>
              )}

              {/* Competitor Analysis Framework */}
              {result.competitorFramework.length > 0 && (
                <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-4 space-y-2.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 uppercase tracking-wide">
                    <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {t({
                        hi: 'Competitor Analysis Framework',
                        en: 'Competitor Analysis Framework',
                      })}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {result.competitorFramework.map((item, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-slate-800 bg-[#0f1624] p-3 text-xs space-y-1"
                      >
                        <div className="font-semibold text-slate-100">{item.aspect}</div>
                        <div className="text-slate-400">
                          <span className="text-slate-300 font-medium">
                            {t({ hi: 'तुलना कैसे करें:', en: 'How to compare:' })}{' '}
                          </span>
                          {item.howToCompare}
                        </div>
                        <div className="text-slate-400">
                          <span className="text-emerald-300 font-medium">
                            {t({ hi: 'अपनी पहचान:', en: 'Stand out:' })}{' '}
                          </span>
                          {item.differentiationIdea}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <p className="text-[11px] text-slate-500 leading-relaxed">
                {result.disclaimerNote}
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
