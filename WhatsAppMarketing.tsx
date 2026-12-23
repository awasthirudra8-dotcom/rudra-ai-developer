import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ClipboardCopy,
  Download,
  ExternalLink,
  FolderPlus,
  Loader2,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  buildSafeWhatsAppShareUrl,
  formatWhatsAppResultAsMarkdown,
  sanitizeWhatsAppPhone,
  WHATSAPP_LANGUAGES,
  WHATSAPP_LENGTHS,
  WHATSAPP_QUICK_TEMPLATES,
  WHATSAPP_TONES,
  WHATSAPP_TOOLS,
  type QuickWhatsAppTemplate,
  type WhatsAppGeneratedResult,
  type WhatsAppLanguage,
  type WhatsAppLength,
  type WhatsAppResultMeta,
  type WhatsAppTone,
  type WhatsAppToolId,
} from '../config/whatsappTemplates';
import { auth } from '../firebase';
import { useLanguage } from '../i18n/LanguageContext';
import type { SavedProject } from '../types';
import {
  fetchWhatsAppUsage,
  generateWhatsAppMessage,
  RudraApiError,
  type WhatsAppUsageInfo,
} from '../utils/api';
import { upsertFirestoreUserProjectResult } from '../utils/firestoreProjects';
import { downloadSingleFile } from '../utils/multiFileProject';
import { createUserProject } from '../utils/projectStorage';
import StatusAlert from './StatusAlert';

type WhatsAppMarketingProps = {
  userUid: string;
  onBackToDashboard: () => void;
  onProjectSaved: (updated: SavedProject[]) => void;
  onSyncError: (errMsg: string) => void;
};

const MAX_FIRESTORE_ANSWER_BYTES = 480_000;

