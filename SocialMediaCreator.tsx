import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ClipboardCopy,
  Download,
  ExternalLink,
  FileText,
  Film,
  Flame,
  FolderPlus,
  Hash,
  Lightbulb,
  Loader2,
  Megaphone,
  MessageCircle,
  Mic,
  RefreshCw,
  Share2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  buildSafeWhatsAppShareUrl,
  formatSocialContentAsMarkdown,
  SOCIAL_AUDIENCES,
  SOCIAL_CATEGORIES,
  SOCIAL_FORMATS,
  SOCIAL_LANGUAGES,
  SOCIAL_LENGTHS,
  type SocialAudienceId,
  type SocialCategoryId,
  type SocialContentPayload,
  type SocialFormatId,
  type SocialLanguage,
  type SocialLength,
} from '../config/socialTemplates';
import { auth } from '../firebase';
import { useLanguage } from '../i18n/LanguageContext';
import type { SavedProject } from '../types';
import {
  fetchSocialUsage,
  generateSocialContent,
  RudraApiError,
  type SocialUsageInfo,
} from '../utils/api';
import { upsertFirestoreUserProjectResult } from '../utils/firestoreProjects';
import { downloadSingleFile } from '../utils/multiFileProject';
import { createUserProject } from '../utils/projectStorage';
import StatusAlert from './StatusAlert';

type SocialMediaCreatorProps = {
  userUid: string;
  onBackToDashboard: () => void;
  onProjectSaved: (updated: SavedProject[]) => void;
  onSyncError: (errMsg: string) => void;
};

type GeneratedMeta = {
  formatId: SocialFormatId;
  formatLabel: string;
  topic: string;
  brandName: string;
  audienceId: SocialAudienceId;
  audienceLabel: string;
  categoryId: SocialCategoryId;
  categoryLabel: string;
  language: SocialLanguage;
  length: SocialLength;
};

const MAX_FIRESTORE_ANSWER_BYTES = 480_000;

