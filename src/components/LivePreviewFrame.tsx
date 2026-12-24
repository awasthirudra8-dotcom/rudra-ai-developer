import { AlertTriangle, Monitor, RotateCw, Save, Smartphone, Wrench, X } from 'lucide-react';
import StatusAlert from './StatusAlert';

type LivePreviewFrameProps = {
  title: string;
  iframeTitle: string;
  srcDoc: string;
  previewKey: number;
  previewMode: 'desktop' | 'mobile';
  onChangeMode: (mode: 'desktop' | 'mobile') => void;
  onReload: () => void;
  previewError?: string;
  previewErrors?: string[];
  onClearPreviewErrors?: () => void;
  onFixPreviewError?: () => void;
  fixDisabled?: boolean;
  onSaveProject?: () => void;
  saveDisabled?: boolean;
  saveNotice?: { type: 'ok' | 'err'; text: string } | null;
  heightDesktop?: number;
  heightMobile?: number;
};

export default function LivePreviewFrame({
  title,
  iframeTitle,
  srcDoc,
  previewKey,
  previewMode,
  onChangeMode,
  onReload,
  previewError,
  previewErrors,
  onClearPreviewErrors,
  onFixPreviewError,
  fixDisabled = false,
  onSaveProject,
  saveDisabled = false,
  saveNotice,
  heightDesktop = 460,
  heightMobile = 560,
}: LivePreviewFrameProps) {
  if (!srcDoc) return null;

  const combinedErrors =
    previewErrors && previewErrors.length > 0
      ? previewErrors
      : previewError
        ? [previewError]
        : [];

  return (
    <div className="mt-5 rounded-xl border border-slate-800 bg-[#0b101b] p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-slate-800/80">
        <h3 className="text-sm sm:text-base font-semibold text-slate-100 whitespace-nowrap">
          {title}
        </h3>

        <div className="flex flex-wrap items-center gap-1.5">
          {onSaveProject && (
            <button
              type="button"
              onClick={onSaveProject}
              disabled={saveDisabled}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-55 disabled:cursor-not-allowed text-white text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer"
            >
              <Save className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>My Projects में सेव करें</span>
            </button>
          )}

          <div className="inline-flex items-center rounded-lg bg-[#0f1624] border border-slate-800 p-0.5">
            <button
              type="button"
              onClick={() => onChangeMode('desktop')}
              className={`inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                previewMode === 'desktop'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Monitor className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Desktop</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeMode('mobile')}
              className={`inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                previewMode === 'mobile'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Mobile</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onReload}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-700 bg-[#151e30] hover:border-slate-500 text-slate-200 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Reload</span>
          </button>
        </div>
      </div>

      {saveNotice && (
        <StatusAlert
          variant={saveNotice.type === 'ok' ? 'success' : 'error'}
          message={saveNotice.text}
          className="mt-3"
        />
      )}

      {combinedErrors.length > 0 && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-amber-500/40 bg-amber-950/35 px-3.5 py-3 text-amber-100"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" aria-hidden="true" />
              <span>Preview Console & Runtime Errors ({combinedErrors.length})</span>
            </div>

            <div className="flex items-center gap-2">
              {onFixPreviewError && (
                <button
                  type="button"
                  disabled={fixDisabled}
                  onClick={onFixPreviewError}
                  className="inline-flex items-center gap-1.5 min-h-[32px] px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-55 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>AI से बग ठीक करें</span>
                </button>
              )}
              {onClearPreviewErrors && (
                <button
                  type="button"
                  onClick={onClearPreviewErrors}
                  aria-label="Preview त्रुटियाँ साफ़ करें"
                  className="inline-flex items-center justify-center min-h-[32px] min-w-[32px] rounded-lg border border-amber-500/30 hover:bg-amber-900/40 text-amber-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <ul className="mt-2 space-y-1 text-xs font-mono text-amber-100/95 max-h-28 overflow-y-auto">
            {combinedErrors.map((errMsg, index) => (
              <li key={`${index}-${errMsg}`} className="break-words">
                • {errMsg}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div
        className={`mt-3 flex justify-center rounded-xl transition-colors ${
          previewMode === 'mobile' ? 'bg-slate-900/90 p-3 sm:p-4 border border-slate-800' : ''
        }`}
      >
        <iframe
          key={previewKey}
          title={iframeTitle}
          srcDoc={srcDoc}
          sandbox="allow-scripts allow-forms allow-modals allow-popups"
          style={{
            width: previewMode === 'mobile' ? '375px' : '100%',
            height: `${previewMode === 'mobile' ? heightMobile : heightDesktop}px`,
          }}
          className="max-w-full bg-white rounded-xl border border-slate-700"
        />
      </div>
    </div>
  );
}
