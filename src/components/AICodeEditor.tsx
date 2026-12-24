import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ClipboardCopy,
  Code2,
  Download,
  ExternalLink,
  Loader2,
  Save,
  Sparkles,
} from 'lucide-react';
import { auth } from '../firebase';
import {
  callRudraChatApi,
  isCopyrightRecitationError,
  RudraApiError,
} from '../utils/api';
import {
  fetchFirestoreCodeEditorDraft,
  saveFirestoreCodeEditorDraft,
  upsertFirestoreUserProjectResult,
} from '../utils/firestoreProjects';
import { bundleProjectFilesToHtml, repairPreviewHtml } from '../utils/htmlFixer';
import {
  downloadProjectZip,
  downloadSingleFile,
  extractProjectFiles,
  formatProjectFilesForCopy,
} from '../utils/multiFileProject';
import {
  getPreviewStorageKey,
  isAllowedPreviewOrigin,
  isValidStorageMessage,
  loadPreviewStorageData,
  preparePreviewHtml,
  savePreviewStorageData,
} from '../utils/previewBridge';
import {
  createUserProject,
  getUserPreviewScope,
  loadUserCodeEditorDraft,
  markProjectSynced,
  saveUserCodeEditorDraft,
} from '../utils/projectStorage';
import type { SavedProject } from '../types';
import LivePreviewFrame from './LivePreviewFrame';
import ProjectFilesBar from './ProjectFilesBar';
import StatusAlert from './StatusAlert';

type AICodeEditorProps = {
  userUid?: string;
  authReady?: boolean;
  onPreviewHtml?: (html: string, rawReply?: string) => void;
  onProjectSaved?: (projects: SavedProject[]) => void;
  onSyncError?: (errorMessage: string) => void;
};

