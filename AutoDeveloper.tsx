import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCopy,
  Download,
  Loader2,
  Pencil,
  Rocket,
  Save,
  Zap,
} from 'lucide-react';
import { auth } from '../firebase';
import {
  callRudraChatApi,
  isCopyrightRecitationError,
  RudraApiError,
} from '../utils/api';
import {
  fetchFirestoreAutoDevDraft,
  saveFirestoreAutoDevDraft,
  upsertFirestoreUserProjectResult,
} from '../utils/firestoreProjects';
import { bundleProjectFilesToHtml, extractHtml, repairPreviewHtml } from '../utils/htmlFixer';
import {
  downloadProjectZip,
  downloadSingleFile,
  extractProjectFiles,
  formatProjectFilesForCopy,
  type ProjectFile,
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
  loadUserAutoDevDraft,
  markProjectSynced,
  saveUserAutoDevDraft,
  updateUserProject,
} from '../utils/projectStorage';
import type { SavedProject } from '../types';
import LivePreviewFrame from './LivePreviewFrame';
import ProjectFilesBar from './ProjectFilesBar';
import StatusAlert from './StatusAlert';

type Stage = 'idle' | 'planning' | 'coding' | 'updating' | 'ready' | 'error';

const stageLabels: Record<Stage, string> = {
  idle: 'तैयार',
  planning: 'Planning — योजना बन रही है',
  coding: 'Coding — कोड लिखा जा रहा है',
  updating: 'Updating — कोड अपडेट हो रहा है',
  ready: 'Preview तैयार है',
  error: 'त्रुटि हुई',
};

type AutoDeveloperProps = {
  userUid: string;
  authReady?: boolean;
  onProjectSaved?: (projects: SavedProject[]) => void;
  onSyncError?: (errorMessage: string) => void;
  externalHtml?: {
    html: string;
    rawAnswer?: string;
    title: string;
    projectId?: number;
    nonce: number;
  } | null;
};

function parseSourceBundle(input: string): {
  rawSource: string;
  bundledHtml: string;
  files: ProjectFile[];
} {
  const trimmed = (input || '').trim();
  if (!trimmed) return { rawSource: '', bundledHtml: '', files: [] };
  const files = extractProjectFiles(trimmed);
  const bundled = files.length > 0 ? bundleProjectFilesToHtml(files) : repairPreviewHtml(trimmed);
  const safeHtml = bundled || repairPreviewHtml(trimmed);
  const rawSource = files.length > 1 ? formatProjectFilesForCopy(files, safeHtml) : safeHtml;
  return { rawSource, bundledHtml: safeHtml, files };
}