export default function SocialMediaCreator({
  userUid,
  onBackToDashboard,
  onProjectSaved,
  onSyncError,
}: SocialMediaCreatorProps) {
  const { lang, t } = useLanguage();

  const [formatId, setFormatId] = useState<SocialFormatId>('instagram-reels');
  const [contentLang, setContentLang] = useState<SocialLanguage>(
    lang === 'en' ? 'en' : 'hi'
  );
  const [length, setLength] = useState<SocialLength>('medium');
  const [audienceId, setAudienceId] = useState<SocialAudienceId>('business-owners');
  const [categoryId, setCategoryId] = useState<SocialCategoryId>('business');
  const [topic, setTopic] = useState('');
  const [brandName, setBrandName] = useState('');
  const [extraDetails, setExtraDetails] = useState('');

  const [usage, setUsage] = useState<SocialUsageInfo | null>(null);
  const [usageError, setUsageError] = useState('');

  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<{
    message: string;
    hint?: string;
    isCopyrightBlocked: boolean;
  } | null>(null);

  const [result, setResult] = useState<SocialContentPayload | null>(null);
  const [resultMeta, setResultMeta] = useState<GeneratedMeta | null>(null);

  const [saving, setSaving] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<{
    type: 'ok' | 'err' | 'info';
    text: string;
  } | null>(null);

  const activeFormat =
    SOCIAL_FORMATS.find((f) => f.id === formatId) || SOCIAL_FORMATS[0];
  const activeAudience =
    SOCIAL_AUDIENCES.find((a) => a.id === audienceId) || SOCIAL_AUDIENCES[0];
  const activeCategory =
    SOCIAL_CATEGORIES.find((c) => c.id === categoryId) || SOCIAL_CATEGORIES[0];

  const loadUsage = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      setUsageError('');
      const info = await fetchSocialUsage();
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

  const markCopied = useCallback((key: string, label?: string) => {
    setCopiedKey(key);
    if (label) {
      setStatusNotice({
        type: 'ok',
        text: label,
      });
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
    return formatSocialContentAsMarkdown(result, resultMeta);
  }, [result, resultMeta]);

  async function handleGenerate() {
    const cleanTopic = topic.trim();
    if (!cleanTopic) {
      setGenError({
        message: t({
          hi: 'कृपया पहले अपने कंटेंट का विषय (Topic) लिखें।',
          en: 'Please enter a topic for your content first.',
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
      const response = await generateSocialContent({
        format: formatId,
        topic: cleanTopic,
        brandName: brandName.trim() || undefined,
        audience: audienceId,
        category: categoryId,
        language: contentLang,
        length,
        extraDetails: extraDetails.trim() || undefined,
      });

      setResult(response.content);
      setResultMeta({
        formatId,
        formatLabel: activeFormat.label.en,
        topic: cleanTopic,
        brandName: brandName.trim(),
        audienceId,
        audienceLabel: activeAudience.label.en,
        categoryId,
        categoryLabel: activeCategory.label.en,
        language: contentLang,
        length,
      });
      setUsage(response.usage);
      setStatusNotice({
        type: 'ok',
        text: t({
          hi: 'Gemini AI से आपका सोशल मीडिया कंटेंट तैयार है। Copy, Download या My Projects में Save करें।',
          en: 'Your social media content is ready. Copy, download, or save it to My Projects.',
        }),
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : t({
              hi: 'कंटेंट तैयार करने में समस्या आई। कृपया पुनः प्रयास करें।',
              en: 'Failed to generate content. Please try again.',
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

  function buildDownloadSlug(): string {
    const base = (resultMeta?.topic || result?.title || 'social-content')
      .toLowerCase()
      .replace(/[^a-z0-9\u0900-\u097f]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
    return base || 'rudra-social-content';
  }

  function handleDownload(ext: 'txt' | 'md') {
    if (!markdownOutput) return;
    const content =
      ext === 'md'
        ? markdownOutput
        : markdownOutput
            .replace(/^#{1,3}\s+/gm, '')
            .replace(/\*\*([^*]+)\*\*/g, '$1');
    downloadSingleFile(
      content,
      `${buildDownloadSlug()}.${ext}`,
      ext === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8'
    );
    setStatusNotice({
      type: 'ok',
      text: t({
        hi: `कंटेंट .${ext} फ़ाइल के रूप में डाउनलोड शुरू हुआ।`,
        en: `Downloaded content as a .${ext} file.`,
      }),
    });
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
          hi: 'यह कंटेंट Cloud सीमा से बड़ा है। कृपया Short या Medium विकल्प चुनकर दोबारा बनाएँ।',
          en: 'Content exceeds the cloud storage size limit. Please use Short or Medium length.',
        }),
      });
      return;
    }

    setSaving(true);
    setStatusNotice(null);

    try {
      const title = `[${activeFormat.shortLabel.en}] ${result.title}`
        .trim()
        .slice(0, 180);
      const promptSummary = `${resultMeta.formatLabel} | Topic: ${resultMeta.topic} | Lang: ${resultMeta.language} | Length: ${resultMeta.length}${
        resultMeta.brandName ? ` | Brand: ${resultMeta.brandName}` : ''
      }`.slice(0, 4000);

      const { project, projects: updatedProjects } = createUserProject(uid, {
        title,
        prompt: promptSummary,
        answer: markdownOutput,
        feature: 'Social Media Creator',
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
  const showWhatsAppShare =
    resultMeta?.formatId === 'whatsapp-business' ||
    resultMeta?.formatId === 'product-promotion';

  const usagePercent = usage
    ? Math.min(100, Math.round((usage.used / Math.max(1, usage.limit)) * 100))
    : 0;

  return (
    <div className="space-y-6">
      {/* Header & Real Server Usage Bar */}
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
                <Share2 className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-50 leading-tight">
                  {t({
                    hi: 'AI Social Media Content Creator',
                    en: 'AI Social Media Content Creator',
                  })}
                </h1>
                <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
                  {t({
                    hi: 'Reels, Shorts, YouTube Scripts, Captions, Viral Hooks, Hashtags, WhatsApp Messages और Product Promo — हिंदी, English व Hinglish में।',
                    en: 'Reels, Shorts, YouTube Scripts, Captions, Viral Hooks, Hashtags, WhatsApp Messages & Product Promos in Hindi, English & Hinglish.',
                  })}
                </p>
              </div>
            </div>
          </div>

          {/* Honest Server-Enforced Usage Meter */}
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
                    hi: `Pro (${usage.tiers.pro}/दिन) व Business (${usage.tiers.business}/दिन) योजना चरण में · कोई बिलिंग सक्रिय नहीं।`,
                    en: `Pro (${usage.tiers.pro}/day) & Business (${usage.tiers.business}/day) planned · No billing active.`,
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
      </section>

      {/* Format Selector Grid (10 Requested Tools) */}
      <section className="rounded-2xl border border-slate-800 bg-[#0f1624] p-4 sm:p-6 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm sm:text-base font-bold text-slate-100">
            {t({
              hi: '1. कंटेंट फ़ॉर्मैट चुनें (10 टूल्स)',
              en: '1. Choose Content Format (10 Tools)',
            })}
          </h2>
          <span className="text-[11px] text-slate-400 font-mono">
            {activeFormat.isVideoScript
              ? t({ hi: 'Scene-by-Scene Video Script', en: 'Scene-by-Scene Video Script' })
              : t({ hi: 'Copy + Visual Suggestions', en: 'Copy + Visual Suggestions' })}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {SOCIAL_FORMATS.map((fmt) => {
            const Icon = fmt.icon;
            const selected = fmt.id === formatId;
            return (
              <button
                key={fmt.id}
                type="button"
                onClick={() => {
                  setFormatId(fmt.id);
                  setGenError(null);
                }}
                aria-pressed={selected}
                className={`text-left rounded-xl border p-3 flex flex-col justify-between gap-2 min-h-[86px] transition-colors cursor-pointer ${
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
                  {fmt.isVideoScript && (
                    <span className="text-[10px] font-mono text-indigo-300">
                      VIDEO
                    </span>
                  )}
                </div>
                <div>
                  <div className="text-xs font-semibold leading-snug">
                    {t(fmt.shortLabel)}
                  </div>
                  <div className="text-[10px] text-slate-400 line-clamp-2 mt-0.5 leading-snug hidden sm:block">
                    {t(fmt.description)}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Studio Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Controls */}
        <section className="xl:col-span-5 rounded-2xl border border-slate-800 bg-[#0f1624] p-4 sm:p-6 space-y-4">
          <div className="pb-3 border-b border-slate-800/80">
            <h2 className="text-base font-bold text-slate-100">
              {t({ hi: '2. विषय और सेटिंग्स', en: '2. Topic & Settings' })}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {t(activeFormat.label)} — {t(activeFormat.description)}
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="social-topic"
                className="text-xs font-semibold text-slate-200"
              >
                {t({
                  hi: 'Topic / विषय (ज़रूरी) *',
                  en: 'Topic (Required) *',
                })}
              </label>
              <button
                type="button"
                onClick={() => {
                  setTopic(activeFormat.sampleTopic[contentLang]);
                  setGenError(null);
                }}
                className="text-[11px] font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
              >
                {t({ hi: 'उदाहरण भरें', en: 'Try sample' })}
              </button>
            </div>
            <textarea
              id="social-topic"
              rows={3}
              maxLength={600}
              value={topic}
              onChange={(e) => {
                setTopic(e.target.value);
                if (genError) setGenError(null);
              }}
              placeholder={activeFormat.sampleTopic[contentLang]}
              className="w-full rounded-xl border border-slate-700 bg-[#0b111d] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none resize-y"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="social-brand"
              className="text-xs font-semibold text-slate-200"
            >
              {t({
                hi: 'Brand / YouTube Channel नाम (वैकल्पिक)',
                en: 'Brand / Channel Name (Optional)',
              })}
            </label>
            <input
              id="social-brand"
              type="text"
              maxLength={100}
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              placeholder={t({
                hi: 'जैसे: RUDRA AI, Sharma Bakery',
                en: 'e.g. RUDRA AI, Sharma Bakery',
              })}
              className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#0b111d] px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="social-audience"
                className="text-xs font-semibold text-slate-200"
              >
                {t({ hi: 'Target Audience', en: 'Target Audience' })}
              </label>
              <select
                id="social-audience"
                value={audienceId}
                onChange={(e) => setAudienceId(e.target.value as SocialAudienceId)}
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#0b111d] px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                {SOCIAL_AUDIENCES.map((aud) => (
                  <option key={aud.id} value={aud.id}>
                    {t(aud.label)}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="social-category"
                className="text-xs font-semibold text-slate-200"
              >
                {t({ hi: 'Content Category', en: 'Content Category' })}
              </label>
              <select
                id="social-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value as SocialCategoryId)}
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#0b111d] px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                {SOCIAL_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {t(cat.label)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Language Selector (Hindi / Hinglish / English) */}
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-200">
              {t({ hi: 'कंटेंट की भाषा', en: 'Output Language' })}
            </div>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#0b111d] border border-slate-800">
              {SOCIAL_LANGUAGES.map((item) => (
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

          {/* Length Selector (Short / Medium / Long) */}
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-200">
              {t({ hi: 'कंटेंट की लंबाई', en: 'Content Length' })}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {SOCIAL_LENGTHS.map((lenOpt) => {
                const selected = length === lenOpt.id;
                return (
                  <button
                    key={lenOpt.id}
                    type="button"
                    onClick={() => setLength(lenOpt.id)}
                    className={`rounded-xl border px-2 py-2 text-center transition-colors cursor-pointer ${
                      selected
                        ? 'border-blue-500 bg-blue-950/35 text-white'
                        : 'border-slate-800 bg-[#0b111d] text-slate-400 hover:border-slate-600 hover:text-slate-200'
                    }`}
                  >
                    <div className="text-xs font-semibold">{t(lenOpt.label)}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      {t(lenOpt.hint)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="social-extra"
              className="text-xs font-semibold text-slate-200"
            >
              {t({
                hi: 'ऑफ़र / कीमत / अतिरिक्त निर्देश (वैकल्पिक)',
                en: 'Offer / Pricing / Extra Notes (Optional)',
              })}
            </label>
            <textarea
              id="social-extra"
              rows={2}
              maxLength={1000}
              value={extraDetails}
              onChange={(e) => setExtraDetails(e.target.value)}
              placeholder={t({
                hi: 'जैसे: 20% ऑफ़र, लिंक बायो में, दोस्ताना टोन, कॉन्टैक्ट नंबर...',
                en: 'e.g. 20% off, link in bio, friendly tone, contact info...',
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
              <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>
              {generating
                ? t({
                    hi: 'Gemini AI कंटेंट बना रहा है...',
                    en: 'Generating with Gemini AI...',
                  })
                : limitReached
                  ? t({
                      hi: 'दैनिक Free सीमा पूरी',
                      en: 'Daily Free limit reached',
                    })
                  : t({
                      hi: 'AI से कंटेंट बनाएँ',
                      en: 'Generate Content with AI',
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
                hi: 'सुरक्षित Server-side Gemini AI प्रॉक्सी उपयोग में है। असफल कॉल पर आपका दैनिक स्लॉट अपने आप वापस (refund) हो जाता है। कोई Paid API या Payment Gateway सक्रिय नहीं है।',
                en: 'Powered by your secure server-side Gemini proxy. Failed calls auto-refund your daily slot. No paid billing or payment gateway is active.',
              })}
            </span>
          </div>
        </section>

        {/* Right Output Workspace */}
        <section className="xl:col-span-7 rounded-2xl border border-slate-800 bg-[#0f1624] p-4 sm:p-6 space-y-5 min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
            <div>
              <h2 className="text-base font-bold text-slate-100">
                {t({ hi: '3. जनरेट किया गया कंटेंट', en: '3. Generated Content' })}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {resultMeta
                  ? `${resultMeta.formatLabel} · ${resultMeta.language.toUpperCase()} · ${resultMeta.length.toUpperCase()}`
                  : t({
                      hi: 'अपना विषय लिखें और "AI से कंटेंट बनाएँ" दबाएँ',
                      en: 'Enter a topic and click "Generate Content with AI"',
                    })}
              </p>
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
                        hi: 'पूरा कंटेंट Clipboard पर Copy हो गया।',
                        en: 'Full content copied to clipboard.',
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
                  <span>{t({ hi: 'Copy All', en: 'Copy All' })}</span>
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
                hi: 'Gemini AI आपका टाइटल, हुक्स, सीन-बाय-सीन स्क्रिप्ट, वॉयसओवर, CTA और हैशटैग तैयार कर रहा है...',
                en: 'Gemini AI is generating your title, hooks, scene-by-scene script, voiceover, CTA & hashtags...',
              })}
            />
          )}

          {!result && !generating ? (
            <div className="rounded-xl border border-dashed border-slate-700 bg-[#0b111d] p-8 sm:p-10 text-center space-y-3">
              <FileText className="w-8 h-8 text-slate-500 mx-auto" aria-hidden="true" />
              <div className="text-sm font-semibold text-slate-200">
                {t({
                  hi: 'अभी कोई कंटेंट जनरेट नहीं हुआ है',
                  en: 'No content generated yet',
                })}
              </div>
              <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                {t({
                  hi: 'ऊपर से कोई फ़ॉर्मैट चुनें (Reels Script, YouTube Shorts, Caption, Viral Hooks, Hashtags या WhatsApp Message), अपना Topic लिखें और AI से वास्तविक कंटेंट बनाएँ।',
                  en: 'Select a format above (Reels Script, YouTube Shorts, Caption, Viral Hooks, Hashtags, or WhatsApp Message), enter your topic, and generate real content with AI.',
                })}
              </p>
            </div>
          ) : null}

          {result && (
            <div className="space-y-4">
              {/* Title & Description */}
              <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-xs font-semibold text-blue-400 uppercase tracking-wide">
                    {t({ hi: 'Title & Description', en: 'Title & Description' })}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void copyText(
                        `${result.title}\n\n${result.description}`.trim(),
                        'title',
                        t({ hi: 'Title व Description Copy हो गया।', en: 'Title & description copied.' })
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white cursor-pointer"
                  >
                    {copiedKey === 'title' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>Copy</span>
                  </button>
                </div>
                <h3 className="text-base sm:text-lg font-bold text-slate-50 leading-snug">
                  {result.title}
                </h3>
                {result.description && (
                  <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">
                    {result.description}
                  </p>
                )}
              </div>

              {/* Opening Hook & Viral Hooks */}
              {(result.hook || result.viralHooks.length > 0) && (
                <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400 uppercase tracking-wide">
                      <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t({ hi: 'Opening & Viral Hooks', en: 'Opening & Viral Hooks' })}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void copyText(
                          [result.hook, ...result.viralHooks].filter(Boolean).join('\n'),
                          'hooks',
                          t({ hi: 'सभी Hooks Copy हो गए।', en: 'All hooks copied.' })
                        )
                      }
                      className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white cursor-pointer"
                    >
                      {copiedKey === 'hooks' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                      ) : (
                        <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>Copy</span>
                    </button>
                  </div>

                  {result.hook && (
                    <div className="rounded-lg border border-amber-500/30 bg-amber-950/20 p-3 text-sm font-medium text-amber-100 leading-relaxed">
                      {result.hook}
                    </div>
                  )}

                  {result.viralHooks.length > 0 && (
                    <ul className="space-y-2">
                      {result.viralHooks.map((hookItem, idx) => (
                        <li
                          key={idx}
                          className="flex items-start justify-between gap-3 rounded-lg border border-slate-800 bg-[#0f1624] px-3 py-2 text-xs sm:text-sm text-slate-200"
                        >
                          <span className="leading-relaxed">
                            <span className="text-slate-500 font-mono mr-2">{idx + 1}.</span>
                            {hookItem}
                          </span>
                          <button
                            type="button"
                            onClick={() => void copyText(hookItem, `hook-${idx}`)}
                            aria-label={`Copy hook ${idx + 1}`}
                            className="text-slate-400 hover:text-white shrink-0 mt-0.5 cursor-pointer"
                          >
                            {copiedKey === `hook-${idx}` ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                            ) : (
                              <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Main Content / Post / Caption / WhatsApp Message */}
              {result.mainContent && (
                <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-emerald-400 uppercase tracking-wide">
                      {t({
                        hi: 'मुख्य कंटेंट (Ready to Post)',
                        en: 'Main Content (Ready to Post)',
                      })}
                    </div>
                    <div className="flex items-center gap-3">
                      {showWhatsAppShare && (
                        <a
                          href={buildSafeWhatsAppShareUrl(
                            [result.mainContent, result.cta].filter(Boolean).join('\n\n')
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 hover:text-emerald-300"
                        >
                          <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>WhatsApp Share</span>
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void copyText(
                            result.mainContent,
                            'main',
                            t({ hi: 'मुख्य कंटेंट Copy हो गया।', en: 'Main content copied.' })
                          )
                        }
                        className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white cursor-pointer"
                      >
                        {copiedKey === 'main' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                        ) : (
                          <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>Copy</span>
                      </button>
                    </div>
                  </div>
                  <div className="whitespace-pre-wrap break-words text-sm text-slate-200 leading-relaxed">
                    {result.mainContent}
                  </div>
                </div>
              )}

              {/* Scene-by-Scene Script */}
              {result.scenes.length > 0 && (
                <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-400 uppercase tracking-wide">
                      <Film className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {t({
                          hi: 'Scene-by-Scene Script / Visual Plan',
                          en: 'Scene-by-Scene Script / Visual Plan',
                        })}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void copyText(
                          result.scenes
                            .map(
                              (s, i) =>
                                `Scene ${i + 1} (${s.timeRange})\nVisual: ${s.visual}\nDialogue: ${s.dialogue}`
                            )
                            .join('\n\n'),
                          'scenes',
                          t({ hi: 'पूरी सीन स्क्रिप्ट Copy हो गई।', en: 'Scene script copied.' })
                        )
                      }
                      className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white cursor-pointer"
                    >
                      {copiedKey === 'scenes' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                      ) : (
                        <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>Copy</span>
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {result.scenes.map((scene, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-slate-800 bg-[#0f1624] p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-mono text-indigo-300">
                          <span>Scene {idx + 1}</span>
                          <span>{scene.timeRange}</span>
                        </div>
                        {scene.visual && (
                          <p className="text-xs text-slate-400 leading-relaxed">
                            <span className="font-semibold text-slate-300">
                              {t({ hi: 'Visual:', en: 'Visual:' })}{' '}
                            </span>
                            {scene.visual}
                          </p>
                        )}
                        {scene.dialogue && (
                          <p className="text-sm text-slate-100 leading-relaxed whitespace-pre-wrap">
                            <span className="font-semibold text-blue-300">
                              {t({ hi: 'Dialogue:', en: 'Dialogue:' })}{' '}
                            </span>
                            {scene.dialogue}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Voiceover Script */}
              {result.voiceover && (
                <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-400 uppercase tracking-wide">
                      <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t({ hi: 'Voiceover Script', en: 'Voiceover Script' })}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void copyText(
                          result.voiceover,
                          'voiceover',
                          t({ hi: 'Voiceover Script Copy हो गई।', en: 'Voiceover script copied.' })
                        )
                      }
                      className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white cursor-pointer"
                    >
                      {copiedKey === 'voiceover' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                      ) : (
                        <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>Copy</span>
                    </button>
                  </div>
                  <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
                    {result.voiceover}
                  </p>
                </div>
              )}

              {/* Call To Action */}
              {result.cta && (
                <div className="rounded-xl border border-blue-500/35 bg-blue-950/20 p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-300 uppercase tracking-wide">
                      <Megaphone className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t({ hi: 'Call To Action (CTA)', en: 'Call To Action (CTA)' })}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void copyText(
                          result.cta,
                          'cta',
                          t({ hi: 'CTA Copy हो गया।', en: 'CTA copied.' })
                        )
                      }
                      className="inline-flex items-center gap-1 text-xs text-blue-200 hover:text-white cursor-pointer"
                    >
                      {copiedKey === 'cta' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                      ) : (
                        <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>Copy</span>
                    </button>
                  </div>
                  <p className="text-sm font-medium text-blue-50 leading-relaxed">{result.cta}</p>
                </div>
              )}

              {/* WhatsApp / Promo Variations */}
              {result.whatsappVariations.length > 0 && (
                <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-4 space-y-2.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 uppercase tracking-wide">
                    <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {t({
                        hi: 'WhatsApp / Promo Variants',
                        en: 'WhatsApp / Promo Variants',
                      })}
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {result.whatsappVariations.map((variant, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-slate-800 bg-[#0f1624] p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                          <span className="font-mono">Variant {idx + 1}</span>
                          <div className="flex items-center gap-3">
                            <a
                              href={buildSafeWhatsAppShareUrl(variant)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-medium"
                            >
                              <span>wa.me</span>
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            </a>
                            <button
                              type="button"
                              onClick={() => void copyText(variant, `wa-${idx}`)}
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
                          {variant}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Hashtags */}
              {result.hashtags.length > 0 && (
                <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-300 uppercase tracking-wide">
                      <Hash className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {t({
                          hi: `Hashtag Suggestions (${result.hashtags.length})`,
                          en: `Hashtag Suggestions (${result.hashtags.length})`,
                        })}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void copyText(
                          result.hashtags.join(' '),
                          'hashtags',
                          t({ hi: 'सभी हैशटैग Copy हो गए।', en: 'All hashtags copied.' })
                        )
                      }
                      className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white cursor-pointer"
                    >
                      {copiedKey === 'hashtags' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                      ) : (
                        <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>Copy All</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {result.hashtags.map((tag, idx) => (
                      <button
                        key={`${tag}-${idx}`}
                        type="button"
                        onClick={() => void copyText(tag, `tag-${idx}`)}
                        title="Click to copy"
                        className={`px-2.5 py-1 rounded-lg border text-xs font-mono transition-colors cursor-pointer ${
                          copiedKey === `tag-${idx}`
                            ? 'border-emerald-500/50 bg-emerald-950/30 text-emerald-300'
                            : 'border-slate-700 bg-[#0f1624] text-blue-300 hover:border-blue-500/60'
                        }`}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Practical Creator Tips */}
              {result.tips.length > 0 && (
                <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-4 space-y-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 uppercase tracking-wide">
                    <Lightbulb className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                    <span>{t({ hi: 'Creator Tips', en: 'Creator Tips' })}</span>
                  </div>
                  <ul className="list-disc list-inside space-y-1 text-xs sm:text-sm text-slate-400 leading-relaxed">
                    {result.tips.map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}

              <p className="text-[11px] text-slate-500 leading-relaxed">
                {t({
                  hi: 'नोट: यह कंटेंट और हैशटैग सुझाव Gemini AI द्वारा आपके विषय के आधार पर तैयार किए गए हैं। पोस्ट करने से पहले तथ्य, कीमत या ऑफ़र विवरण एक बार स्वयं जाँच लें।',
                  en: 'Note: Content and hashtag suggestions are AI-generated from your topic. Please review facts, pricing, and offer details before publishing.',
                })}
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
