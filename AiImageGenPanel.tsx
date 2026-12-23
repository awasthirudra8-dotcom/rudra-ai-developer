import { useCallback, useEffect, useState } from 'react';
import {
  Download,
  FolderPlus,
  Image as ImageIcon,
  Loader2,
  Lock,
  Power,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { auth } from '../firebase';
import { useLanguage } from '../i18n/LanguageContext';
import type { SavedProject } from '../types';
import {
  fetchImageGenStatus,
  generateRealAiImage,
  RudraApiError,
  type GenerateAiImageRequest,
  type ImageGenStatusInfo,
} from '../utils/api';
import { upsertFirestoreUserProjectResult } from '../utils/firestoreProjects';
import { createUserProject } from '../utils/projectStorage';
import StatusAlert from './StatusAlert';

type AiImageGenPanelProps = {
  userUid: string;
  onApplyImageToCanvas: (imageUrl: string, label: string) => void;
  onProjectSaved: (updated: SavedProject[]) => void;
  onSyncError: (errMsg: string) => void;
};

const CATEGORIES: Array<{
  id: GenerateAiImageRequest['category'];
  hi: string;
  en: string;
  defaultRatio: GenerateAiImageRequest['aspectRatio'];
}> = [
  { id: 'text-to-image', hi: 'Text-to-Image', en: 'Text-to-Image', defaultRatio: '1:1' },
  { id: 'business-promo', hi: 'Business Promo', en: 'Business Promo', defaultRatio: '4:5' },
  { id: 'poster-background', hi: 'Poster Background', en: 'Poster Background', defaultRatio: '4:5' },
  { id: 'youtube-thumbnail', hi: 'YouTube Thumbnail', en: 'YouTube Thumbnail', defaultRatio: '16:9' },
  { id: 'instagram-creative', hi: 'Instagram Creative', en: 'Instagram Creative', defaultRatio: '4:5' },
  { id: 'festival-offer', hi: 'Festival & Offer', en: 'Festival & Offer', defaultRatio: '1:1' },
];

const ASPECT_RATIOS: GenerateAiImageRequest['aspectRatio'][] = ['1:1', '4:5', '16:9', '9:16'];

export default function AiImageGenPanel({
  userUid,
  onApplyImageToCanvas,
  onProjectSaved,
  onSyncError,
}: AiImageGenPanelProps) {
  const { t } = useLanguage();

  // Explicit UI toggle (OFF by default — mirrors server-side ENABLE_AI_IMAGE_GEN=false)
  const [uiEnabled, setUiEnabled] = useState(false);

  const [status, setStatus] = useState<ImageGenStatusInfo | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState('');

  const [category, setCategory] =
    useState<GenerateAiImageRequest['category']>('poster-background');
  const [aspectRatio, setAspectRatio] =
    useState<GenerateAiImageRequest['aspectRatio']>('1:1');
  const [model, setModel] =
    useState<GenerateAiImageRequest['model']>('gemini-3.1-flash-lite-image');
  const [imageSize, setImageSize] = useState<'1K' | '2K' | '4K'>('1K');
  const [prompt, setPrompt] = useState('');

  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [generated, setGenerated] = useState<{
    dataUrl: string;
    mimeType: string;
    model: string;
    aspectRatio: string;
    prompt: string;
  } | null>(null);
  const [errorState, setErrorState] = useState<{
    message: string;
    hint?: string;
    variant: 'warning' | 'error';
  } | null>(null);
  const [notice, setNotice] = useState('');

  const loadStatus = useCallback(async () => {
    if (!auth.currentUser) return;
    setStatusLoading(true);
    setStatusError('');
    try {
      const info = await fetchImageGenStatus();
      setStatus(info);
      if (info.defaultModel) {
        setModel(info.defaultModel);
      }
    } catch (err) {
      setStatusError(
        err instanceof Error
          ? err.message
          : t({
              hi: 'AI Image सर्वर स्थिति लोड नहीं हो सकी।',
              en: 'Could not load AI image server status.',
            })
      );
    } finally {
      setStatusLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus, userUid]);

  const serverAvailable = Boolean(status?.available);
  const canAttemptGenerate = uiEnabled && serverAvailable && !generating;

  function handleCategoryChange(nextId: GenerateAiImageRequest['category']) {
    setCategory(nextId);
    const spec = CATEGORIES.find((c) => c.id === nextId);
    if (spec) setAspectRatio(spec.defaultRatio);
  }

  async function handleGenerateImage() {
    setErrorState(null);
    setNotice('');

    if (!uiEnabled) {
      setErrorState({
        variant: 'warning',
        message: t({
          hi: 'AI Image Generation विकल्प अभी बंद (OFF) है। पहले ऊपर Enable स्विच चालू करें।',
          en: 'AI Image Generation toggle is currently OFF. Turn it on above first.',
        }),
      });
      return;
    }

    if (!status?.enabled) {
      setErrorState({
        variant: 'warning',
        message: t({
          hi: 'सर्वर पर ENABLE_AI_IMAGE_GEN अभी बंद (false) है। आपकी अनुमति के बिना कोई Paid API कॉल नहीं की जाती।',
          en: 'ENABLE_AI_IMAGE_GEN is disabled (false) on the server. No paid API call is made without your approval.',
        }),
        hint: t({
          hi: 'भविष्य में चालू करने पर Server Secrets में billing-enabled GEMINI_API_KEY और ENABLE_AI_IMAGE_GEN=true सेट करें।',
          en: 'To activate later, set a billing-enabled GEMINI_API_KEY and ENABLE_AI_IMAGE_GEN=true in server secrets.',
        }),
      });
      return;
    }

    if (!status.apiKeyConfigured) {
      setErrorState({
        variant: 'error',
        message: t({
          hi: 'सर्वर के Settings > Secrets में GEMINI_API_KEY उपलब्ध नहीं है। वास्तविक AI इमेज के लिए Paid API Key आवश्यक है।',
          en: 'GEMINI_API_KEY is not configured in server Settings > Secrets. A paid API key is required for real image generation.',
        }),
      });
      return;
    }

    if (!prompt.trim()) {
      setErrorState({
        variant: 'warning',
        message: t({
          hi: 'कृपया हिंदी या English में अपनी इमेज का स्पष्ट विवरण लिखें।',
          en: 'Please enter a clear prompt describing the image you want.',
        }),
      });
      return;
    }

    setGenerating(true);
    try {
      const result = await generateRealAiImage({
        prompt: prompt.trim(),
        category,
        aspectRatio,
        model,
        ...(model === 'gemini-nano-banana-3' ? { imageSize } : {}),
      });
      setGenerated({
        dataUrl: result.imageDataUrl,
        mimeType: result.mimeType,
        model: result.model,
        aspectRatio: result.aspectRatio,
        prompt: prompt.trim(),
      });
      setStatus(result.imageGen);
      setNotice(
        t({
          hi: 'वास्तविक Gemini AI इमेज तैयार हो गई।',
          en: 'Real Gemini AI image generated successfully.',
        })
      );
    } catch (err) {
      if (err instanceof RudraApiError) {
        const isGuard =
          err.code === 'IMAGE_GEN_DISABLED' ||
          err.code === 'PAID_KEY_REQUIRED' ||
          err.code === 'API_KEY_MISSING';
        setErrorState({
          variant: isGuard ? 'warning' : 'error',
          message: err.message,
          hint: err.hint,
        });
      } else {
        setErrorState({
          variant: 'error',
          message:
            err instanceof Error
              ? err.message
              : t({
                  hi: 'इमेज जनरेट करने में त्रुटि आई।',
                  en: 'Failed to generate image.',
                }),
        });
      }
      void loadStatus();
    } finally {
      setGenerating(false);
    }
  }

  function handleDownloadPng() {
    if (!generated) return;
    setErrorState(null);
    try {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 1024;
        canvas.height = img.naturalHeight || 1024;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setErrorState({
            variant: 'error',
            message: t({ hi: 'PNG डाउनलोड तैयार नहीं हो सका।', en: 'Could not prepare PNG export.' }),
          });
          return;
        }
        ctx.drawImage(img, 0, 0);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              setErrorState({
                variant: 'error',
                message: t({ hi: 'PNG फ़ाइल बनाने में त्रुटि आई।', en: 'Failed to create PNG blob.' }),
              });
              return;
            }
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `rudra-ai-image-${category}-${Date.now()}.png`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
            setNotice(t({ hi: 'हाई-रिज़ॉल्यूशन PNG डाउनलोड हो गया।', en: 'Downloaded high-res PNG.' }));
          },
          'image/png',
          1
        );
      };
      img.onerror = () => {
        setErrorState({
          variant: 'error',
          message: t({ hi: 'इमेज लोड नहीं हो सकी, डाउनलोड विफल रहा।', en: 'Image failed to load for download.' }),
        });
      };
      img.src = generated.dataUrl;
    } catch (err) {
      setErrorState({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Download error',
      });
    }
  }

  async function handleSaveToProjects() {
    if (!generated) return;
    if (!userUid || !auth.currentUser || auth.currentUser.uid !== userUid) {
      setErrorState({
        variant: 'error',
        message: t({
          hi: 'My Projects में सेव करने के लिए कृपया फिर से Login करें।',
          en: 'Please log in again to save to My Projects.',
        }),
      });
      return;
    }

    setSaving(true);
    setErrorState(null);
    setNotice('');
    try {
      // Compress to JPEG for Firestore 500 KB document limit
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Preview load error'));
        el.src = generated.dataUrl;
      });

      const attempts = [
        { maxEdge: 960, quality: 0.8 },
        { maxEdge: 720, quality: 0.6 },
        { maxEdge: 560, quality: 0.48 },
      ];
      let compactUrl = '';
      for (const a of attempts) {
        const scale = Math.min(1, a.maxEdge / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        const ctx = c.getContext('2d');
        if (ctx) ctx.drawImage(img, 0, 0, c.width, c.height);
        compactUrl = c.toDataURL('image/jpeg', a.quality);
        if (compactUrl.length <= 380_000) break;
      }

      const safeTitle = `AI Image · ${generated.prompt.slice(0, 48)}`;
      const esc = (s: string) => s.replace(/[<>&"']/g, '');
      const htmlAnswer = `\`\`\`html
<!doctype html>
<html lang="hi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(safeTitle)} — RUDRA AI</title>
  <style>body{margin:0;min-height:100vh;background:#090d16;color:#f1f5f9;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;padding:24px;}.card{max-width:860px;width:100%;background:#0f1624;border:1px solid #1e293b;border-radius:16px;padding:24px;}img{max-width:100%;height:auto;border-radius:12px;display:block;margin:0 auto;}</style>
</head>
<body>
  <main class="card">
    <h1 style="margin:0 0 12px;font-size:18px;">${esc(safeTitle)}</h1>
    <img src="${compactUrl}" alt="${esc(safeTitle)}" />
    <p style="margin:12px 0 0;font-size:13px;color:#94a3b8;">Model: ${esc(generated.model)} · Ratio: ${esc(generated.aspectRatio)}</p>
  </main>
</body>
</html>
\`\`\``;

      const { project, projects: updatedLocal } = createUserProject(userUid, {
        title: safeTitle,
        prompt: generated.prompt,
        answer: htmlAnswer,
        feature: 'AI Image Generator',
      });
      onProjectSaved(updatedLocal);

      const res = await upsertFirestoreUserProjectResult(userUid, project, true);
      if (res.ok) {
        setNotice(
          t({
            hi: 'इमेज My Projects और Cloud Firestore में सुरक्षित सेव हो गई।',
            en: 'Image saved to My Projects and Cloud Firestore.',
          })
        );
      } else {
        const msg = res.error || 'Cloud Sync Error';
        onSyncError(`Cloud से इमेज सेव करने में समस्या: ${msg}`);
        setErrorState({
          variant: 'error',
          message: t({
            hi: `स्थानीय रूप से सेव हुई, लेकिन Cloud सिंक में त्रुटि: ${msg}`,
            en: `Saved locally, but cloud sync failed: ${msg}`,
          }),
        });
      }
    } catch (err) {
      setErrorState({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Save error',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      aria-labelledby="ai-image-gen-heading"
      className="rounded-2xl border border-slate-800 bg-[#0f1624] p-4 sm:p-6 space-y-4"
    >
      {/* Header + Explicit Enable / Disable Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="max-w-2xl min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span className="text-indigo-400 uppercase tracking-wider">
              Guarded Text-to-Image
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            {status?.available ? (
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t({ hi: 'Server Ready', en: 'Server Ready' })}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-amber-300">
                <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {status?.enabled === false
                    ? t({ hi: 'Server Gate OFF (सुरक्षित मोड)', en: 'Server Gate OFF (Safe Mode)' })
                    : status && !status.apiKeyConfigured
                      ? t({ hi: 'Paid API Key नहीं है', en: 'API Key Missing' })
                      : t({ hi: 'स्थिति जाँच रहे हैं', en: 'Checking status' })}
                </span>
              </span>
            )}
          </div>
          <h2
            id="ai-image-gen-heading"
            className="mt-1 text-base sm:text-lg font-bold text-slate-50 inline-flex items-center gap-2"
          >
            <ImageIcon className="w-4 h-4 text-blue-400 shrink-0" aria-hidden="true" />
            <span>
              {t({
                hi: 'वास्तविक AI Image Generation (Guarded Integration)',
                en: 'Real AI Image Generation (Guarded Integration)',
              })}
            </span>
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-slate-400 leading-relaxed">
            {t({
              hi: 'यह आधिकारिक Gemini Image मॉडल्स से जुड़ा है, लेकिन अभी सुरक्षा कारणों से default OFF है। कोई नकली इमेज या बिना अनुमति Paid API कॉल नहीं की जाती।',
              en: 'Connected to official Gemini image models, defaulting to OFF for safety. No fake images or unauthorized paid API calls are ever made.',
            })}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            role="switch"
            aria-checked={uiEnabled}
            onClick={() => {
              setUiEnabled((v) => !v);
              setErrorState(null);
            }}
            className={`inline-flex items-center gap-2 min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              uiEnabled
                ? 'border-blue-500 bg-blue-600/20 text-blue-100'
                : 'border-slate-700 bg-[#151e30] text-slate-300 hover:border-slate-500'
            }`}
          >
            <Power className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              {uiEnabled
                ? t({ hi: 'UI मोड: ON', en: 'UI Mode: ON' })
                : t({ hi: 'UI मोड: OFF', en: 'UI Mode: OFF' })}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void loadStatus()}
            disabled={statusLoading}
            aria-label={t({ hi: 'स्थिति रिफ्रेश करें', en: 'Refresh status' })}
            className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-xl border border-slate-700 bg-[#151e30] text-slate-300 hover:text-white cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${statusLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      {/* Separate Free vs Paid Usage Limits + Server Guard Notice */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-3">
          <div className="text-slate-400">
            {t({ hi: 'Free Image Limit (अलग)', en: 'Free Image Limit (Separate)' })}
          </div>
          <div className="mt-1 text-base font-bold text-slate-100 font-mono tabular-nums">
            {status ? `${status.used} / ${status.freeDailyLimit}` : '0 / 3'}
            <span className="ml-1.5 text-[11px] font-normal text-slate-400">
              {t({ hi: 'आज', en: 'today' })}
            </span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-3">
          <div className="text-slate-400">
            {t({ hi: 'Paid Tier Limit (योजना)', en: 'Paid Tier Limit (Planned)' })}
          </div>
          <div className="mt-1 text-base font-bold text-slate-300 font-mono tabular-nums">
            {status ? `${status.paidDailyLimit}` : '50'}
            <span className="ml-1.5 text-[11px] font-normal text-slate-500">
              {t({ hi: '/ दिन (निष्क्रिय)', en: '/ day (inactive)' })}
            </span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-3">
          <div className="text-slate-400">
            {t({ hi: 'आधिकारिक Model ID', en: 'Official Model ID' })}
          </div>
          <div className="mt-1 text-xs font-mono font-semibold text-blue-300 truncate">
            {model}
          </div>
        </div>
      </div>

      {statusError && <StatusAlert variant="error" message={statusError} />}

      {!serverAvailable && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-3.5 flex items-start gap-2.5 text-xs sm:text-sm text-amber-100/90 leading-relaxed">
          <ShieldAlert className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" aria-hidden="true" />
          <div>
            <strong>
              {t({
                hi: 'अभी वास्तविक AI Image Generation बंद है:',
                en: 'Real AI Image Generation is currently disabled:',
              })}
            </strong>{' '}
            {status?.enabled === false
              ? t({
                  hi: 'सर्वर env में ENABLE_AI_IMAGE_GEN=false है (सुरक्षित डिफ़ॉल्ट)। कोई Paid API कॉल या बिलिंग चालू नहीं है। इसे भविष्य में चालू करने के लिए Server Secrets में billing-enabled GEMINI_API_KEY और ENABLE_AI_IMAGE_GEN=true सेट करें।',
                  en: 'ENABLE_AI_IMAGE_GEN=false is active on the server (safe default). Zero paid API calls or billing are active. To enable later, configure a billing-enabled GEMINI_API_KEY and ENABLE_AI_IMAGE_GEN=true in server secrets.',
                })
              : t({
                  hi: 'सर्वर पर GEMINI_API_KEY (Paid) उपलब्ध नहीं है। Settings > Secrets में API Key जोड़ने पर ही इमेज जनरेशन चलेगा।',
                  en: 'A paid GEMINI_API_KEY is missing in server Settings > Secrets. Add it on the server to enable image generation.',
                })}
          </div>
        </div>
      )}

      {/* Controls */}
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleCategoryChange(cat.id)}
              className={`min-h-[34px] px-3 py-1 rounded-lg border text-xs font-medium whitespace-nowrap cursor-pointer ${
                category === cat.id
                  ? 'border-blue-500 bg-blue-600/20 text-white'
                  : 'border-slate-800 bg-[#0b111d] text-slate-400 hover:text-slate-200'
              }`}
            >
              {t({ hi: cat.hi, en: cat.en })}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block space-y-1">
            <span className="text-xs text-slate-400">
              {t({ hi: 'Aspect Ratio', en: 'Aspect Ratio' })}
            </span>
            <select
              value={aspectRatio}
              onChange={(e) =>
                setAspectRatio(e.target.value as GenerateAiImageRequest['aspectRatio'])
              }
              className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#0b111d] px-3 text-xs sm:text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
            >
              {ASPECT_RATIOS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-xs text-slate-400">
              {t({ hi: 'Gemini Image Model', en: 'Gemini Image Model' })}
            </span>
            <select
              value={model}
              onChange={(e) =>
                setModel(e.target.value as GenerateAiImageRequest['model'])
              }
              className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#0b111d] px-3 text-xs font-mono text-slate-100 focus:border-blue-500 focus:outline-none"
            >
              <option value="gemini-3.1-flash-lite-image">
                gemini-3.1-flash-lite-image (Default)
              </option>
              <option value="gemini-nano-banana-3">
                gemini-nano-banana-3 (1K / 2K / 4K)
              </option>
            </select>
          </label>

          {model === 'gemini-nano-banana-3' ? (
            <label className="block space-y-1">
              <span className="text-xs text-slate-400">
                {t({ hi: 'Resolution', en: 'Resolution' })}
              </span>
              <select
                value={imageSize}
                onChange={(e) => setImageSize(e.target.value as '1K' | '2K' | '4K')}
                className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#0b111d] px-3 text-xs font-mono text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                <option value="1K">1K</option>
                <option value="2K">2K</option>
                <option value="4K">4K</option>
              </select>
            </label>
          ) : (
            <div className="rounded-xl border border-slate-800 bg-[#0b111d] px-3 py-2 flex flex-col justify-center text-xs text-slate-400">
              <span>{t({ hi: 'Resolution', en: 'Resolution' })}</span>
              <span className="font-mono text-slate-200 mt-0.5">Auto High-Res</span>
            </div>
          )}
        </div>

        <textarea
          rows={3}
          value={prompt}
          onChange={(e) => {
            setPrompt(e.target.value);
            if (errorState) setErrorState(null);
          }}
          placeholder={t({
            hi: 'हिंदी या English में लिखें: जैसे "आधुनिक इलेक्ट्रॉनिक्स दुकान के लिए नीली और सुनहरी रोशनी वाला दिवाली ऑफ़र बैकग्राउंड, साफ़ जगह टेक्स्ट के लिए"',
            en: 'Describe your image in Hindi or English: e.g., "Modern blue and gold festive background for a tech promotion poster with clean space for text"',
          })}
          className="w-full rounded-xl border border-slate-700 bg-[#0b111d] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none resize-y"
        />

        {errorState && (
          <StatusAlert
            variant={errorState.variant}
            message={
              errorState.hint
                ? `${errorState.message} ${errorState.hint}`
                : errorState.message
            }
          />
        )}

        {notice && <StatusAlert variant="success" message={notice} />}

        <button
          type="button"
          onClick={() => void handleGenerateImage()}
          disabled={generating || !uiEnabled || !serverAvailable}
          className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-400 disabled:border disabled:border-slate-700 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer"
        >
          {generating ? (
            <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
          ) : !canAttemptGenerate ? (
            <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>
            {generating
              ? t({ hi: 'वास्तविक AI इमेज बन रही है...', en: 'Generating real AI image...' })
              : !uiEnabled
                ? t({
                    hi: 'UI मोड OFF है (चालू करने के लिए ऊपर Enable दबाएँ)',
                    en: 'UI Mode OFF (Toggle Enable above)',
                  })
                : !serverAvailable
                  ? t({
                      hi: 'Disabled — Server Secrets में ENABLE_AI_IMAGE_GEN=true व Paid Key आवश्यक',
                      en: 'Disabled — ENABLE_AI_IMAGE_GEN=true & Paid Key Required on Server',
                    })
                  : t({ hi: 'वास्तविक AI इमेज जनरेट करें', en: 'Generate Real AI Image' })}
          </span>
        </button>
      </div>

      {/* Real Generated Image Preview & Actions (ONLY shown when a real image exists) */}
      {generated && (
        <div className="pt-4 border-t border-slate-800 space-y-3">
          <div className="rounded-xl border border-slate-800 bg-[#060911] p-3 flex items-center justify-center">
            <img
              src={generated.dataUrl}
              alt={generated.prompt}
              className="max-w-full max-h-[420px] rounded-lg object-contain"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t({ hi: 'PNG डाउनलोड', en: 'Download PNG' })}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onApplyImageToCanvas(
                  generated.dataUrl,
                  `AI-${category}-${generated.aspectRatio}.png`
                )
              }
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-3 py-2 rounded-xl border border-slate-700 bg-[#151e30] hover:border-blue-500 text-slate-100 text-xs sm:text-sm font-semibold cursor-pointer"
            >
              <ImageIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t({ hi: 'Poster पर लगाएँ', en: 'Use on Canvas' })}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSaveToProjects()}
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-3 py-2 rounded-xl border border-slate-700 bg-[#151e30] hover:border-blue-500 disabled:opacity-60 text-slate-100 text-xs sm:text-sm font-semibold cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <FolderPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>{t({ hi: 'My Projects में Save', en: 'Save to Projects' })}</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
