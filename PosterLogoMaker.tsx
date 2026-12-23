import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ClipboardCopy,
  Download,
  FolderPlus,
  ImagePlus,
  Info,
  Loader2,
  Palette,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  DESIGN_FORMATS,
  PALETTE_PRESETS,
  type DecorativeMotif,
  type DesignFormatId,
  type DesignLayoutStyle,
  type DesignPalette,
} from '../config/designTemplates';
import { auth } from '../firebase';
import { useLanguage } from '../i18n/LanguageContext';
import type { SavedProject } from '../types';
import {
  fetchDesignUsage,
  generatePosterLogoDesign,
  RudraApiError,
  type DesignUsageInfo,
} from '../utils/api';
import { upsertFirestoreUserProjectResult } from '../utils/firestoreProjects';
import {
  buildSaveableDesignHtml,
  renderDesignToCanvas,
} from '../utils/posterCanvas';
import { createUserProject } from '../utils/projectStorage';
import { buildFallbackGeometricSvg, sanitizeLogoSvg } from '../utils/svgSanitizer';
import AiImageGenPanel from './AiImageGenPanel';
import StatusAlert from './StatusAlert';

type PosterLogoMakerProps = {
  userUid: string;
  onBackToDashboard: () => void;
  onProjectSaved: (updated: SavedProject[]) => void;
  onSyncError: (errMsg: string) => void;
};

const LAYOUT_OPTIONS: Array<{ id: DesignLayoutStyle; label: string }> = [
  { id: 'bold-split', label: 'Bold Split' },
  { id: 'center-spotlight', label: 'Spotlight' },
  { id: 'editorial', label: 'Editorial' },
  { id: 'minimal-frame', label: 'Minimal Frame' },
  { id: 'diagonal-accent', label: 'Diagonal' },
];

const MOTIF_OPTIONS: Array<{ id: DecorativeMotif; label: string }> = [
  { id: 'geometric', label: 'Geometric' },
  { id: 'radial', label: 'Radial Glow' },
  { id: 'grid', label: 'Tech Grid' },
  { id: 'festive', label: 'Festive' },
  { id: 'spotlight', label: 'Spotlight' },
  { id: 'waves', label: 'Waves' },
];

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB
const ALLOWED_UPLOAD_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