export default function AutoDeveloper({
  userUid,
  authReady = true,
  onProjectSaved,
  onSyncError,
  externalHtml,
}: AutoDeveloperProps) {
  const [activeProjectId, setActiveProjectId] = useState<number | null>(null);
  const [instruction, setInstruction] = useState('');
  const [stage, setStage] = useState<Stage>(() => {
    const saved = loadUserAutoDevDraft(userUid);
    return saved?.html ? 'ready' : 'idle';
  });
  const [error, setError] = useState('');
  const [errorHint, setErrorHint] = useState('');
  const [isCopyrightError, setIsCopyrightError] = useState(false);
  const [explanation, setExplanation] = useState(() => {
    const saved = loadUserAutoDevDraft(userUid);
    return saved?.explanation || '';
  });
  const [rawSource, setRawSource] = useState(() => {
    const saved = loadUserAutoDevDraft(userUid);
    return saved?.html ? parseSourceBundle(saved.html).rawSource : '';
  });
  const [html, setHtml] = useState(() => {
    const saved = loadUserAutoDevDraft(userUid);
    return saved?.html ? parseSourceBundle(saved.html).bundledHtml : '';
  });
  const [previewKey, setPreviewKey] = useState(0);
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile'>('desktop');
  const [copyStatus, setCopyStatus] = useState('');
  const [saveNotice, setSaveNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [previewErrors, setPreviewErrors] = useState<string[]>([]);

  const storageKey = getPreviewStorageKey(getUserPreviewScope(userUid, 'autodev'));
  const prevUidRef = useRef<string | null>(null);
  const latestHtmlRef = useRef(html);
  latestHtmlRef.current = html;
  const instructionRef = useRef<HTMLTextAreaElement | null>(null);

  const projectFiles = useMemo(() => {
    const source = rawSource || html;
    return source ? extractProjectFiles(source) : [];
  }, [rawSource, html]);

  useEffect(() => {
    const saved = loadUserAutoDevDraft(userUid);
    if (prevUidRef.current !== userUid) {
      prevUidRef.current = userUid;
      const parsed = saved?.html
        ? parseSourceBundle(saved.html)
        : { rawSource: '', bundledHtml: '', files: [] };
      setRawSource(parsed.rawSource);
      setHtml(parsed.bundledHtml);
      setExplanation(saved?.explanation || '');
      setStage(parsed.bundledHtml ? 'ready' : 'idle');
      setActiveProjectId(null);
      setError('');
      setSaveNotice(null);
      setPreviewErrors([]);
      setCopyStatus('');
      setPreviewKey((k) => k + 1);
    }

    if (!authReady) return;

    let active = true;
    void fetchFirestoreAutoDevDraft(userUid).then((cloudDraft) => {
      if (!active) return;

      if (cloudDraft?.html) {
        const cloudMs = cloudDraft.updatedAt ? Date.parse(cloudDraft.updatedAt) : 0;
        const localMs = saved?.updatedAt ? Date.parse(saved.updatedAt) : 0;
        const hasCurrentInState = Boolean(latestHtmlRef.current.trim());
        const shouldUseCloud =
          (!saved?.html && !hasCurrentInState) ||
          (Number.isFinite(cloudMs) &&
            cloudMs > (Number.isFinite(localMs) ? localMs : 0));

        if (shouldUseCloud) {
          const parsedCloud = parseSourceBundle(cloudDraft.html);
          saveUserAutoDevDraft(userUid, {
            html: parsedCloud.rawSource,
            explanation: cloudDraft.explanation || '',
            ownerUid: userUid,
            updatedAt: cloudDraft.updatedAt || new Date().toISOString(),
          });
          setRawSource(parsedCloud.rawSource);
          setHtml(parsedCloud.bundledHtml);
          setExplanation(cloudDraft.explanation || '');
          setStage('ready');
          setPreviewKey((k) => k + 1);
        }
      } else if (saved?.html) {
        void saveFirestoreAutoDevDraft(userUid, {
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
        | {
            source?: string;
            storageKey?: string;
            message?: string;
            slug?: string;
            found?: boolean;
          }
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
        return;
      }
      if (
        msg &&
        msg.source === 'rudra-preview-nav' &&
        msg.storageKey === storageKey &&
        msg.found === false &&
        typeof msg.slug === 'string'
      ) {
        const navErr = `Navigation target "#${msg.slug.slice(0, 80)}" इस पेज में नहीं मिला। नीचे दिए बटन से Navigation ठीक करें।`;
        setPreviewErrors((prev) =>
          prev.includes(navErr) ? prev : [...prev.slice(-4), navErr]
        );
      }
    }
    window.addEventListener('message', handlePreviewMessage);
    return () => window.removeEventListener('message', handlePreviewMessage);
  }, [storageKey]);

  const preparedHtml = useMemo(
    () => preparePreviewHtml(html, storageKey, loadPreviewStorageData(storageKey)),
    [html, previewKey, storageKey]
  );

  useEffect(() => {
    if ((!externalHtml?.html && !externalHtml?.rawAnswer) || !userUid) return;
    const parsedExternal = parseSourceBundle(externalHtml.rawAnswer || externalHtml.html);
    const note = `"${externalHtml.title}" को बदलाव के लिए लोड किया गया।`;
    setRawSource(parsedExternal.rawSource);
    setHtml(parsedExternal.bundledHtml);
    setExplanation(note);
    setActiveProjectId(externalHtml.projectId ?? null);
    setError('');
    setSaveNotice(null);
    setPreviewErrors([]);
    setCopyStatus('');
    setStage('ready');
    setPreviewKey((k) => k + 1);

    const draft = {
      ownerUid: userUid,
      html: parsedExternal.rawSource || parsedExternal.bundledHtml,
      explanation: note,
    };
    saveUserAutoDevDraft(userUid, draft);
    void saveFirestoreAutoDevDraft(userUid, draft);
  }, [externalHtml, userUid]);

  async function runAutoDev(updateOnly: boolean, overrideText?: string) {
    const text = (overrideText ?? instruction).trim();
    if (!text) {
      setError('कृपया पहले निर्देश लिखें।');
      return;
    }
    if (!auth.currentUser || auth.currentUser.uid !== userUid) {
      setStage('error');
      setError('कृपया पहले Login करें।');
      return;
    }

    setError('');
    setErrorHint('');
    setIsCopyrightError(false);
    setSaveNotice(null);
    setCopyStatus('');
    setStage(updateOnly && html ? 'updating' : 'planning');

    try {
      setStage(updateOnly && html ? 'updating' : 'coding');

      const existingCodeContext = rawSource || html;
      const prompt =
        updateOnly && existingCodeContext
          ? `यह मौजूदा website/app का पूरा code है:\n\n${existingCodeContext}\n\nउपयोगकर्ता का बदलाव निर्देश: ${text}\n\nजरूरी शर्तें:\n- पुराने काम कर रहे सभी फीचर्स और डिज़ाइन सुरक्षित रखें।\n- बाहरी Tailwind CDN या बाहरी JS libraries पर निर्भर न रहें — सभी ज़रूरी CSS खुद लिखें।\n- सभी Navigation Links (#home, #about, #services, #contact) को उसी पेज के दृश्यमान <section id="..."> से जोड़ें (कोई <base> या /contact या .html रूट या history.pushState न रखें)।\n- Contact/Login Form submit में e.preventDefault() और मोबाइल मेनू बंद होने पर body overflow रीसेट रखें।\n- पूरा अपडेटेड HTML (<!doctype html> से </html> तक) एक \`\`\`html code block में दें (या अलग फाइलें हों तो साफ फाइल नाम के साथ दें)।`
          : `एक पूरा, चलने वाला HTML project बनाइए (HTML + पूरा CSS + JavaScript — बाहरी Tailwind CDN पर निर्भर हुए बिना Desktop और Mobile दोनों पर सुंदर और responsive हो)। सभी Navigation Links सही <section id="..."> से जुड़े हों और सभी Forms में e.preventDefault() लगा हो। पूरा कोड एक \`\`\`html code block में दें (या अलग HTML/CSS/JS फाइलें दे रहे हों तो हर फाइल का सही नाम लिखें)। निर्देश: ${text}`;

      const answer = await callRudraChatApi({
        message: prompt,
        feature: 'AI Auto Developer',
      });

      const extractedFiles = extractProjectFiles(answer);
      const extracted = extractHtml(answer);

      if (!extracted) {
        setExplanation(answer);
        setStage('error');
        setError(
          'AI चलने वाला HTML code नहीं बना पाया। कृपया दोबारा कोशिश करें या निर्देश और स्पष्ट लिखें।'
        );
        return;
      }

      const nextRawSource =
        extractedFiles.length > 1 ? formatProjectFilesForCopy(extractedFiles, extracted) : extracted;
      const cleanExplanation = answer.replace(/```[\s\S]*?```/g, '').trim();
      setRawSource(nextRawSource);
      setHtml(extracted);
      setExplanation(cleanExplanation);
      setPreviewErrors([]);
      setPreviewKey((k) => k + 1);
      setStage('ready');
      if (!overrideText) setInstruction('');

      const draft = {
        ownerUid: userUid,
        html: nextRawSource,
        explanation: cleanExplanation,
      };
      saveUserAutoDevDraft(userUid, draft);
      void saveFirestoreAutoDevDraft(userUid, draft);

      try {
        if (updateOnly && activeProjectId) {
          const updatedProjects = updateUserProject(userUid, activeProjectId, {
            prompt: text,
            answer,
            date: new Date().toLocaleString(),
            feature: 'AI Auto Developer',
          });
          const updatedItem = updatedProjects.find((p) => p.id === activeProjectId);
          if (updatedItem) {
            onProjectSaved?.(updatedProjects);
            const syncRes = await upsertFirestoreUserProjectResult(userUid, updatedItem, false);
            if (syncRes.ok) {
              markProjectSynced(userUid, updatedItem.id);
              setSaveNotice({
                type: 'ok',
                text: 'प्रोजेक्ट My Projects और Cloud में अपडेट हो गया।',
              });
            } else if (syncRes.error) {
              const errMsg = `Cloud अपडेट त्रुटि: ${syncRes.error}`;
              setError(errMsg);
              setSaveNotice({ type: 'err', text: errMsg });
              onSyncError?.(errMsg);
            }
          } else {
            const { project, projects: createdProjects } = createUserProject(userUid, {
              title: text.slice(0, 45),
              prompt: text,
              answer,
              feature: 'AI Auto Developer',
            });
            setActiveProjectId(project.id);
            onProjectSaved?.(createdProjects);
            const syncRes = await upsertFirestoreUserProjectResult(userUid, project, true);
            if (syncRes.ok) {
              markProjectSynced(userUid, project.id);
              setSaveNotice({
                type: 'ok',
                text: 'प्रोजेक्ट My Projects और Cloud में सेव हो गया।',
              });
            } else if (syncRes.error) {
              const errMsg = `Cloud सेव त्रुटि: ${syncRes.error}`;
              setError(errMsg);
              setSaveNotice({ type: 'err', text: errMsg });
              onSyncError?.(errMsg);
            }
          }
        } else {
          const { project, projects: updatedProjects } = createUserProject(userUid, {
            title: text.slice(0, 45),
            prompt: text,
            answer,
            feature: 'AI Auto Developer',
          });
          setActiveProjectId(project.id);
          onProjectSaved?.(updatedProjects);
          const syncRes = await upsertFirestoreUserProjectResult(userUid, project, true);
          if (syncRes.ok) {
            markProjectSynced(userUid, project.id);
            setSaveNotice({
              type: 'ok',
              text: 'प्रोजेक्ट My Projects और Cloud में सेव हो गया।',
            });
          } else if (syncRes.error) {
            const errMsg = `Cloud सेव त्रुटि: ${syncRes.error}`;
            setError(errMsg);
            setSaveNotice({ type: 'err', text: errMsg });
            onSyncError?.(errMsg);
          }
        }
      } catch (saveErr: unknown) {
        const msg = `प्रोजेक्ट सेव करने में समस्या: ${
          saveErr instanceof Error ? saveErr.message : 'Unknown error'
        }`;
        setError(msg);
        setSaveNotice({ type: 'err', text: msg });
        onSyncError?.(msg);
      }
    } catch (e: unknown) {
      const copyrightBlocked = isCopyrightRecitationError(e);
      const msg = e instanceof Error ? e.message : 'Unknown error';
      const hint = e instanceof RudraApiError ? e.hint || '' : '';
      setStage('error');
      setIsCopyrightError(copyrightBlocked);
      setErrorHint(hint);
      setError(
        e instanceof RudraApiError
          ? msg
          : 'कनेक्शन में समस्या है: ' + msg
      );
    }
  }

  async function saveCurrentHtmlToProjects() {
    if (!html.trim()) return;
    if (!auth.currentUser || auth.currentUser.uid !== userUid) {
      const msg = 'प्रोजेक्ट सेव करने के लिए कृपया फिर से Firebase Login करें।';
      setError(msg);
      setSaveNotice({ type: 'err', text: msg });
      onSyncError?.(msg);
      return;
    }

    setError('');
    setSaveNotice(null);
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const derivedTitle =
      instruction.trim() ||
      (titleMatch?.[1]?.trim() || '') ||
      'AI Auto Developer Project';

    const cleanHtml = repairPreviewHtml(html);
    const formattedAnswer =
      projectFiles.length > 1
        ? formatProjectFilesForCopy(projectFiles, cleanHtml)
        : `\`\`\`html\n${cleanHtml}\n\`\`\``;
    const { project, projects: updatedProjects } = createUserProject(userUid, {
      title: derivedTitle.slice(0, 45),
      prompt: derivedTitle,
      answer: formattedAnswer,
      feature: 'AI Auto Developer',
    });
    setActiveProjectId(project.id);
    onProjectSaved?.(updatedProjects);

    const syncRes = await upsertFirestoreUserProjectResult(userUid, project, true);
    if (syncRes.ok) {
      markProjectSynced(userUid, project.id);
      setSaveNotice({
        type: 'ok',
        text: 'प्रोजेक्ट My Projects और Cloud Firestore में सेव हो गया!',
      });
    } else if (syncRes.error) {
      const errMsg = `Cloud सेव त्रुटि: ${syncRes.error}`;
      setError(errMsg);
      setSaveNotice({ type: 'err', text: errMsg });
      onSyncError?.(errMsg);
    }
  }

  async function copyHtml() {
    if (!html) return;
    try {
      const textToCopy =
        projectFiles.length > 1
          ? formatProjectFilesForCopy(projectFiles, html)
          : repairPreviewHtml(html);
      await navigator.clipboard.writeText(textToCopy);
      setCopyStatus(
        projectFiles.length > 1
          ? `सभी ${projectFiles.length} फाइलें Copy हो गईं!`
          : 'HTML Code Copy हो गया!'
      );
    } catch {
      setCopyStatus('Code Copy नहीं हो पाया।');
    }
  }

  async function downloadCode() {
    if (!html) return;
    if (projectFiles.length > 1) {
      const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const baseName =
        instruction.trim() || titleMatch?.[1]?.trim() || 'rudra-auto-project';
      await downloadProjectZip(projectFiles, baseName);
      return;
    }
    downloadSingleFile(
      repairPreviewHtml(html),
      'rudra-auto-project.html',
      'text/html;charset=utf-8'
    );
  }

  function downloadBundledHtml() {
    if (!html) return;
    downloadSingleFile(
      repairPreviewHtml(html),
      'rudra-auto-project.html',
      'text/html;charset=utf-8'
    );
  }

  const busy =
    stage === 'coding' || stage === 'planning' || stage === 'updating';

  return (
    <section
      id="auto-developer-section"
      className="rounded-2xl border border-slate-800 bg-[#0f1624] p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-800/80">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
              <Zap className="w-4 h-4" aria-hidden="true" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-100">
              AI Auto Developer
            </h2>
          </div>
          <p className="mt-1.5 text-sm text-slate-400">
            एक निर्देश लिखें — AI पूरा प्रोजेक्ट बनाकर Live Preview और Cloud में तैयार करेगा।
          </p>
        </div>

        <div
          className={`flex items-center gap-1.5 text-xs font-medium ${
            stage === 'ready'
              ? 'text-emerald-400'
              : stage === 'error'
                ? 'text-red-400'
                : busy
                  ? 'text-amber-400'
                  : 'text-slate-400'
          }`}
        >
          {busy ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
          ) : stage === 'ready' ? (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          ) : null}
          <span>{stageLabels[stage]}</span>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        <label htmlFor="autodev-instruction" className="block text-sm font-medium text-slate-300">
          प्रोजेक्ट निर्देश या बदलाव लिखें
        </label>
        <textarea
          ref={instructionRef}
          id="autodev-instruction"
          rows={4}
          placeholder="जैसे: एक आधुनिक Calculator App बनाओ जिसमें इतिहास भी दिखे..."
          value={instruction}
          onChange={(e) => {
            setInstruction(e.target.value);
            if (error) {
              setError('');
              setErrorHint('');
              setIsCopyrightError(false);
            }
          }}
          className="w-full rounded-xl border border-slate-700 bg-[#0b111d] px-4 py-3 text-sm sm:text-base text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none resize-y"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => void runAutoDev(false)}
            disabled={busy}
            className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer"
          >
            {busy ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
            ) : (
              <Rocket className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>{busy ? 'AI काम कर रहा है...' : 'बनाओ (Build New)'}</span>
          </button>

          <button
            type="button"
            onClick={() => void runAutoDev(true)}
            disabled={!html || busy}
            className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl border border-slate-700 bg-[#151e30] hover:border-slate-500 disabled:opacity-50 disabled:cursor-not-allowed text-slate-100 text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer"
          >
            <Pencil className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>बदलाव करो (Update)</span>
          </button>
        </div>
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
                नए शब्दों में Prompt लिखें
              </button>
            ) : undefined
          }
          className="mt-4"
        />
      )}

      {explanation && stage === 'ready' && (
        <div className="mt-4 rounded-xl border border-slate-800 bg-[#0b111d] p-3.5 max-h-48 overflow-y-auto">
          <div className="text-xs font-medium text-slate-400 mb-1">AI विवरण</div>
          <pre className="whitespace-pre-wrap break-words text-sm text-slate-200 font-sans">
            {explanation}
          </pre>
        </div>
      )}

      {html && (
        <>
          <LivePreviewFrame
            title="Live Preview"
            iframeTitle="AI Auto Developer Preview"
            srcDoc={preparedHtml}
            previewKey={previewKey}
            previewMode={previewMode}
            onChangeMode={setPreviewMode}
            onReload={() => {
              setPreviewErrors([]);
              setPreviewKey((k) => k + 1);
            }}
            previewErrors={previewErrors}
            onClearPreviewErrors={() => setPreviewErrors([])}
            fixDisabled={busy}
            onFixPreviewError={() =>
              void runAutoDev(
                true,
                `इस Preview में यह त्रुटि आ रही है: "${previewErrors.join(' | ')}"। कृपया self-contained <style> CSS, सभी Navigation Links, Form submit, बटन और localStorage को ठीक करके पूरा काम करने वाला HTML दें।`
              )
            }
            onSaveProject={() => void saveCurrentHtmlToProjects()}
            saveDisabled={busy}
            saveNotice={saveNotice}
          />

          <ProjectFilesBar
            files={projectFiles}
            onCopyFile={(f) => setCopyStatus(`${f.path} Copy हो गया!`)}
          />

          <div className="mt-4 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => void copyHtml()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-slate-700 bg-[#151e30] hover:border-slate-500 text-slate-100 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer"
            >
              <ClipboardCopy className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{projectFiles.length > 1 ? 'Copy All Files' : 'Copy HTML'}</span>
            </button>

            <button
              type="button"
              onClick={() => void downloadCode()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-slate-700 bg-[#151e30] hover:border-slate-500 text-slate-100 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{projectFiles.length > 1 ? 'Download ZIP' : 'Download HTML'}</span>
            </button>

            {projectFiles.length > 1 && (
              <button
                type="button"
                onClick={downloadBundledHtml}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-slate-700 bg-[#151e30] hover:border-slate-500 text-slate-100 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Download Single HTML</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void saveCurrentHtmlToProjects()}
              disabled={busy}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-55 text-white text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>My Projects में सेव करें</span>
            </button>
          </div>

          {copyStatus && (
            <StatusAlert variant="success" message={copyStatus} className="mt-3" />
          )}
        </>
      )}
    </section>
  );
}