export default function WhatsAppMarketing({
  userUid,
  onBackToDashboard,
  onProjectSaved,
  onSyncError,
}: WhatsAppMarketingProps) {
  const { lang, t } = useLanguage();

  const [selectedToolId, setSelectedToolId] = useState<WhatsAppToolId>('promo-message');
  const [businessName, setBusinessName] = useState('');
  const [productOrService, setProductOrService] = useState('');
  const [targetCustomer, setTargetCustomer] = useState('');
  const [purpose, setPurpose] = useState<string>(
    WHATSAPP_TOOLS[0].defaultPurpose[lang === 'en' ? 'en' : 'hi']
  );
  const [customerQuery, setCustomerQuery] = useState('');
  const [contentLang, setContentLang] = useState<WhatsAppLanguage>(
    lang === 'en' ? 'en' : 'hi'
  );
  const [tone, setTone] = useState<WhatsAppTone>('professional');
  const [length, setLength] = useState<WhatsAppLength>('medium');
  const [recipientPhone, setRecipientPhone] = useState('');

  const [usage, setUsage] = useState<WhatsAppUsageInfo | null>(null);
  const [usageError, setUsageError] = useState('');

  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<{ message: string; hint?: string } | null>(null);
  const [result, setResult] = useState<WhatsAppGeneratedResult | null>(null);
  const [resultMeta, setResultMeta] = useState<WhatsAppResultMeta | null>(null);

  const [copiedKey, setCopiedKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{
    variant: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  const activeTool = useMemo(
    () => WHATSAPP_TOOLS.find((tool) => tool.id === selectedToolId) ?? WHATSAPP_TOOLS[0],
    [selectedToolId]
  );

  const sanitizedPhone = useMemo(
    () => sanitizeWhatsAppPhone(recipientPhone),
    [recipientPhone]
  );

  const loadUsage = useCallback(async () => {
    if (!auth.currentUser) return;
    setUsageError('');
    try {
      const data = await fetchWhatsAppUsage();
      setUsage(data);
    } catch (err) {
      setUsageError(
        err instanceof Error ? err.message : 'Usage limit लोड नहीं हो सका।'
      );
    }
  }, []);

  useEffect(() => {
    void loadUsage();
  }, [loadUsage]);

  const markCopied = (key: string) => {
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? '' : prev));
    }, 1800);
  };

  const handleCopy = async (text: string, key: string) => {
    if (!text.trim()) return;
    try {
      await navigator.clipboard.writeText(text);
      markCopied(key);
    } catch {
      setGenError({
        message: t({
          hi: 'क्लिपबोर्ड कॉपी उपलब्ध नहीं है — कृपया टेक्स्ट चुनकर कॉपी करें।',
          en: 'Clipboard access unavailable — please select and copy the text manually.',
        }),
      });
    }
  };

  const handleSelectTool = (toolId: WhatsAppToolId) => {
    const prevTool = WHATSAPP_TOOLS.find((item) => item.id === selectedToolId);
    const nextTool = WHATSAPP_TOOLS.find((item) => item.id === toolId);
    setSelectedToolId(toolId);
    if (!nextTool) return;
    const trimmedPurpose = purpose.trim();
    const isDefaultFromPrev =
      !trimmedPurpose ||
      (prevTool
        ? Object.values(prevTool.defaultPurpose).some(
            (sample) => sample.trim() === trimmedPurpose
          )
        : false);
    if (isDefaultFromPrev) {
      setPurpose(nextTool.defaultPurpose[contentLang]);
    }
  };

  const handleChangeContentLang = (nextLang: WhatsAppLanguage) => {
    const trimmedPurpose = purpose.trim();
    const isDefaultFromCurrent =
      !trimmedPurpose ||
      Object.values(activeTool.defaultPurpose).some(
        (sample) => sample.trim() === trimmedPurpose
      );
    setContentLang(nextLang);
    if (isDefaultFromCurrent) {
      setPurpose(activeTool.defaultPurpose[nextLang]);
    }
  };

  const handleUseTemplate = (tpl: QuickWhatsAppTemplate) => {
    setSelectedToolId(tpl.toolId);
    const tool = WHATSAPP_TOOLS.find((item) => item.id === tpl.toolId);
    if (tool) {
      setPurpose(tool.defaultPurpose[contentLang]);
    }
    setCustomerQuery(tpl.message[lang]);
    setSaveFeedback({
      variant: 'info',
      message: t({
        hi: `"${tpl.title.hi}" टेम्पलेट स्टूडियो में लोड हो गया। अपना Business Name और Product भरकर AI से कस्टमाइज़ करें।`,
        en: `"${tpl.title.en}" template loaded into the Studio. Add your Business Name & Product to customize with AI.`,
      }),
    });
    const el = document.getElementById('whatsapp-studio-form');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenError(null);
    setSaveFeedback(null);

    const cleanBusiness = businessName.trim();
    const cleanProduct = productOrService.trim();
    const cleanPurpose = purpose.trim();

    if (cleanBusiness.length < 2) {
      setGenError({
        message: t({
          hi: 'कृपया अपना Business Name लिखें (कम से कम 2 अक्षर)।',
          en: 'Please enter your Business Name (at least 2 characters).',
        }),
      });
      return;
    }
    if (cleanProduct.length < 2) {
      setGenError({
        message: t({
          hi: 'कृपया Product या Service का नाम लिखें।',
          en: 'Please enter your Product or Service.',
        }),
      });
      return;
    }
    if (cleanPurpose.length < 4) {
      setGenError({
        message: t({
          hi: 'कृपया मैसेज का उद्देश्य लिखें (कम से कम 4 अक्षर)।',
          en: 'Please describe the message purpose (at least 4 characters).',
        }),
      });
      return;
    }

    setGenerating(true);
    try {
      const response = await generateWhatsAppMessage({
        toolId: selectedToolId,
        businessName: cleanBusiness,
        productOrService: cleanProduct,
        targetCustomer: targetCustomer.trim() || undefined,
        purpose: cleanPurpose,
        customerQuery: customerQuery.trim() || undefined,
        language: contentLang,
        tone,
        length,
      });

      setResult(response.result);
      setResultMeta({
        toolId: selectedToolId,
        toolLabel: activeTool.label[lang],
        businessName: cleanBusiness,
        productOrService: cleanProduct,
        targetCustomer: targetCustomer.trim(),
        purpose: cleanPurpose,
        language: contentLang,
        tone,
        length,
      });
      setUsage(response.usage);
    } catch (err) {
      if (err instanceof RudraApiError) {
        setGenError({ message: err.message, hint: err.hint });
      } else {
        setGenError({
          message:
            err instanceof Error
              ? err.message
              : t({
                  hi: 'WhatsApp मैसेज तैयार नहीं हो सका। कृपया पुनः प्रयास करें।',
                  en: 'Could not generate WhatsApp message. Please try again.',
                }),
        });
      }
      void loadUsage();
    } finally {
      setGenerating(false);
    }
  };

  const fullMarkdown = useMemo(() => {
    if (!result || !resultMeta) return '';
    return formatWhatsAppResultAsMarkdown(result, resultMeta);
  }, [result, resultMeta]);

  const handleDownload = (ext: 'txt' | 'md') => {
    if (!fullMarkdown || !resultMeta) return;
    const slug = resultMeta.businessName
      .toLowerCase()
      .replace(/[^a-z0-9\u0900-\u097F]+/gi, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);
    const filename = `whatsapp-${resultMeta.toolId}-${slug || 'message'}.${ext}`;
    const content =
      ext === 'txt' ? fullMarkdown.replace(/[#*`]/g, '') : fullMarkdown;
    downloadSingleFile(
      filename,
      content,
      ext === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8'
    );
  };

  const handleSaveToProjects = async () => {
    if (!result || !resultMeta || saving) return;
    setSaving(true);
    setSaveFeedback(null);
    try {
      let answerPayload = fullMarkdown;
      const encoder = new TextEncoder();
      if (encoder.encode(answerPayload).length > MAX_FIRESTORE_ANSWER_BYTES) {
        answerPayload = answerPayload.slice(0, 120_000);
      }

      const title = `${resultMeta.businessName} — ${resultMeta.toolLabel}`.slice(0, 190);
      const promptSummary = [
        `Tool: ${resultMeta.toolLabel}`,
        `Business: ${resultMeta.businessName}`,
        `Product/Service: ${resultMeta.productOrService}`,
        resultMeta.targetCustomer ? `Customer: ${resultMeta.targetCustomer}` : '',
        `Purpose: ${resultMeta.purpose}`,
        `Language: ${resultMeta.language} | Tone: ${resultMeta.tone} | Length: ${resultMeta.length}`,
      ]
        .filter(Boolean)
        .join('\n')
        .slice(0, 2000);

      const { project, projects: updatedProjects } = createUserProject(userUid, {
        title,
        prompt: promptSummary,
        answer: answerPayload,
        feature: 'WhatsApp Marketing',
      });
      onProjectSaved(updatedProjects);

      const syncRes = await upsertFirestoreUserProjectResult(userUid, project);
      if (syncRes.ok) {
        setSaveFeedback({
          variant: 'success',
          message: t({
            hi: `"${title}" My Projects और Cloud Firestore में सुरक्षित सेव हो गया।`,
            en: `"${title}" saved to My Projects and synced to Cloud Firestore.`,
          }),
        });
      } else {
        const msg =
          syncRes.error ||
          t({
            hi: 'प्रोजेक्ट लोकली सेव हुआ, लेकिन Cloud Firestore सिंक में त्रुटि आई।',
            en: 'Saved locally, but Cloud Firestore sync reported an issue.',
          });
        onSyncError(msg);
        setSaveFeedback({ variant: 'error', message: msg });
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : t({ hi: 'सेव करने में त्रुटि हुई।', en: 'Failed to save project.' });
      setSaveFeedback({ variant: 'error', message: msg });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Honest Usage Meter */}
      <section className="rounded-2xl border border-slate-800 bg-[#0f1624] p-4 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <button
              type="button"
              onClick={onBackToDashboard}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t({ hi: 'Dashboard पर वापस जाएँ', en: 'Back to Dashboard' })}</span>
            </button>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                <MessageCircle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-50 leading-tight">
                  WhatsApp Marketing Assistant
                </h1>
                <p className="text-xs sm:text-sm text-slate-400">
                  {t({
                    hi: '12 AI टूल्स · सभ्य प्रमोशन, फ़ॉलो-अप, ग्राहक जवाब और सुरक्षित क्लिक-टू-शेयर (wa.me)',
                    en: '12 AI tools · Ethical promos, follow-ups, customer replies & safe click-to-share (wa.me)',
                  })}
                </p>
              </div>
            </div>
          </div>

          <div className="w-full lg:w-72 rounded-xl border border-slate-800 bg-[#0b111d] p-3.5 shrink-0">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-200">
                {t({ hi: 'Free Daily Usage', en: 'Free Daily Usage' })}
              </span>
              <button
                type="button"
                onClick={() => void loadUsage()}
                className="inline-flex items-center gap-1 text-slate-400 hover:text-white transition-colors cursor-pointer"
                aria-label={t({ hi: 'Usage रीफ्रेश करें', en: 'Refresh usage' })}
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                <span className="font-mono tabular-nums">
                  {usage ? `${usage.used} / ${usage.limit}` : '—'}
                </span>
              </button>
            </div>
            <progress
              value={usage ? usage.used : 0}
              max={usage && usage.limit > 0 ? usage.limit : 20}
              aria-label={t({ hi: 'दैनिक उपयोग प्रगति', en: 'Daily usage progress' })}
              className="mt-2 block h-1.5 w-full overflow-hidden rounded-full bg-slate-800 [&::-webkit-progress-bar]:bg-slate-800 [&::-webkit-progress-value]:bg-emerald-500 [&::-moz-progress-bar]:bg-emerald-500"
            />
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
              <span>
                {usage
                  ? t({
                      hi: `${usage.remaining} शेष आज`,
                      en: `${usage.remaining} left today`,
                    })
                  : usageError || t({ hi: 'लोड हो रहा है...', en: 'Loading...' })}
              </span>
              <span>
                {t({ hi: 'Pro/Business अभी बंद', en: 'Billing inactive' })}
              </span>
            </div>
          </div>
        </div>

        {/* Responsible Marketing Notice */}
        <div className="mt-4 rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-3.5 py-2.5 flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-xs text-emerald-100/90 leading-relaxed">
            {t({
              hi: 'जिम्मेदार मार्केटिंग सुरक्षा: केवल सहमति (opt-in) वाले ग्राहकों को ही संदेश भेजें। यहाँ कोई बल्क मैसेजिंग बॉट, स्पैम ऑटोमेशन या नकली कमाई/गारंटी दावा नहीं है। हर शेयर लिंक एक बार में केवल एक व्यक्ति के लिए सुरक्षित wa.me चैट खोलता है।',
              en: 'Responsible Marketing Safeguard: Message opted-in customers only. There is no bulk sending, spam automation, or fake earnings claims. Share buttons open a single, user-approved wa.me chat.',
            })}
          </p>
        </div>
      </section>

      {/* 12 AI Tools Selector */}
      <section className="rounded-2xl border border-slate-800 bg-[#0f1624] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm sm:text-base font-bold text-slate-100">
            {t({
              hi: '1. AI टूल चुनें (12 Tools)',
              en: '1. Choose an AI Tool (12 Tools)',
            })}
          </h2>
          <span className="text-xs text-slate-400">
            {activeTool.label[lang]}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          {WHATSAPP_TOOLS.map((tool) => {
            const Icon = tool.icon;
            const active = tool.id === selectedToolId;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => handleSelectTool(tool.id)}
                className={`text-left rounded-xl border p-3 transition-colors cursor-pointer min-h-[68px] flex flex-col justify-between gap-1.5 ${
                  active
                    ? 'border-blue-500 bg-blue-600/15 text-slate-50'
                    : 'border-slate-800 bg-[#0b111d] hover:border-slate-600 text-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${active ? 'text-blue-400' : 'text-slate-400'}`}
                    aria-hidden="true"
                  />
                  <span className="text-[10px] font-mono text-slate-500">
                    {String(tool.order).padStart(2, '0')}
                  </span>
                </div>
                <span className="text-xs font-semibold leading-snug line-clamp-2">
                  {tool.shortLabel[lang]}
                </span>
              </button>
            );
          })}
        </div>
        <p className="text-xs text-slate-400">{activeTool.description[lang]}</p>
      </section>

      {/* Main Split: Smart Studio Form + Output Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Form */}
        <form
          id="whatsapp-studio-form"
          onSubmit={handleGenerate}
          className="xl:col-span-5 rounded-2xl border border-slate-800 bg-[#0f1624] p-4 sm:p-5 space-y-4"
        >
          <h2 className="text-sm sm:text-base font-bold text-slate-100">
            {t({
              hi: '2. Smart WhatsApp Message Studio',
              en: '2. Smart WhatsApp Message Studio',
            })}
          </h2>

          <div className="space-y-3">
            <div>
              <label
                htmlFor="wa-business-name"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                {t({ hi: 'Business Name *', en: 'Business Name *' })}
              </label>
              <input
                id="wa-business-name"
                type="text"
                maxLength={120}
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder={t({
                  hi: 'उदाहरण: Rudra Digital Studio',
                  en: 'e.g., Rudra Digital Studio',
                })}
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#0b111d] px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="wa-product"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                {t({ hi: 'Product या Service *', en: 'Product or Service *' })}
              </label>
              <input
                id="wa-product"
                type="text"
                maxLength={240}
                value={productOrService}
                onChange={(e) => setProductOrService(e.target.value)}
                placeholder={t({
                  hi: 'उदाहरण: वेबसाइट डिज़ाइन पैकेज / होम बेकरी केक',
                  en: 'e.g., Website Design Package / Custom Cakes',
                })}
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#0b111d] px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="wa-target-customer"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                {t({ hi: 'Target Customer (वैकल्पिक)', en: 'Target Customer (Optional)' })}
              </label>
              <input
                id="wa-target-customer"
                type="text"
                maxLength={200}
                value={targetCustomer}
                onChange={(e) => setTargetCustomer(e.target.value)}
                placeholder={t({
                  hi: 'उदाहरण: लोकल दुकानदार, छात्र, पुराने ग्राहक',
                  en: 'e.g., Local shop owners, students, repeat buyers',
                })}
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#0b111d] px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="wa-purpose"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                {t({ hi: 'Message का उद्देश्य *', en: 'Message Purpose *' })}
              </label>
              <textarea
                id="wa-purpose"
                rows={2}
                maxLength={600}
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder={t({
                  hi: 'आप इस मैसेज से क्या कहना चाहते हैं?',
                  en: 'What should this message accomplish?',
                })}
                className="w-full rounded-xl border border-slate-700 bg-[#0b111d] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none resize-y"
              />
            </div>

            <div>
              <label
                htmlFor="wa-query"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                {t({
                  hi: 'ग्राहक का सवाल / अतिरिक्त जानकारी (वैकल्पिक)',
                  en: 'Customer Question / Extra Context (Optional)',
                })}
              </label>
              <textarea
                id="wa-query"
                rows={3}
                maxLength={800}
                value={customerQuery}
                onChange={(e) => setCustomerQuery(e.target.value)}
                placeholder={t({
                  hi: 'कीमत, समय, ऑफ़र वैधता या ग्राहक का संदेश यहाँ लिखें...',
                  en: 'Add pricing, timing, offer validity, or paste a customer inquiry to reply to...',
                })}
                className="w-full rounded-xl border border-slate-700 bg-[#0b111d] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none resize-y"
              />
            </div>

            {/* Language */}
            <div>
              <span className="block text-xs font-medium text-slate-300 mb-1.5">
                {t({ hi: 'भाषा (Language)', en: 'Language' })}
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {WHATSAPP_LANGUAGES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleChangeContentLang(item.id)}
                    className={`min-h-[38px] rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                      contentLang === item.id
                        ? 'border-blue-500 bg-blue-600 text-white'
                        : 'border-slate-700 bg-[#0b111d] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Tone */}
            <div>
              <span className="block text-xs font-medium text-slate-300 mb-1.5">
                {t({ hi: 'अंदाज़ (Tone)', en: 'Tone' })}
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {WHATSAPP_TONES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTone(item.id)}
                    className={`min-h-[38px] rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                      tone === item.id
                        ? 'border-blue-500 bg-blue-600/20 text-blue-200'
                        : 'border-slate-700 bg-[#0b111d] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {item.label[lang]}
                  </button>
                ))}
              </div>
            </div>

            {/* Length */}
            <div>
              <span className="block text-xs font-medium text-slate-300 mb-1.5">
                {t({ hi: 'लंबाई (Length)', en: 'Length' })}
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {WHATSAPP_LENGTHS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setLength(item.id)}
                    className={`min-h-[48px] rounded-xl border px-2 py-1.5 text-center transition-colors cursor-pointer ${
                      length === item.id
                        ? 'border-blue-500 bg-blue-600/20 text-blue-200'
                        : 'border-slate-700 bg-[#0b111d] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <div className="text-xs font-semibold">{item.label[lang]}</div>
                    <div className="text-[10px] text-slate-400">{item.hint[lang]}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Optional Single Recipient Phone for safe wa.me */}
            <div>
              <label
                htmlFor="wa-phone"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                {t({
                  hi: 'सिंगल नंबर (वैकल्पिक, केवल wa.me शेयर लिंक हेतु)',
                  en: 'Single Recipient Number (Optional, for wa.me link only)',
                })}
              </label>
              <input
                id="wa-phone"
                type="tel"
                inputMode="numeric"
                maxLength={20}
                value={recipientPhone}
                onChange={(e) => setRecipientPhone(e.target.value)}
                placeholder="919876543210"
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#0b111d] px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none font-mono"
              />
              {recipientPhone.trim() && (
                <p
                  className={`mt-1 text-[11px] ${
                    sanitizedPhone ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {sanitizedPhone
                    ? t({
                        hi: `तैयार लिंक लक्ष्य: wa.me/${sanitizedPhone} (कोई ऑटो-सेंड नहीं)`,
                        en: `Share target: wa.me/${sanitizedPhone} (no auto-send)`,
                      })
                    : t({
                        hi: 'कृपया देश कोड सहित 8–15 अंकों का एक वैध नंबर लिखें।',
                        en: 'Enter a valid single number (8–15 digits including country code).',
                      })}
                </p>
              )}
            </div>
          </div>

          {genError && (
            <div className="space-y-1.5">
              <StatusAlert variant="error" message={genError.message} />
              {genError.hint && (
                <p className="text-xs text-slate-400 px-1">{genError.hint}</p>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={generating}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>
                  {t({ hi: 'AI मैसेज बना रहा है...', en: 'Generating message...' })}
                </span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>
                  {t({
                    hi: 'WhatsApp मैसेज जनरेट करें',
                    en: 'Generate WhatsApp Message',
                  })}
                </span>
              </>
            )}
          </button>
        </form>

        {/* Output Workspace */}
        <section className="xl:col-span-7 rounded-2xl border border-slate-800 bg-[#0f1624] p-4 sm:p-5 space-y-4 min-h-[380px]">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
            <h2 className="text-sm sm:text-base font-bold text-slate-100">
              {t({ hi: '3. तैयार संदेश व प्रीव्यू', en: '3. Generated Message & Preview' })}
            </h2>
            {result && resultMeta && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopy(result.mainMessage, 'main')}
                  className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 rounded-lg border border-slate-700 bg-[#151e30] hover:border-slate-500 text-xs font-medium text-slate-200 cursor-pointer"
                >
                  {copiedKey === 'main' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{copiedKey === 'main' ? 'Copied' : 'Copy'}</span>
                </button>
                <a
                  href={buildSafeWhatsAppShareUrl(result.mainMessage, recipientPhone)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>WhatsApp</span>
                </a>
                <button
                  type="button"
                  onClick={() => handleDownload('txt')}
                  className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-lg border border-slate-700 bg-[#151e30] hover:border-slate-500 text-xs font-medium text-slate-200 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>.TXT</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload('md')}
                  className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-lg border border-slate-700 bg-[#151e30] hover:border-slate-500 text-xs font-medium text-slate-200 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>.MD</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveToProjects()}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-xs font-semibold text-white cursor-pointer"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{t({ hi: 'Save', en: 'Save' })}</span>
                </button>
              </div>
            )}
          </div>

          {saveFeedback && (
            <StatusAlert variant={saveFeedback.variant} message={saveFeedback.message} />
          )}

          {!result ? (
            <div className="py-12 px-4 text-center rounded-xl border border-dashed border-slate-800 bg-[#0b111d]">
              <MessageCircle
                className="w-8 h-8 text-slate-600 mx-auto mb-3"
                aria-hidden="true"
              />
              <p className="text-sm font-semibold text-slate-200">
                {t({
                  hi: 'अपना पहला सभ्य WhatsApp संदेश बनाएँ',
                  en: 'Create your first ethical WhatsApp message',
                })}
              </p>
              <p className="mt-1 text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                {t({
                  hi: 'ऊपर 12 टूल्स में से कोई चुनें, Business Name और Product भरें, फिर "WhatsApp मैसेज जनरेट करें" दबाएँ।',
                  en: 'Pick any of the 12 tools above, enter your Business Name and Product, then click Generate.',
                })}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* WhatsApp-style Bubble Preview */}
              <div className="rounded-xl border border-emerald-500/25 bg-[#0b141a] p-4 space-y-2">
                <div className="flex items-center justify-between text-[11px] text-emerald-300/90">
                  <span className="font-semibold">
                    {resultMeta?.businessName || 'WhatsApp Preview'}
                  </span>
                  <span>
                    {resultMeta?.toolLabel}
                  </span>
                </div>
                <div className="max-w-xl rounded-2xl rounded-tl-sm bg-[#005c4b]/90 text-slate-50 px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap break-words shadow-sm">
                  {result.mainMessage}
                </div>
              </div>

              {/* Copy All Action */}
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void handleCopy(fullMarkdown, 'all')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
                >
                  {copiedKey === 'all' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {copiedKey === 'all'
                      ? t({ hi: 'पूरा पैक कॉपी हो गया', en: 'Full pack copied' })
                      : t({ hi: 'पूरा आउटपुट कॉपी करें', en: 'Copy full pack' })}
                  </span>
                </button>
              </div>

              {/* Opening Line & CTA */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {result.openingLine && (
                  <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-blue-300">
                        Opening Line
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopy(result.openingLine, 'opening')}
                        className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
                      >
                        {copiedKey === 'opening' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
                      {result.openingLine}
                    </p>
                  </div>
                )}

                {result.cta && (
                  <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-emerald-300">
                        Call To Action (CTA)
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopy(result.cta, 'cta')}
                        className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
                      >
                        {copiedKey === 'cta' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
                      {result.cta}
                    </p>
                  </div>
                )}
              </div>

              {/* Follow-up Message */}
              {result.followUpMessage && (
                <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-200">
                      {t({ hi: 'फ़ॉलो-अप संदेश (Follow-up)', en: 'Follow-up Message' })}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopy(result.followUpMessage, 'followup')}
                        className="text-xs text-slate-400 hover:text-white cursor-pointer"
                      >
                        {copiedKey === 'followup' ? 'Copied' : 'Copy'}
                      </button>
                      <a
                        href={buildSafeWhatsAppShareUrl(
                          result.followUpMessage,
                          recipientPhone
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-300"
                      >
                        <span>wa.me</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                  <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">
                    {result.followUpMessage}
                  </p>
                </div>
              )}

              {/* Alternate Variants */}
              {result.variants.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-slate-300">
                    {t({
                      hi: 'वैकल्पिक संदेश (Alternate Variants)',
                      en: 'Alternate Message Variants',
                    })}
                  </h3>
                  <div className="grid grid-cols-1 gap-2.5">
                    {result.variants.map((variant, idx) => (
                      <div
                        key={`${variant.label}-${idx}`}
                        className="rounded-xl border border-slate-800 bg-[#0b111d] p-3.5 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-blue-300">
                            {variant.label}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopy(variant.message, `var-${idx}`)
                              }
                              className="text-xs text-slate-400 hover:text-white cursor-pointer"
                            >
                              {copiedKey === `var-${idx}` ? 'Copied' : 'Copy'}
                            </button>
                            <a
                              href={buildSafeWhatsAppShareUrl(
                                variant.message,
                                recipientPhone
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-300"
                            >
                              <span>wa.me</span>
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            </a>
                          </div>
                        </div>
                        <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">
                          {variant.message}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Status Captions */}
              {result.statusCaptions.length > 0 && (
                <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-3.5 space-y-2">
                  <h3 className="text-xs font-semibold text-slate-300">
                    WhatsApp Status Captions
                  </h3>
                  <ul className="space-y-2">
                    {result.statusCaptions.map((cap, idx) => (
                      <li
                        key={idx}
                        className="flex items-start justify-between gap-3 text-sm text-slate-300"
                      >
                        <span className="leading-relaxed">{cap}</span>
                        <button
                          type="button"
                          onClick={() => void handleCopy(cap, `cap-${idx}`)}
                          className="shrink-0 text-[11px] text-slate-400 hover:text-white cursor-pointer mt-0.5"
                        >
                          {copiedKey === `cap-${idx}` ? 'Copied' : 'Copy'}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Compliance Tips */}
              {result.complianceTips.length > 0 && (
                <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3.5 space-y-1.5">
                  <h3 className="text-xs font-semibold text-emerald-300 inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {t({
                        hi: 'जिम्मेदार मार्केटिंग सुझाव',
                        en: 'Responsible Marketing Tips',
                      })}
                    </span>
                  </h3>
                  <ul className="list-disc list-inside space-y-1 text-xs text-emerald-100/90 leading-relaxed">
                    {result.complianceTips.map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Ready-to-Use Ethical Templates */}
      <section className="rounded-2xl border border-slate-800 bg-[#0f1624] p-4 sm:p-5 space-y-3.5">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-slate-100">
            {t({
              hi: 'तैयार सुरक्षित टेम्पलेट्स (Ready-to-Use Templates)',
              en: 'Ready-to-Use Ethical Templates',
            })}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {t({
              hi: 'इन्हें तुरंत कॉपी करें, wa.me पर शेयर करें, या स्टूडियो में लोड करके AI से अपने बिजनेस के लिए कस्टमाइज़ करें।',
              en: 'Copy directly, share via wa.me, or load into the Studio to customize with AI for your business.',
            })}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {WHATSAPP_QUICK_TEMPLATES.map((tpl) => {
            const tplText = tpl.message[lang];
            return (
              <div
                key={tpl.id}
                className="rounded-xl border border-slate-800 bg-[#0b111d] p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-slate-100">
                    {tpl.title[lang]}
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed whitespace-pre-wrap">
                    {tplText}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => handleUseTemplate(tpl)}
                    className="min-h-[32px] px-2.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/30 text-blue-300 text-xs font-medium cursor-pointer"
                  >
                    {t({ hi: 'स्टूडियो में लें', en: 'Use in Studio' })}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy(tplText, tpl.id)}
                    className="min-h-[32px] px-2.5 rounded-lg border border-slate-700 hover:border-slate-500 text-slate-300 text-xs font-medium cursor-pointer"
                  >
                    {copiedKey === tpl.id ? 'Copied' : 'Copy'}
                  </button>
                  <a
                    href={buildSafeWhatsAppShareUrl(tplText, recipientPhone)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 min-h-[32px] px-2.5 rounded-lg text-emerald-400 hover:text-emerald-300 text-xs font-medium"
                  >
                    <span>wa.me</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