export default function PosterLogoMaker({
  userUid,
  onBackToDashboard,
  onProjectSaved,
  onSyncError,
}: PosterLogoMakerProps) {
  const { lang, t } = useLanguage();

  const [formatId, setFormatId] = useState<DesignFormatId>('social');
  const formatSpec =
    DESIGN_FORMATS.find((f) => f.id === formatId) || DESIGN_FORMATS[0];

  const [copyLang, setCopyLang] = useState<'hi' | 'en'>(lang);
  const [aiPrompt, setAiPrompt] = useState('');
  const [brandName, setBrandName] = useState('RUDRA STUDIO');
  const [headline, setHeadline] = useState(
    () => formatSpec.sampleHeadline[lang]
  );
  const [subheadline, setSubheadline] = useState(
    () => formatSpec.sampleSubheadline[lang]
  );
  const [badgeText, setBadgeText] = useState(() => formatSpec.sampleBadge[lang]);
  const [ctaText, setCtaText] = useState(() => formatSpec.sampleCta[lang]);
  const [contactLine, setContactLine] = useState('');

  const [layoutStyle, setLayoutStyle] = useState<DesignLayoutStyle>(
    formatSpec.defaultLayout
  );
  const [motif, setMotif] = useState<DecorativeMotif>(formatSpec.defaultMotif);
  const [palette, setPalette] = useState<DesignPalette>(formatSpec.defaultPalette);
  const [transparentLogoBg, setTransparentLogoBg] = useState(false);

  const [logoSvg, setLogoSvg] = useState<string>(() =>
    buildFallbackGeometricSvg('RUDRA', '#2563eb', '#7c3aed')
  );
  const [hashtags, setHashtags] = useState<string[]>([]);
  const [designNotes, setDesignNotes] = useState('');
  const [svgFallbackNotice, setSvgFallbackNotice] = useState(false);

  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);
  const [uploadedImageName, setUploadedImageName] = useState('');
  const [uploadedImageMode, setUploadedImageMode] = useState<'background' | 'badge'>(
    'background'
  );
  const [imageOverlayOpacity, setImageOverlayOpacity] = useState(0.55);
  const [uploadError, setUploadError] = useState('');

  const [usage, setUsage] = useState<DesignUsageInfo | null>(null);
  const [usageError, setUsageError] = useState('');

  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<{
    message: string;
    hint?: string;
    isCopyrightBlocked: boolean;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{
    type: 'ok' | 'err' | 'info';
    text: string;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadedObjectUrlRef = useRef<string | null>(null);

  // Clean up uploaded object URL on unmount
  useEffect(() => {
    return () => {
      if (uploadedObjectUrlRef.current) {
        URL.revokeObjectURL(uploadedObjectUrlRef.current);
      }
    };
  }, []);

  // Load real server-side daily usage quota
  const loadUsage = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      setUsageError('');
      const data = await fetchDesignUsage();
      setUsage(data);
    } catch (err) {
      setUsageError(
        err instanceof Error ? err.message : 'Usage limit जानकारी लोड नहीं हो सकी।'
      );
    }
  }, []);

  useEffect(() => {
    void loadUsage();
  }, [loadUsage, userUid]);

  // Re-render live Canvas preview whenever design state changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    void renderDesignToCanvas(canvas, {
      format: formatSpec,
      brandName,
      headline,
      subheadline,
      badgeText,
      ctaText,
      contactLine,
      layoutStyle,
      motif,
      palette,
      logoSvg,
      uploadedImageUrl,
      uploadedImageMode,
      imageOverlayOpacity,
      transparentLogoBg,
    }).catch((err) => {
      if (!cancelled) {
        console.error('Canvas render error:', err);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [
    formatSpec,
    brandName,
    headline,
    subheadline,
    badgeText,
    ctaText,
    contactLine,
    layoutStyle,
    motif,
    palette,
    logoSvg,
    uploadedImageUrl,
    uploadedImageMode,
    imageOverlayOpacity,
    transparentLogoBg,
  ]);

  function handleFormatChange(nextId: DesignFormatId) {
    const nextSpec =
      DESIGN_FORMATS.find((f) => f.id === nextId) || DESIGN_FORMATS[0];
    setFormatId(nextId);
    setLayoutStyle(nextSpec.defaultLayout);
    setMotif(nextSpec.defaultMotif);
    setPalette(nextSpec.defaultPalette);
    setHeadline(nextSpec.sampleHeadline[copyLang]);
    setSubheadline(nextSpec.sampleSubheadline[copyLang]);
    setBadgeText(nextSpec.sampleBadge[copyLang]);
    setCtaText(nextSpec.sampleCta[copyLang]);
    setStatusNotice(null);
    setGenError(null);
  }

  function handleImageUpload(file: File | undefined) {
    setUploadError('');
    if (!file) return;
    if (!ALLOWED_UPLOAD_TYPES.has(file.type)) {
      setUploadError(
        t({
          hi: 'कृपया केवल PNG, JPG या WebP इमेज अपलोड करें।',
          en: 'Please upload a PNG, JPG, or WebP image only.',
        })
      );
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError(
        t({
          hi: 'इमेज का आकार 8 MB से कम होना चाहिए।',
          en: 'Image size must be under 8 MB.',
        })
      );
      return;
    }

    if (uploadedObjectUrlRef.current) {
      URL.revokeObjectURL(uploadedObjectUrlRef.current);
    }
    const url = URL.createObjectURL(file);
    uploadedObjectUrlRef.current = url;
    setUploadedImageUrl(url);
    setUploadedImageName(file.name);
    setStatusNotice({
      type: 'ok',
      text: t({
        hi: `"${file.name}" कैनवास पर जोड़ दिया गया।`,
        en: `Added "${file.name}" to the canvas.`,
      }),
    });
  }

  function removeUploadedImage() {
    if (uploadedObjectUrlRef.current) {
      URL.revokeObjectURL(uploadedObjectUrlRef.current);
      uploadedObjectUrlRef.current = null;
    }
    setUploadedImageUrl(null);
    setUploadedImageName('');
    setUploadError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  async function handleGenerateWithAI() {
    setGenError(null);
    setStatusNotice(null);
    setSvgFallbackNotice(false);

    if (!aiPrompt.trim() && !brandName.trim()) {
      setGenError({
        message: t({
          hi: 'कृपया अपने बिज़नेस का नाम या डिज़ाइन का विवरण लिखें।',
          en: 'Please enter your brand name or a short design brief.',
        }),
        isCopyrightBlocked: false,
      });
      return;
    }

    setGenerating(true);
    try {
      const result = await generatePosterLogoDesign({
        designType: formatId,
        language: copyLang,
        prompt: aiPrompt.trim(),
        brandName: brandName.trim(),
        tagline: subheadline.trim(),
        offerBadge: badgeText.trim(),
        ctaText: ctaText.trim(),
        primaryColor: palette.primary,
        accentColor: palette.accent,
      });

      const d = result.design;
      setHeadline(d.headline);
      setSubheadline(d.subheadline);
      setBadgeText(d.badgeText);
      setCtaText(d.ctaText);
      setLayoutStyle(d.layoutStyle);
      setMotif(d.decorativeMotif);
      setPalette(d.palette);
      setHashtags(d.hashtags);
      setDesignNotes(d.designNotes);
      setLogoSvg(d.logoSvg);
      setSvgFallbackNotice(d.svgFallbackUsed);
      setUsage(result.usage);

      setStatusNotice({
        type: 'ok',
        text: t({
          hi: 'Gemini AI से डिज़ाइन कॉपी, कलर पैलेट और वेक्टर लोगो तैयार हो गया।',
          en: 'Generated copy, color palette, and vector logo mark with Gemini AI.',
        }),
      });
    } catch (err) {
      if (err instanceof RudraApiError) {
        setGenError({
          message: err.message,
          hint: err.hint,
          isCopyrightBlocked: err.isCopyrightBlocked,
        });
      } else {
        setGenError({
          message:
            err instanceof Error
              ? err.message
              : t({
                  hi: 'डिज़ाइन तैयार करने में समस्या आई।',
                  en: 'Failed to generate design.',
                }),
          isCopyrightBlocked: false,
        });
      }
      // Refresh usage so auto-refunded count stays accurate
      void loadUsage();
    } finally {
      setGenerating(false);
    }
  }

  function handleDownloadPng() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const safeName = (brandName || formatSpec.id)
          .toLowerCase()
          .replace(/[^a-z0-9\u0900-\u097f]+/gi, '-')
          .replace(/^-|-$/g, '') || 'rudra-design';
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${safeName}-${formatSpec.id}-${formatSpec.width}x${formatSpec.height}.png`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        setStatusNotice({
          type: 'ok',
          text: t({
            hi: `हाई-रिज़ॉल्यूशन PNG (${formatSpec.width}×${formatSpec.height}px) डाउनलोड हो गया।`,
            en: `Downloaded high-res PNG (${formatSpec.width}×${formatSpec.height}px).`,
          }),
        });
      },
      'image/png',
      1
    );
  }

  function handleDownloadSvg() {
    const safeSvg = sanitizeLogoSvg(logoSvg);
    if (!safeSvg) {
      setStatusNotice({
        type: 'err',
        text: t({
          hi: 'SVG मार्क डाउनलोड के लिए उपलब्ध नहीं है।',
          en: 'No valid SVG mark available to download.',
        }),
      });
      return;
    }
    const blob = new Blob([safeSvg], { type: 'image/svg+xml;charset=utf-8' });
    const safeName = (brandName || 'rudra-logo')
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-|-$/g, '') || 'rudra-logo';
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safeName}-logo.svg`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setStatusNotice({
      type: 'ok',
      text: t({
        hi: 'वेक्टर SVG लोगो डाउनलोड हो गया।',
        en: 'Downloaded vector SVG logo.',
      }),
    });
  }

  async function handleSaveToProjects() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!userUid || !auth.currentUser || auth.currentUser.uid !== userUid) {
      setStatusNotice({
        type: 'err',
        text: t({
          hi: 'प्रोजेक्ट सेव करने के लिए कृपया फिर से Login करें।',
          en: 'Please log in again to save to My Projects.',
        }),
      });
      return;
    }

    setSaving(true);
    setStatusNotice(null);
    try {
      // Adaptive JPEG compression so total HTML always stays cleanly under Firestore's 500 KB limit
      const attempts: Array<{ maxEdge: number; quality: number }> = [
        { maxEdge: 960, quality: 0.82 },
        { maxEdge: 960, quality: 0.62 },
        { maxEdge: 720, quality: 0.56 },
        { maxEdge: 560, quality: 0.48 },
      ];
      let dataUrl = '';
      for (const attempt of attempts) {
        const scale = Math.min(
          1,
          attempt.maxEdge / Math.max(canvas.width, canvas.height)
        );
        const thumbCanvas = document.createElement('canvas');
        thumbCanvas.width = Math.round(canvas.width * scale);
        thumbCanvas.height = Math.round(canvas.height * scale);
        const tCtx = thumbCanvas.getContext('2d');
        if (tCtx) {
          if (formatId === 'logo' && transparentLogoBg) {
            tCtx.fillStyle = palette.bgStart;
            tCtx.fillRect(0, 0, thumbCanvas.width, thumbCanvas.height);
          }
          tCtx.drawImage(canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
        }
        dataUrl = thumbCanvas.toDataURL('image/jpeg', attempt.quality);
        if (dataUrl.length <= 380_000) break;
      }

      const projectTitle = `${(brandName || headline || formatSpec.name.en).trim().slice(0, 60)} (${formatSpec.name.en})`;
      const htmlAnswer = buildSaveableDesignHtml({
        title: projectTitle,
        format: formatSpec,
        imageDataUrl: dataUrl,
        logoSvg,
        hashtags,
        notes: designNotes,
      });

      if (htmlAnswer.length > 480_000) {
        throw new Error(
          t({
            hi: 'डिज़ाइन प्रीव्यू आकार सीमा से बड़ा है। कृपया छोटी इमेज के साथ फिर प्रयास करें।',
            en: 'Design preview exceeds storage size limit. Please try a simpler/smaller image.',
          })
        );
      }

      const promptSummary = [
        `Format: ${formatSpec.name.en} (${formatSpec.width}x${formatSpec.height})`,
        brandName ? `Brand: ${brandName}` : '',
        headline ? `Headline: ${headline}` : '',
        aiPrompt ? `Brief: ${aiPrompt}` : '',
      ]
        .filter(Boolean)
        .join(' | ');

      const { project, projects: updatedLocal } = createUserProject(userUid, {
        title: projectTitle,
        prompt: promptSummary,
        answer: htmlAnswer,
        feature: 'Poster & Logo Maker',
      });
      onProjectSaved(updatedLocal);

      const res = await upsertFirestoreUserProjectResult(userUid, project, true);
      if (res.ok) {
        setStatusNotice({
          type: 'ok',
          text: t({
            hi: `"${project.title}" My Projects और Cloud Firestore में सुरक्षित सेव हो गया।`,
            en: `Saved "${project.title}" to My Projects and Cloud Firestore.`,
          }),
        });
      } else {
        const msg = res.error || 'Cloud Sync Error';
        onSyncError(`Cloud से प्रोजेक्ट सेव करने में समस्या: ${msg}`);
        setStatusNotice({
          type: 'err',
          text: t({
            hi: `स्थानीय रूप से सेव हुआ, लेकिन Cloud सिंक में त्रुटि: ${msg}`,
            en: `Saved locally, but cloud sync failed: ${msg}`,
          }),
        });
      }
    } catch (err) {
      setStatusNotice({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : t({
                hi: 'डिज़ाइन सेव करने में समस्या आई।',
                en: 'Failed to save design.',
              }),
      });
    } finally {
      setSaving(false);
    }
  }

  function handleCopyHashtags() {
    if (hashtags.length === 0) return;
    navigator.clipboard
      ?.writeText(hashtags.join(' '))
      .then(() => {
        setStatusNotice({
          type: 'ok',
          text: t({
            hi: 'हैशटैग Clipboard पर Copy हो गए।',
            en: 'Hashtags copied to clipboard.',
          }),
        });
      })
      .catch(() => {
        // Ignore clipboard errors in restricted browsers
      });
  }

  const quotaPct =
    usage && usage.limit > 0 ? Math.min(100, Math.round((usage.used / usage.limit) * 100)) : 0;

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToDashboard}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-800 bg-[#0f1624] hover:border-slate-600 text-slate-300 hover:text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t({ hi: 'Dashboard पर वापस जाएँ', en: 'Back to Dashboard' })}</span>
        </button>

        {/* Live Free Usage Limit Indicator */}
        <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-[#0f1624] px-3.5 py-2 text-xs">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-mono tabular-nums text-slate-200">
              <span className="uppercase text-blue-400 font-semibold">
                {usage?.tier || 'free'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {usage
                  ? t({
                      hi: `${usage.used}/${usage.limit} आज · ${usage.remaining} शेष`,
                      en: `${usage.used}/${usage.limit} today · ${usage.remaining} left`,
                    })
                  : usageError
                    ? t({ hi: 'Limit लोड नहीं हुई', en: 'Quota unavailable' })
                    : t({ hi: 'Limit जाँच रहे हैं...', en: 'Loading quota...' })}
              </span>
            </div>
            {usage && (
              <div className="mt-1.5 h-1 w-36 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    quotaPct >= 90 ? 'bg-amber-400' : 'bg-blue-500'
                  }`}
                  style={{ width: `${quotaPct}%` }}
                />
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => void loadUsage()}
            aria-label={t({ hi: 'लिमिट रिफ्रेश करें', en: 'Refresh quota' })}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Heading + Honest Capability Disclosure */}
      <section className="rounded-2xl border border-slate-800 bg-[#0f1624] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="max-w-3xl">
            <div className="text-xs font-mono text-blue-400 uppercase tracking-wider">
              {t({
                hi: 'Module 2 of 5 · Create · Live Studio',
                en: 'Module 2 of 5 · Create · Live Studio',
              })}
            </div>
            <h1 className="mt-1 text-xl sm:text-2xl font-bold text-slate-50">
              {t({
                hi: 'AI Poster & Logo Maker',
                en: 'AI Poster & Logo Maker',
              })}
            </h1>
            <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">
              {t({
                hi: 'Gemini AI से हिंदी व English डिज़ाइन कॉपी, कलर पैलेट और ओरिजिनल वेक्टर SVG लोगो बनाएँ। हाई-रिज़ॉल्यूशन कैनवास में इमेज अपलोड करें, PNG/SVG डाउनलोड करें और My Projects में सेव करें।',
                en: 'Generate Hindi & English copy, color palettes, and original vector SVG logos with Gemini AI. Upload your own image, export high-res PNG/SVG, and save directly to My Projects.',
              })}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 shrink-0">
            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t({ hi: 'सुरक्षित Gemini प्रॉक्सी', en: 'Secure Gemini Proxy' })}</span>
          </span>
        </div>

        <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-3.5 flex items-start gap-2.5 text-xs sm:text-sm text-amber-100/90 leading-relaxed">
          <Info className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" aria-hidden="true" />
          <div>
            <strong>{t({ hi: 'वास्तविक क्षमता व सीमाएँ:', en: 'Actual Capabilities & Limits:' })}</strong>{' '}
            {t({
              hi: 'टेक्स्ट कॉपी, कलर पैलेट, लेआउट और वेक्टर SVG लोगो अभी वास्तविक रूप से Gemini AI से जनरेट होते हैं (निःशुल्क दैनिक सीमा के साथ)। फोटो-रियलिस्टिक AI रास्टर इमेज जनरेशन (Paid API Key मॉडल) अभी आपकी नीति के अनुसार चालू नहीं है — इसलिए अपनी बैकग्राउंड या प्रोडक्ट फोटो सीधे अपलोड करें।',
              en: 'Copy, color palettes, layouts, and geometric vector SVG logos are generated live with Gemini AI (within your free daily limit). Photorealistic AI raster image generation requires a billing-enabled API key and is not enabled yet — upload your own background or product photo anytime.',
            })}
          </div>
        </div>
      </section>

      {/* 6 Design Format Selector Strip */}
      <div
        role="tablist"
        aria-label="Design Formats"
        className="flex items-center gap-2 overflow-x-auto pb-1"
      >
        {DESIGN_FORMATS.map((fmt) => {
          const active = fmt.id === formatId;
          return (
            <button
              key={fmt.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleFormatChange(fmt.id)}
              className={`min-h-[48px] px-3.5 py-2 rounded-xl border text-left whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'border-blue-500 bg-blue-600/20 text-white'
                  : 'border-slate-800 bg-[#0f1624] text-slate-300 hover:border-slate-600'
              }`}
            >
              <div className="text-xs sm:text-sm font-semibold leading-tight">
                {t(fmt.name)}
              </div>
              <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                {fmt.width}×{fmt.height} · {fmt.aspectLabel}
              </div>
            </button>
          );
        })}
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

      {/* Main Split Studio Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Live Canvas Preview Column (shown first on mobile? Keep preview visible cleanly) */}
        <section className="lg:col-span-6 lg:order-2 rounded-2xl border border-slate-800 bg-[#0f1624] p-4 sm:p-5 space-y-4 lg:sticky lg:top-20">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-100">
                {t(formatSpec.name)}
              </h2>
              <div className="text-xs font-mono text-slate-400 tabular-nums">
                {formatSpec.width} × {formatSpec.height} px · {formatSpec.aspectLabel}
              </div>
            </div>
            {formatId === 'logo' && (
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={transparentLogoBg}
                  onChange={(e) => setTransparentLogoBg(e.target.checked)}
                  className="accent-blue-600 w-4 h-4 rounded"
                />
                <span>{t({ hi: 'पारदर्शी बैकग्राउंड', en: 'Transparent BG' })}</span>
              </label>
            )}
          </div>

          {/* Responsive Canvas Stage */}
          <div
            className="w-full rounded-xl border border-slate-800 p-3 flex items-center justify-center overflow-hidden"
            style={{
              backgroundImage:
                formatId === 'logo' && transparentLogoBg
                  ? 'linear-gradient(45deg, #1e293b 25%, transparent 25%), linear-gradient(-45deg, #1e293b 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1e293b 75%), linear-gradient(-45deg, transparent 75%, #1e293b 75%)'
                  : undefined,
              backgroundSize: '20px 20px',
              backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
              backgroundColor: '#060911',
            }}
          >
            <canvas
              ref={canvasRef}
              className="max-w-full max-h-[480px] w-auto h-auto rounded-lg shadow-2xl"
              aria-label={`${formatSpec.name.en} live preview`}
            />
          </div>

          {/* Primary Export & Save Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold whitespace-nowrap cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t({ hi: 'PNG डाउनलोड', en: 'Download PNG' })}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleSaveToProjects()}
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-slate-700 bg-[#151e30] hover:border-blue-500 disabled:opacity-60 text-slate-100 text-sm font-semibold whitespace-nowrap cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <FolderPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>
                {saving
                  ? t({ hi: 'सेव हो रहा है...', en: 'Saving...' })
                  : t({ hi: 'My Projects में Save', en: 'Save to Projects' })}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleDownloadSvg}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-xl border border-slate-800 bg-[#0b111d] hover:border-slate-600 text-slate-300 hover:text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              {t({
                hi: 'वेक्टर लोगो मार्क SVG डाउनलोड करें',
                en: 'Download Vector Logo Mark (SVG)',
              })}
            </span>
          </button>

          {/* AI Notes & Hashtags */}
          {(designNotes || hashtags.length > 0 || svgFallbackNotice) && (
            <div className="pt-3 border-t border-slate-800 space-y-2.5 text-xs">
              {designNotes && (
                <p className="text-slate-400 leading-relaxed">{designNotes}</p>
              )}
              {svgFallbackNotice && (
                <p className="text-amber-300">
                  {t({
                    hi: 'सुरक्षा जाँच के कारण वेक्टर मार्क को साफ़ ज्यामितीय मोनोग्राम से बदला गया।',
                    en: 'Vector mark used a clean geometric monogram fallback after safety sanitization.',
                  })}
                </p>
              )}
              {hashtags.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#0b111d] border border-slate-800 p-2.5">
                  <span className="text-blue-300 break-words flex-1 min-w-0">
                    {hashtags.join(' ')}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyHashtags}
                    className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-md border border-slate-700 text-slate-200 hover:text-white shrink-0 cursor-pointer"
                  >
                    <ClipboardCopy className="w-3 h-3" aria-hidden="true" />
                    <span>Copy</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Controls Column */}
        <section className="lg:col-span-6 lg:order-1 space-y-4">
          {/* 1. Gemini AI Brief Generator */}
          <div className="rounded-2xl border border-slate-800 bg-[#0f1624] p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm sm:text-base font-bold text-slate-100 inline-flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-400 shrink-0" aria-hidden="true" />
                <span>
                  {t({
                    hi: '1. Gemini AI से डिज़ाइन बनाएँ',
                    en: '1. Generate with Gemini AI',
                  })}
                </span>
              </h2>
              <div className="inline-flex rounded-lg border border-slate-700 bg-[#0b111d] p-0.5">
                <button
                  type="button"
                  onClick={() => setCopyLang('hi')}
                  className={`min-h-[30px] px-2.5 rounded-md text-xs font-semibold cursor-pointer ${
                    copyLang === 'hi' ? 'bg-blue-600 text-white' : 'text-slate-400'
                  }`}
                >
                  हिंदी
                </button>
                <button
                  type="button"
                  onClick={() => setCopyLang('en')}
                  className={`min-h-[30px] px-2.5 rounded-md text-xs font-semibold cursor-pointer ${
                    copyLang === 'en' ? 'bg-blue-600 text-white' : 'text-slate-400'
                  }`}
                >
                  EN
                </button>
              </div>
            </div>

            <textarea
              rows={3}
              value={aiPrompt}
              onChange={(e) => {
                setAiPrompt(e.target.value);
                if (genError) setGenError(null);
              }}
              placeholder={t({
                hi: 'उदाहरण: मेरी मोबाइल दुकान के लिए दिवाली 20% ऑफ़र का आकर्षक पोस्टर, नीला और सुनहरा थीम...',
                en: 'Example: Modern tech brand logo for RUDRA Studio with bold blue and purple feel...',
              })}
              className="w-full rounded-xl border border-slate-700 bg-[#0b111d] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none resize-y"
            />

            {genError && (
              <StatusAlert
                variant={genError.isCopyrightBlocked ? 'warning' : 'error'}
                message={
                  genError.hint
                    ? `${genError.message} ${genError.hint}`
                    : genError.message
                }
              />
            )}

            <button
              type="button"
              onClick={() => void handleGenerateWithAI()}
              disabled={generating || (usage ? usage.remaining <= 0 : false)}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {generating ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>
                {generating
                  ? t({ hi: 'Gemini डिज़ाइन बना रहा है...', en: 'Generating with Gemini...' })
                  : t({ hi: 'AI से कॉपी, पैलेट व SVG लोगो बनाएँ', en: 'Generate Copy, Palette & SVG Logo' })}
              </span>
            </button>
          </div>

          {/* 2. Editable Hindi / English Text Fields */}
          <div className="rounded-2xl border border-slate-800 bg-[#0f1624] p-4 sm:p-5 space-y-3">
            <h2 className="text-sm sm:text-base font-bold text-slate-100">
              {t({
                hi: '2. टेक्स्ट एडिट करें (Hindi / English)',
                en: '2. Edit Text (Hindi / English)',
              })}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  {t({ hi: 'ब्रांड / दुकान का नाम', en: 'Brand / Shop Name' })}
                </label>
                <input
                  type="text"
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#0b111d] px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  {t({ hi: 'ऑफ़र / बैज टेक्स्ट', en: 'Offer / Badge Text' })}
                </label>
                <input
                  type="text"
                  value={badgeText}
                  onChange={(e) => setBadgeText(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#0b111d] px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                {t({ hi: 'मुख्य हेडलाइन', en: 'Main Headline' })}
              </label>
              <input
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#0b111d] px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                {t({ hi: 'सबहेडलाइन / टैगलाइन', en: 'Subheadline / Tagline' })}
              </label>
              <textarea
                rows={2}
                value={subheadline}
                onChange={(e) => setSubheadline(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#0b111d] px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none resize-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  {t({ hi: 'CTA बटन टेक्स्ट', en: 'CTA Button Text' })}
                </label>
                <input
                  type="text"
                  value={ctaText}
                  onChange={(e) => setCtaText(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#0b111d] px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  {t({ hi: 'संपर्क / वेबसाइट (वैकल्पिक)', en: 'Contact / Website (optional)' })}
                </label>
                <input
                  type="text"
                  value={contactLine}
                  onChange={(e) => setContactLine(e.target.value)}
                  placeholder="example.com · @handle"
                  className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#0b111d] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* 3. Real Image Upload & Blending */}
          <div className="rounded-2xl border border-slate-800 bg-[#0f1624] p-4 sm:p-5 space-y-3">
            <h2 className="text-sm sm:text-base font-bold text-slate-100 inline-flex items-center gap-2">
              <ImagePlus className="w-4 h-4 text-blue-400 shrink-0" aria-hidden="true" />
              <span>
                {t({
                  hi: '3. इमेज अपलोड करें (PNG / JPG / WebP)',
                  en: '3. Upload Image (PNG / JPG / WebP)',
                })}
              </span>
            </h2>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => handleImageUpload(e.target.files?.[0])}
              className="hidden"
              id="poster-image-upload"
            />

            <div className="flex flex-wrap items-center gap-2.5">
              <label
                htmlFor="poster-image-upload"
                className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl border border-slate-700 bg-[#151e30] hover:border-blue-500 text-slate-100 text-xs sm:text-sm font-semibold cursor-pointer"
              >
                <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {uploadedImageUrl
                    ? t({ hi: 'इमेज बदलें', en: 'Replace Image' })
                    : t({ hi: 'फ़ोटो चुनें (Max 8 MB)', en: 'Choose Photo (Max 8 MB)' })}
                </span>
              </label>

              {uploadedImageUrl && (
                <button
                  type="button"
                  onClick={removeUploadedImage}
                  className="inline-flex items-center gap-1.5 min-h-[42px] px-3 py-2 rounded-xl border border-red-900/60 bg-red-950/30 hover:bg-red-900/40 text-red-300 text-xs font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{t({ hi: 'हटाएँ', en: 'Remove' })}</span>
                </button>
              )}
            </div>

            {uploadError && <StatusAlert variant="error" message={uploadError} />}

            {uploadedImageUrl && (
              <div className="space-y-3 pt-2 border-t border-slate-800/80 text-xs">
                <div className="text-slate-400 truncate">{uploadedImageName}</div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setUploadedImageMode('background')}
                    className={`min-h-[34px] px-3 py-1 rounded-lg border font-medium cursor-pointer ${
                      uploadedImageMode === 'background'
                        ? 'border-blue-500 bg-blue-600/20 text-white'
                        : 'border-slate-700 bg-[#0b111d] text-slate-400'
                    }`}
                  >
                    {t({ hi: 'Background रूप में', en: 'As Background' })}
                  </button>
                  <button
                    type="button"
                    onClick={() => setUploadedImageMode('badge')}
                    className={`min-h-[34px] px-3 py-1 rounded-lg border font-medium cursor-pointer ${
                      uploadedImageMode === 'badge'
                        ? 'border-blue-500 bg-blue-600/20 text-white'
                        : 'border-slate-700 bg-[#0b111d] text-slate-400'
                    }`}
                  >
                    {t({ hi: 'Product फ़्रेम में', en: 'As Product Frame' })}
                  </button>
                </div>

                {uploadedImageMode === 'background' && (
                  <label className="block space-y-1">
                    <div className="flex items-center justify-between text-slate-400">
                      <span>{t({ hi: 'डार्क ओवरले (पठनीयता)', en: 'Dark Overlay Opacity' })}</span>
                      <span className="font-mono tabular-nums">
                        {Math.round(imageOverlayOpacity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.15}
                      max={0.85}
                      step={0.05}
                      value={imageOverlayOpacity}
                      onChange={(e) => setImageOverlayOpacity(Number(e.target.value))}
                      className="w-full accent-blue-500"
                    />
                  </label>
                )}
              </div>
            )}
          </div>

          {/* 4. Layout, Motif & Color Palette */}
          <div className="rounded-2xl border border-slate-800 bg-[#0f1624] p-4 sm:p-5 space-y-4">
            <h2 className="text-sm sm:text-base font-bold text-slate-100 inline-flex items-center gap-2">
              <Palette className="w-4 h-4 text-blue-400 shrink-0" aria-hidden="true" />
              <span>
                {t({
                  hi: '4. लेआउट और रंग थीम',
                  en: '4. Layout & Color Theme',
                })}
              </span>
            </h2>

            <div className="space-y-1.5">
              <div className="text-xs text-slate-400">
                {t({ hi: 'लेआउट स्टाइल', en: 'Layout Style' })}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {LAYOUT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLayoutStyle(opt.id)}
                    className={`min-h-[34px] px-3 py-1 rounded-lg border text-xs font-medium cursor-pointer ${
                      layoutStyle === opt.id
                        ? 'border-blue-500 bg-blue-600/20 text-white'
                        : 'border-slate-800 bg-[#0b111d] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs text-slate-400">
                {t({ hi: 'बैकग्राउंड मोटिफ', en: 'Decorative Motif' })}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {MOTIF_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMotif(opt.id)}
                    className={`min-h-[34px] px-3 py-1 rounded-lg border text-xs font-medium cursor-pointer ${
                      motif === opt.id
                        ? 'border-blue-500 bg-blue-600/20 text-white'
                        : 'border-slate-800 bg-[#0b111d] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs text-slate-400">
                {t({ hi: 'कलर पैलेट प्रीसेट', en: 'Color Palette Presets' })}
              </div>
              <div className="flex flex-wrap gap-2">
                {PALETTE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setPalette(preset.palette)}
                    className="inline-flex items-center gap-2 min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-800 bg-[#0b111d] hover:border-slate-500 text-xs text-slate-200 cursor-pointer"
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-white/20 shrink-0"
                      style={{
                        background: `linear-gradient(135deg, ${preset.palette.primary}, ${preset.palette.accent})`,
                      }}
                    />
                    <span>{t(preset.label)}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0b111d] px-3 py-2 text-xs text-slate-300 cursor-pointer">
                <span>{t({ hi: 'Primary रंग', en: 'Primary' })}</span>
                <input
                  type="color"
                  value={palette.primary}
                  onChange={(e) => setPalette((p) => ({ ...p, primary: e.target.value }))}
                  className="w-8 h-7 rounded bg-transparent border-0 cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0b111d] px-3 py-2 text-xs text-slate-300 cursor-pointer">
                <span>{t({ hi: 'Accent रंग', en: 'Accent' })}</span>
                <input
                  type="color"
                  value={palette.accent}
                  onChange={(e) => setPalette((p) => ({ ...p, accent: e.target.value }))}
                  className="w-8 h-7 rounded bg-transparent border-0 cursor-pointer"
                />
              </label>
            </div>
          </div>
        </section>
      </div>

      {/* Guarded Real AI Image Generation Panel (Server default: ENABLE_AI_IMAGE_GEN=false) */}
      <AiImageGenPanel
        userUid={userUid}
        onApplyImageToCanvas={(imageUrl, label) => {
          if (uploadedObjectUrlRef.current) {
            URL.revokeObjectURL(uploadedObjectUrlRef.current);
            uploadedObjectUrlRef.current = null;
          }
          setUploadedImageUrl(imageUrl);
          setUploadedImageName(label);
          setUploadedImageMode('background');
          setStatusNotice({
            type: 'ok',
            text: t({
              hi: 'जेनरेट की गई इमेज Poster Canvas के Background में लगा दी गई है।',
              en: 'Applied generated image as the Poster Canvas background.',
            }),
          });
        }}
        onProjectSaved={onProjectSaved}
        onSyncError={onSyncError}
      />
    </div>
  );
}