function isRenderableHtml(code: string): boolean {
  const trimmed = code.trim();
  if (!trimmed) return false;
  const looksLikeReactModule =
    /\bimport\s+[\s\S]*?\s+from\s+['"]/.test(trimmed) ||
    /\bexport\s+(default\s+)?(function|const|class)\b/.test(trimmed);
  if (looksLikeReactModule && !/<!doctype html|<html[\s>]/i.test(trimmed)) {
    return false;
  }
  return /<(!doctype\s+html|html|head|body|div|section|main|header|button|form|script|style|h[1-6]|p)\b/i.test(
    trimmed
  );
}

export default function AICodeEditor({
  userUid,
  authReady = true,
  onPreviewHtml,
  onProjectSaved,
  onSyncError,
}: AICodeEditorProps) {
  const [oldCode, setOldCode] = useState(() => {
    const saved = loadUserCodeEditorDraft(userUid);
    return saved?.explanation || '';
  });
  const [instruction, setInstruction] = useState('');
  const [newCode, setNewCode] = useState(() => {
    const saved = loadUserCodeEditorDraft(userUid);
    return saved?.html || '';
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [errorHint, setErrorHint] = useState('');
  const [isCopyrightError, setIsCopyrightError] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');
  const [saveNotice, setSaveNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [previewKey, setPreviewKey] = useState(0);
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile'>('desktop');
  const [previewErrors, setPreviewErrors] = useState<string[]>([]);

  const instructionRef = useRef<HTMLTextAreaElement | null>(null);
  const storageKey = getPreviewStorageKey(getUserPreviewScope(userUid, 'code-editor'));

  useEffect(() => {
    if (!userUid) return;
    const saved = loadUserCodeEditorDraft(userUid);
    if (saved) {
      setNewCode(saved.html);
      if (saved.explanation) setOldCode(saved.explanation);
      setPreviewKey((k) => k + 1);
    }

    if (!authReady) return;

    let active = true;
    void fetchFirestoreCodeEditorDraft(userUid).then((cloudDraft) => {
      if (!active) return;
      if (cloudDraft?.html) {
        const cloudMs = cloudDraft.updatedAt ? Date.parse(cloudDraft.updatedAt) : 0;
        const localMs = saved?.updatedAt ? Date.parse(saved.updatedAt) : 0;
        const shouldUseCloud =
          !saved?.html ||
          (Number.isFinite(cloudMs) &&
            cloudMs > (Number.isFinite(localMs) ? localMs : 0));

        if (shouldUseCloud) {
          saveUserCodeEditorDraft(userUid, {
            ownerUid: userUid,
            html: cloudDraft.html,
            explanation: cloudDraft.explanation || '',
            updatedAt: cloudDraft.updatedAt || new Date().toISOString(),
          });
          setNewCode(cloudDraft.html);
          if (cloudDraft.explanation) setOldCode(cloudDraft.explanation);
          setPreviewKey((k) => k + 1);
        }
      } else if (saved?.html) {
        void saveFirestoreCodeEditorDraft(userUid, {
          ...saved,
          ownerUid: userUid,
        });
      }
    });

    return () => {
      active = false;
    };
  }, [userUid, authReady]);

  useEffect(() => {
    function handlePreviewMessage(event: MessageEvent) {
      if (!isAllowedPreviewOrigin(event.origin)) return;
      if (isValidStorageMessage(event.data, storageKey)) {
        savePreviewStorageData(storageKey, event.data.data);
        return;
      }
      const msg = event.data as
        | { source?: string; storageKey?: string; message?: string }
        | null;
      if (
        msg &&
        msg.source === 'rudra-preview-reload' &&
        msg.storageKey === storageKey
      ) {
        setPreviewErrors([]);
        setPreviewKey((k) => k + 1);
        return;
      }
      if (
        msg &&
        msg.source === 'rudra-preview-error' &&
        msg.storageKey === storageKey &&
        typeof msg.message === 'string'
      ) {
        const cleanMsg = msg.message.slice(0, 500);
        setPreviewErrors((prev) =>
          prev.includes(cleanMsg) ? prev : [...prev.slice(-4), cleanMsg]
        );
      }
    }
    window.addEventListener('message', handlePreviewMessage);
    return () => window.removeEventListener('message', handlePreviewMessage);
  }, [storageKey]);

  const projectFiles = useMemo(
    () => (newCode.trim() ? extractProjectFiles(newCode) : []),
    [newCode]
  );

  const bundledHtml = useMemo(
    () => (projectFiles.length > 0 ? bundleProjectFilesToHtml(projectFiles) : ''),
    [projectFiles]
  );

  const looksLikeHtml = Boolean(bundledHtml) || isRenderableHtml(newCode);

  const preparedPreviewHtml = useMemo(() => {
    if (!looksLikeHtml) return '';
    return preparePreviewHtml(
      bundledHtml || newCode,
      storageKey,
      loadPreviewStorageData(storageKey)
    );
  }, [bundledHtml, newCode, looksLikeHtml, previewKey, storageKey]);

  async function updateCode() {
    if (!oldCode.trim() || !instruction.trim()) {
      setError('पहले पुराना कोड और बदलाव का निर्देश लिखें।');
      return;
    }

    setLoading(true);
    setError('');
    setErrorHint('');
    setIsCopyrightError(false);
    setSaveNotice(null);
    setPreviewErrors([]);
    setCopyStatus('');

    try {
      const reply = await callRudraChatApi({
        feature: 'Code Editor',
        message: `आप एक Expert AI Code Editor हैं।

यूजर का निर्देश:
${instruction}

पुराना कोड:
${oldCode}

काम:
पुराने कोड को ध्यान से समझें और यूजर के निर्देश के अनुसार अपडेट करें।
पुराने काम कर रहे फीचर्स सुरक्षित रखें।
यदि HTML/CSS/JavaScript कोड है, तो बाहरी CDN पर निर्भर न रहें (self-contained CSS लिखें), सभी बटन, click events, addEventListener, form submit (e.preventDefault()) और alert सही से चलते हुए पूरा अपडेटेड कोड दें।
यदि अलग-अलग HTML, CSS और JS फाइलें हों तो हर फाइल का नाम स्पष्ट लिखें और उनके relative paths सही रखें; अन्यथा पूरा कोड एक code block में दें।
कोड के बाहर कोई अतिरिक्त व्याख्या न दें।`,
      });

      const extractedFiles = extractProjectFiles(reply);
      const match = reply.match(/```(?:\w+)?\s*([\s\S]*?)```/);
      const updated =
        extractedFiles.length > 1
          ? formatProjectFilesForCopy(extractedFiles, reply)
          : extractedFiles.length === 1
            ? extractedFiles[0].content
            : match
              ? match[1].trim()
              : reply.trim();
      setNewCode(updated);
      setPreviewKey((k) => k + 1);

      if (userUid && updated) {
        const draft = {
          ownerUid: userUid,
          html: updated,
          explanation: oldCode,
          updatedAt: new Date().toISOString(),
        };
        saveUserCodeEditorDraft(userUid, draft);
        if (auth.currentUser?.uid === userUid) {
          void saveFirestoreCodeEditorDraft(userUid, draft);
        }

        const formattedAnswer =
          extractedFiles.length > 1
            ? updated
            : isRenderableHtml(updated)
              ? `\`\`\`html\n${updated}\n\`\`\``
              : reply;
        const { project, projects: updatedProjects } = createUserProject(userUid, {
          title: instruction.trim().slice(0, 45) || 'AI Code Editor Project',
          prompt: instruction.trim(),
          answer: formattedAnswer,
          feature: 'AI Code Editor',
        });
        onProjectSaved?.(updatedProjects);
        if (auth.currentUser?.uid === userUid) {
          const syncRes = await upsertFirestoreUserProjectResult(userUid, project, true);
          if (syncRes.ok) {
            markProjectSynced(userUid, project.id);
            setSaveNotice({
              type: 'ok',
              text: 'प्रोजेक्ट My Projects और Cloud में सेव हो गया।',
            });
          } else if (syncRes.error) {
            const msg = `Cloud में प्रोजेक्ट सेव नहीं हो सका: ${syncRes.error}`;
            setError(msg);
            setSaveNotice({ type: 'err', text: msg });
            onSyncError?.(msg);
          }
        }
      }
    } catch (err) {
      const copyrightBlocked = isCopyrightRecitationError(err);
      setIsCopyrightError(copyrightBlocked);
      setErrorHint(err instanceof RudraApiError ? err.hint || '' : '');
      setError(
        err instanceof Error ? err.message : 'Server से कनेक्शन नहीं हुआ।'
      );
    } finally {
      setLoading(false);
    }
  }

  async function saveCurrentCodeToProjects() {
    if (!newCode.trim()) return;
    if (!userUid || !auth.currentUser || auth.currentUser.uid !== userUid) {
      const msg = 'प्रोजेक्ट सेव करने के लिए कृपया फिर से Firebase Login करें।';
      setError(msg);
      setSaveNotice({ type: 'err', text: msg });
      onSyncError?.(msg);
      return;
    }

    setError('');
    setSaveNotice(null);
    const titleText =
      instruction.trim().slice(0, 45) ||
      (looksLikeHtml
        ? newCode.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() || 'AI Code Editor Project'
        : 'AI Code Editor Project');
    const formattedAnswer =
      projectFiles.length > 1
        ? formatProjectFilesForCopy(projectFiles, newCode)
        : looksLikeHtml
          ? `\`\`\`html\n${repairPreviewHtml(bundledHtml || newCode)}\n\`\`\``
          : newCode;

    const { project, projects: updatedProjects } = createUserProject(userUid, {
      title: titleText.slice(0, 45),
      prompt: instruction.trim() || titleText,
      answer: formattedAnswer,
      feature: 'AI Code Editor',
    });
    onProjectSaved?.(updatedProjects);

    const syncRes = await upsertFirestoreUserProjectResult(userUid, project, true);
    if (syncRes.ok) {
      markProjectSynced(userUid, project.id);
      setSaveNotice({
        type: 'ok',
        text: 'प्रोजेक्ट My Projects और Cloud Firestore में सेव हो गया!',
      });
    } else if (syncRes.error) {
      const msg = `Cloud सेव त्रुटि: ${syncRes.error}`;
      setError(msg);
      setSaveNotice({ type: 'err', text: msg });
      onSyncError?.(msg);
    }
  }

  async function copyCode() {
    setError('');
    try {
      const text =
        projectFiles.length > 1
          ? formatProjectFilesForCopy(projectFiles, newCode)
          : newCode;
      await navigator.clipboard.writeText(text);
      setCopyStatus(
        projectFiles.length > 1
          ? `सभी ${projectFiles.length} फाइलें Copy हो गईं!`
          : 'नया कोड Copy हो गया!'
      );
    } catch {
      setError('Copy नहीं हुआ। कोड को दबाकर Select और Copy करें।');
    }
  }

  async function downloadCode() {
    if (projectFiles.length > 1) {
      const titleHint = instruction.trim() || 'code-editor-project';
      await downloadProjectZip(projectFiles, titleHint);
      return;
    }

    const isHtml = looksLikeHtml;
    const content = isHtml ? repairPreviewHtml(bundledHtml || newCode) : newCode;
    downloadSingleFile(
      content,
      isHtml ? 'updated-code.html' : 'updated-code.txt',
      isHtml ? 'text/html;charset=utf-8' : 'text/plain;charset=utf-8'
    );
  }

  function downloadBundledSingleHtml() {
    if (!bundledHtml && !looksLikeHtml) return;
    downloadSingleFile(
      repairPreviewHtml(bundledHtml || newCode),
      'updated-code.html',
      'text/html;charset=utf-8'
    );
  }

  return (
    <section
      id="code-editor-section"
      className="rounded-2xl border border-slate-800 bg-[#0f1624] p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-800/80">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
              <Code2 className="w-4 h-4" aria-hidden="true" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-100">
              AI Code Editor
            </h2>
          </div>
          <p className="mt-1.5 text-sm text-slate-400">
            अपना पुराना कोड पेस्ट करें, बदलाव बताएँ और तुरंत Live Preview के साथ अपडेटेड कोड पाएं।
          </p>
        </div>
      </div>

      <div className="mt-4 space-y-4">
        <div>
          <label htmlFor="editor-old-code" className="block text-sm font-medium text-slate-300 mb-1.5">
            पुराना कोड (HTML, CSS, JS या React)
          </label>
          <textarea
            id="editor-old-code"
            value={oldCode}
            onChange={(e) => setOldCode(e.target.value)}
            placeholder="यहाँ पुराना HTML, CSS, JavaScript या React कोड डालें..."
            rows={7}
            className="w-full rounded-xl border border-slate-700 bg-[#090d16] px-4 py-3 text-xs sm:text-sm text-slate-100 font-mono placeholder:text-slate-500 focus:border-blue-500 focus:outline-none resize-y"
          />
        </div>

        <div>
          <label htmlFor="editor-instruction" className="block text-sm font-medium text-slate-300 mb-1.5">
            कोड में क्या बदलाव करना है?
          </label>
          <textarea
            ref={instructionRef}
            id="editor-instruction"
            value={instruction}
            onChange={(e) => {
              setInstruction(e.target.value);
              if (error) {
                setError('');
                setErrorHint('');
                setIsCopyrightError(false);
              }
            }}
            placeholder="जैसे: Click Me बटन पर alert जोड़ो या डिज़ाइन आधुनिक बनाओ..."
            rows={3}
            className="w-full rounded-xl border border-slate-700 bg-[#0b111d] px-4 py-3 text-sm sm:text-base text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none resize-y"
          />
        </div>

        <button
          type="button"
          onClick={() => void updateCode()}
          disabled={loading}
          className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
          ) : (
            <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>{loading ? 'AI कोड अपडेट कर रहा है...' : 'Update Code'}</span>
        </button>
      </div>

      {error && (
        <StatusAlert
          variant={isCopyrightError ? 'warning' : 'error'}
          message={errorHint ? `${error} ${errorHint}` : error}
          action={
            isCopyrightError ? (
              <button
                type="button"
                onClick={() => {
                  const el = instructionRef.current;
                  if (el) {
                    el.focus();
                    const len = el.value.length;
                    el.setSelectionRange(len, len);
                    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }
                }}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/50 hover:bg-amber-500/30 text-amber-100 text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                नए शब्दों में निर्देश लिखें
              </button>
            ) : undefined
          }
          className="mt-4"
        />
      )}

      {newCode && (
        <div className="mt-5 pt-5 border-t border-slate-800/80 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-slate-100">Updated Code Output</h3>
            <span className="text-xs font-mono text-slate-400 tabular-nums">
              {newCode.length.toLocaleString()} chars
            </span>
          </div>

          <textarea
            readOnly
            value={newCode}
            rows={10}
            aria-label="Updated Code Output"
            className="w-full rounded-xl border border-slate-700 bg-[#060911] px-4 py-3 text-xs sm:text-sm text-emerald-300 font-mono focus:border-blue-500 focus:outline-none resize-y"
          />

          <ProjectFilesBar
            files={projectFiles}
            onCopyFile={(f) => setCopyStatus(`${f.path} Copy हो गया!`)}
          />

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => void copyCode()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-slate-700 bg-[#151e30] hover:border-slate-500 text-slate-100 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer"
            >
              <ClipboardCopy className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{projectFiles.length > 1 ? 'Copy All Files' : 'Copy Code'}</span>
            </button>

            <button
              type="button"
              onClick={() => void downloadCode()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-slate-700 bg-[#151e30] hover:border-slate-500 text-slate-100 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{projectFiles.length > 1 ? 'Download ZIP' : 'Download Code'}</span>
            </button>

            {projectFiles.length > 1 && looksLikeHtml && (
              <button
                type="button"
                onClick={downloadBundledSingleHtml}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-slate-700 bg-[#151e30] hover:border-slate-500 text-slate-100 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Download Single HTML</span>
              </button>
            )}

            {looksLikeHtml && onPreviewHtml && (
              <button
                type="button"
                onClick={() => onPreviewHtml(bundledHtml || newCode, newCode)}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium whitespace-nowrap transition-colors cursor-pointer"
              >
                <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>बड़े Live Preview में खोलें</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void saveCurrentCodeToProjects()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>My Projects में सेव करें</span>
            </button>
          </div>

          {copyStatus && <StatusAlert variant="success" message={copyStatus} />}
          {saveNotice && (
            <StatusAlert
              variant={saveNotice.type === 'ok' ? 'success' : 'error'}
              message={saveNotice.text}
            />
          )}

          {looksLikeHtml && preparedPreviewHtml && (
            <LivePreviewFrame
              title="Live Preview"
              iframeTitle="AI Code Editor Live Preview"
              srcDoc={preparedPreviewHtml}
              previewKey={previewKey}
              previewMode={previewMode}
              onChangeMode={setPreviewMode}
              onReload={() => {
                setPreviewErrors([]);
                setPreviewKey((k) => k + 1);
              }}
              previewErrors={previewErrors}
              onClearPreviewErrors={() => setPreviewErrors([])}
              heightDesktop={420}
              heightMobile={520}
            />
          )}
        </div>
      )}
    </section>
  );
}
