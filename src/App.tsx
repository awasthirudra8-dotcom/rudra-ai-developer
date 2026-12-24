import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Briefcase,
  Bug,
  ClipboardCopy,
  Clock,
  Cloud,
  Code2,
  Cpu,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  FolderKanban,
  Globe,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  MessageCircle,
  Mic,
  MicOff,
  Palette,
  RefreshCw,
  Rocket,
  Search,
  Share2,
  ShieldCheck,
  Smartphone,
  Terminal as TerminalIcon,
  Trash2,
  User,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { auth, isFirebaseApiKeyConfigured } from './firebase';
import { isValidEmailFormat, mapFirebaseAuthError } from './utils/firebaseAuthErrors';
import {
  callRudraChatApi,
  fetchMyWallet,
  isCopyrightRecitationError,
  RudraApiError,
  type SaasWalletSnapshot,
} from './utils/api';
import {
  fetchFirestoreUserProjectsResult,
  removeFirestoreUserProjectResult,
  subscribeFirestoreUserProjects,
  testFirestoreConnection,
  upsertFirestoreUserProjectResult,
} from './utils/firestoreProjects';
import { extractHtml, repairPreviewHtml } from './utils/htmlFixer';
import {
  downloadProjectZip,
  downloadSingleFile,
  extractProjectFiles,
  formatProjectFilesForCopy,
} from './utils/multiFileProject';
import {
  getPreviewStorageKey,
  isAllowedPreviewOrigin,
  isValidStorageMessage,
  loadPreviewStorageData,
  preparePreviewHtml,
  savePreviewStorageData,
} from './utils/previewBridge';
import {
  captureLegacySnapshotIfNeeded,
  createUserProject,
  deleteUserProject,
  getUserPreviewScope,
  isKnownNewSignupUser,
  loadDeletedProjectIds,
  loadSyncedProjectIds,
  loadUserProjects,
  markProjectSynced,
  markRecentSignupUid,
  migrateLegacyDataForUser,
  saveUserProjects,
} from './utils/projectStorage';
import './App.css';
import AdminDashboard from './components/AdminDashboard';
import AICodeEditor from './components/AICodeEditor';
import AutoDeveloper from './components/AutoDeveloper';
import BrandLogo from './components/BrandLogo';
import BusinessLauncher from './components/BusinessLauncher';
import HomeFaqSection from './components/HomeFaqSection';
import LanguageToggle from './components/LanguageToggle';
import LeadManager from './components/LeadManager';
import LivePreviewFrame from './components/LivePreviewFrame';
import PlansAndCreditsView from './components/PlansAndCreditsView';
import PosterLogoMaker from './components/PosterLogoMaker';
import ProjectFilesBar from './components/ProjectFilesBar';
import RudraDashboard from './components/RudraDashboard';
import SocialMediaCreator from './components/SocialMediaCreator';
import StatusAlert from './components/StatusAlert';
import Terminal from './components/Terminal';
import UpcomingModuleView from './components/UpcomingModuleView';
import WhatsAppMarketing from './components/WhatsAppMarketing';
import { RUDRA_MODULES, type RudraModuleDef, type RudraModuleId } from './config/moduleRegistry';
import { useLanguage } from './i18n/LanguageContext';
import type { SavedProject } from './types';

// Snapshot any legacy pre-UID projects/email before onAuthStateChanged updates rudraUser
captureLegacySnapshotIfNeeded();

type WorkspaceTab =
  | 'dashboard'
  | 'studio'
  | 'autodev'
  | 'editor'
  | 'terminal'
  | 'projects'
  | 'poster-maker'
  | 'social-creator'
  | 'business-launcher'
  | 'whatsapp-marketing'
  | 'lead-manager'
  | 'module'
  | 'plans'
  | 'admin';

type FeatureDef = {
  id: string;
  label: string;
  subtitle: string;
  targetTab: WorkspaceTab;
  icon: typeof Globe;
};

const PLATFORM_FEATURES: FeatureDef[] = [
  {
    id: 'Create Website',
    label: 'Create Website',
    subtitle: 'रेस्पॉन्सिव वेबसाइट और लैंडिंग पेज बनाएं',
    targetTab: 'studio',
    icon: Globe,
  },
  {
    id: 'Create App',
    label: 'Create App',
    subtitle: 'इंटरैक्टिव वेब ऐप और टूल्स तैयार करें',
    targetTab: 'studio',
    icon: Smartphone,
  },
  {
    id: 'Code Generator',
    label: 'Code Generator',
    subtitle: 'साफ और पूरा प्रोग्रामिंग कोड लिखवाएं',
    targetTab: 'studio',
    icon: Cpu,
  },
  {
    id: 'Bug Fixer',
    label: 'Bug Fixer',
    subtitle: 'कोड की गलतियां पकड़ें और ठीक करें',
    targetTab: 'studio',
    icon: Bug,
  },
  {
    id: 'Voice Command',
    label: 'Voice Command',
    subtitle: 'हिंदी में बोलकर AI को निर्देश दें',
    targetTab: 'studio',
    icon: Mic,
  },
  {
    id: 'AI Auto Developer',
    label: 'AI Auto Developer',
    subtitle: 'ऑटोमैटिक बिल्ड, अपडेट और लाइव प्रीव्यू',
    targetTab: 'autodev',
    icon: Zap,
  },
  {
    id: 'AI Code Editor',
    label: 'AI Code Editor',
    subtitle: 'मौजूदा कोड पेस्ट करें और AI से बदलें',
    targetTab: 'editor',
    icon: Code2,
  },
  {
    id: 'Terminal',
    label: 'Terminal',
    subtitle: 'कमांड-लाइन से प्रोजेक्ट और AI चलाएँ',
    targetTab: 'terminal',
    icon: TerminalIcon,
  },
  {
    id: 'My Projects',
    label: 'My Projects',
    subtitle: 'Cloud Firestore में सेव प्रोजेक्ट देखें',
    targetTab: 'projects',
    icon: FolderKanban,
  },
];

const WORKSPACE_TAB_TITLES: Record<WorkspaceTab, string> = {
  dashboard: 'Dashboard',
  studio: 'AI Prompt Studio',
  autodev: 'AI Auto Developer',
  editor: 'AI Code Editor',
  terminal: 'Developer Terminal',
  projects: 'My Projects',
  'poster-maker': 'AI Poster & Logo Maker',
  'social-creator': 'AI Social Media Content Creator',
  'business-launcher': 'AI Business Launcher',
  'whatsapp-marketing': 'WhatsApp Marketing Assistant',
  'lead-manager': 'RUDRA LEAD MANAGER',
  module: 'Module Roadmap',
  plans: 'Plans & AI Credits',
  admin: 'Admin Dashboard',
};

type RudraUser = {
  uid: string;
  name: string;
  email: string | null;
};

type ChatTurn = {
  role: 'user' | 'assistant';
  text: string;
};

type ToastMessage = {
  type: 'ok' | 'err' | 'info';
  text: string;
} | null;

function readStoredRudraUser(): RudraUser | null {
  try {
    const parsed = JSON.parse(localStorage.getItem('rudraUser') || 'null') as
      | Partial<RudraUser>
      | null;
    if (
      parsed &&
      typeof parsed.uid === 'string' &&
      parsed.uid.trim().length > 0 &&
      typeof parsed.name === 'string'
    ) {
      return {
        uid: parsed.uid.trim(),
        name: parsed.name,
        email: typeof parsed.email === 'string' ? parsed.email : null,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export default function App() {
  const { lang, t, syncLanguageForUser } = useLanguage();
  const [user, setUser] = useState<RudraUser | null>(() => readStoredRudraUser());
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('dashboard');
  const [activeModuleId, setActiveModuleId] = useState<RudraModuleId | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [walletData, setWalletData] = useState<SaasWalletSnapshot | null>(null);
  const [walletLoading, setWalletLoading] = useState(false);
  const [verificationSending, setVerificationSending] = useState(false);

  const walletRetryRef = useRef<number | null>(null);

  const refreshWallet = useCallback(async (forceRefresh = false, isRetry = false) => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      setWalletData(null);
      return;
    }
    const targetUid = currentUser.uid;
    setWalletLoading(true);
    try {
      if (forceRefresh) {
        try {
          await currentUser.reload();
        } catch {
          // Proceed with token refresh even if profile reload fails transiently
        }
      }
      let snap = await fetchMyWallet(forceRefresh);
      if (!forceRefresh && !snap.isAdmin && snap.adminHint) {
        try {
          await currentUser.reload();
          snap = await fetchMyWallet(true);
        } catch {
          // Keep server response with adminHint if reload fails
        }
      }
      if (activeUidRef.current === targetUid || auth.currentUser?.uid === targetUid) {
        setWalletData(snap);
      }
    } catch {
      if (!isRetry && auth.currentUser?.uid === targetUid) {
        if (walletRetryRef.current) window.clearTimeout(walletRetryRef.current);
        walletRetryRef.current = window.setTimeout(() => {
          walletRetryRef.current = null;
          void refreshWallet(forceRefresh, true);
        }, 800);
      }
    } finally {
      setWalletLoading(false);
    }
  }, []);

  const handleSendVerificationEmail = useCallback(async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) return;
    setVerificationSending(true);
    try {
      try {
        await currentUser.reload();
      } catch {
        // Continue to verification send attempt
      }
      if (currentUser.emailVerified) {
        await refreshWallet(true);
        showToast({
          type: 'ok',
          text: t({
            hi: 'आपका ईमेल पहले ही Verify हो चुका है — Admin स्थिति रिफ्रेश कर दी गई।',
            en: 'Your email is already verified — admin status has been refreshed.',
          }),
        });
        return;
      }
      await sendEmailVerification(currentUser);
      showToast({
        type: 'ok',
        text: t({
          hi: `${currentUser.email || 'आपके ईमेल'} पर Firebase Verification लिंक भेज दिया गया है। Gmail (Inbox और Spam) में लिंक खोलकर Verify करें, फिर "Verify के बाद Refresh करें" दबाएँ।`,
          en: `Verification email sent to ${currentUser.email || 'your email'}. Open the link in Gmail (check Inbox & Spam), then tap "Refresh After Verify".`,
        }),
      });
    } catch (err) {
      showToast({
        type: 'err',
        text: mapFirebaseAuthError(
          err,
          t({
            hi: 'Verification ईमेल भेजने में समस्या आई। कृपया थोड़ी देर में पुनः प्रयास करें।',
            en: 'Could not send verification email. Please try again shortly.',
          })
        ),
      });
    } finally {
      setVerificationSending(false);
    }
  }, [refreshWallet, t]);

  useEffect(() => {
    return () => {
      if (walletRetryRef.current) {
        window.clearTimeout(walletRetryRef.current);
      }
    };
  }, []);

  type AuthMode = 'login' | 'signup' | 'reset';
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [message, setMessage] = useState('');
  const [reply, setReply] = useState(
    'नमस्ते! मैं RUDRA AI DEVELOPER हूँ। बताइए, आप क्या बनाना चाहते हैं?'
  );
  const [copyStatus, setCopyStatus] = useState('');
  const [listening, setListening] = useState(false);

  const [loading, setLoading] = useState(false);
  const [studioError, setStudioError] = useState<{
    message: string;
    hint?: string;
    isCopyrightBlocked: boolean;
  } | null>(null);
  const [selectedFeature, setSelectedFeature] = useState('');
  const [previewHtml, setPreviewHtml] = useState('');
  const [mainPreviewMode, setMainPreviewMode] = useState<'desktop' | 'mobile'>('desktop');
  const [mainPreviewKey, setMainPreviewKey] = useState(0);
  const [mainPreviewErrors, setMainPreviewErrors] = useState<string[]>([]);
  const [mainPreviewSaveNotice, setMainPreviewSaveNotice] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [history, setHistory] = useState<ChatTurn[]>([]);
  const [autoDevExternal, setAutoDevExternal] = useState<{
    html: string;
    rawAnswer?: string;
    title: string;
    projectId?: number;
    nonce: number;
  } | null>(null);

  const [projects, setProjects] = useState<SavedProject[]>(() => {
    const initialUser = readStoredRudraUser();
    return initialUser?.uid ? loadUserProjects(initialUser.uid) : [];
  });
  const [projectSearch, setProjectSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [authReady, setAuthReady] = useState(false);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectsError, setProjectsError] = useState('');
  const [toast, setToast] = useState<ToastMessage>(null);

  const activeUidRef = useRef<string | null>(user?.uid ?? null);

  useEffect(() => {
    if (!authReady) return;
    if (user?.uid && auth.currentUser?.uid === user.uid) {
      void refreshWallet();
    } else if (!user?.uid) {
      setWalletData(null);
    }
  }, [authReady, user?.uid, refreshWallet]);
  const snapshotUnsubRef = useRef<(() => void) | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const studioPromptRef = useRef<HTMLTextAreaElement | null>(null);

  const mainPreviewStorageKey = getPreviewStorageKey(
    getUserPreviewScope(user?.uid, 'main')
  );

  const showToast = useCallback((next: ToastMessage) => {
    setToast(next);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    if (next) {
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
      }, 4500);
    }
  }, []);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    function handlePreviewMessage(event: MessageEvent) {
      if (!isAllowedPreviewOrigin(event.origin)) return;
      if (isValidStorageMessage(event.data, mainPreviewStorageKey)) {
        savePreviewStorageData(mainPreviewStorageKey, event.data.data);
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
        msg.storageKey === mainPreviewStorageKey
      ) {
        setMainPreviewErrors([]);
        setMainPreviewKey((k) => k + 1);
        return;
      }
      if (
        msg &&
        msg.source === 'rudra-preview-error' &&
        msg.storageKey === mainPreviewStorageKey &&
        typeof msg.message === 'string'
      ) {
        const cleanMsg = msg.message.slice(0, 500);
        setMainPreviewErrors((prev) =>
          prev.includes(cleanMsg) ? prev : [...prev.slice(-4), cleanMsg]
        );
        return;
      }
      if (
        msg &&
        msg.source === 'rudra-preview-nav' &&
        msg.storageKey === mainPreviewStorageKey &&
        msg.found === false &&
        typeof msg.slug === 'string'
      ) {
        const navErr = `Navigation target "#${msg.slug.slice(0, 80)}" इस पेज में नहीं मिला।`;
        setMainPreviewErrors((prev) =>
          prev.includes(navErr) ? prev : [...prev.slice(-4), navErr]
        );
      }
    }
    window.addEventListener('message', handlePreviewMessage);
    return () => window.removeEventListener('message', handlePreviewMessage);
  }, [mainPreviewStorageKey]);

  const preparedPreviewHtml = useMemo(
    () =>
      preparePreviewHtml(
        previewHtml,
        mainPreviewStorageKey,
        loadPreviewStorageData(mainPreviewStorageKey)
      ),
    [previewHtml, mainPreviewKey, mainPreviewStorageKey]
  );

  useEffect(() => {
    void testFirestoreConnection();
  }, []);

  const syncProjectsWithCloud = useCallback(async (uid: string) => {
    if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) {
      setProjectsLoading(false);
      setProjectsError('Firebase Login सत्र सक्रिय नहीं है — कृपया दोबारा Login करें।');
      return;
    }
    setProjectsLoading(true);
    setProjectsError('');

    const { projects: cloudProjects, error } = await fetchFirestoreUserProjectsResult(uid);
    if (activeUidRef.current !== uid) return;

    if (error || !cloudProjects) {
      setProjectsLoading(false);
      setProjectsError(
        error
          ? `Cloud Projects लोड करने में समस्या: ${error}`
          : 'Cloud Projects लोड नहीं हो सके।'
      );
      return;
    }

    const deletedIds = loadDeletedProjectIds(uid);
    const syncedIds = loadSyncedProjectIds(uid);
    const currentLocal = loadUserProjects(uid);
    const mergedMap = new Map<number, SavedProject>();
    const pendingJobs: Array<Promise<unknown>> = [];
    const pendingErrors: string[] = [];

    for (const item of cloudProjects) {
      if (item.ownerUid !== uid) continue;
      if (deletedIds.has(item.id)) {
        pendingJobs.push(
          removeFirestoreUserProjectResult(uid, item.id).then((res) => {
            if (!res.ok && res.error) pendingErrors.push(res.error);
          })
        );
        continue;
      }
      mergedMap.set(item.id, item);
      markProjectSynced(uid, item.id);
    }

    for (const item of currentLocal) {
      if (item.ownerUid !== uid || deletedIds.has(item.id)) continue;
      const cloudItem = mergedMap.get(item.id);
      if (!cloudItem) {
        if (syncedIds.has(item.id)) {
          continue;
        }
        mergedMap.set(item.id, item);
        pendingJobs.push(
          upsertFirestoreUserProjectResult(uid, item, true).then((res) => {
            if (res.ok) {
              markProjectSynced(uid, item.id);
            } else if (res.error) {
              pendingErrors.push(res.error);
            }
          })
        );
      } else {
        const localMs = item.updatedAt ? Date.parse(item.updatedAt) : 0;
        const cloudMs = cloudItem.updatedAt ? Date.parse(cloudItem.updatedAt) : 0;
        if (Number.isFinite(localMs) && localMs > (Number.isFinite(cloudMs) ? cloudMs : 0)) {
          mergedMap.set(item.id, item);
          pendingJobs.push(
            upsertFirestoreUserProjectResult(uid, item, false).then((res) => {
              if (res.ok) {
                markProjectSynced(uid, item.id);
              } else if (res.error) {
                pendingErrors.push(res.error);
              }
            })
          );
        }
      }
    }

    const merged = Array.from(mergedMap.values()).sort((a, b) => b.id - a.id);
    saveUserProjects(uid, merged);
    setProjects(merged);
    setProjectsLoading(false);

    if (pendingJobs.length > 0) {
      await Promise.allSettled(pendingJobs);
      if (activeUidRef.current === uid && pendingErrors.length > 0) {
        setProjectsError(
          `कुछ स्थानीय प्रोजेक्ट Cloud से Sync नहीं हो सके: ${pendingErrors[0]}`
        );
      }
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setAuthReady(true);

      if (firebaseUser) {
        const uid = firebaseUser.uid;
        if (activeUidRef.current !== uid) {
          activeUidRef.current = uid;
          setMessage('');
          setCopyStatus('');
          setSelectedFeature('');
          setPreviewHtml('');
          setMainPreviewErrors([]);
          setMainPreviewSaveNotice(null);
          setHistory([]);
          setAutoDevExternal(null);
          setProjectsError('');
          setProjectSearch('');
          setProjectFilter('all');
          setReply('नमस्ते! मैं RUDRA AI DEVELOPER हूँ। बताइए, आप क्या बनाना चाहते हैं?');
        }

        const isNewAccount = isKnownNewSignupUser(uid, firebaseUser.metadata);
        migrateLegacyDataForUser({
          uid,
          email: firebaseUser.email,
          isNewAccount,
        });

        const localUidProjects = loadUserProjects(uid);
        setProjects(localUidProjects);

        const profile: RudraUser = {
          uid,
          name: firebaseUser.displayName || 'RUDRA User',
          email: firebaseUser.email,
        };
        localStorage.setItem('rudraUser', JSON.stringify(profile));
        setUser(profile);
        syncLanguageForUser(uid);

        void syncProjectsWithCloud(uid);
        void refreshWallet();
      } else {
        activeUidRef.current = null;
        localStorage.removeItem('rudraUser');
        setUser(null);
        setWalletData(null);
        syncLanguageForUser(null);
        setActiveTab('dashboard');
        setActiveModuleId(null);
        setMobileMenuOpen(false);
        setProjects([]);
        setProjectsLoading(false);
        setProjectsError('');
        setAutoDevExternal(null);
        setPreviewHtml('');
        setMainPreviewErrors([]);
        setMainPreviewSaveNotice(null);
        setHistory([]);
        setMessage('');
        setCopyStatus('');
        setSelectedFeature('');
      }
    });
    return () => unsubscribe();
  }, [syncProjectsWithCloud, syncLanguageForUser, refreshWallet]);

  useEffect(() => {
    const uid = user?.uid;
    if (!authReady || !uid || !auth.currentUser || auth.currentUser.uid !== uid) {
      return;
    }

    const unsubscribe = subscribeFirestoreUserProjects(
      uid,
      (cloudProjects, meta) => {
        if (activeUidRef.current !== uid) return;
        const deletedIds = loadDeletedProjectIds(uid);
        const syncedIds = loadSyncedProjectIds(uid);
        const currentLocal = loadUserProjects(uid);
        const mergedMap = new Map<number, SavedProject>();

        for (const item of cloudProjects) {
          if (item.ownerUid === uid && !deletedIds.has(item.id)) {
            mergedMap.set(item.id, item);
            if (!meta.hasPendingWrites && !meta.fromCache) {
              markProjectSynced(uid, item.id);
            }
          }
        }
        for (const item of currentLocal) {
          if (
            item.ownerUid === uid &&
            !deletedIds.has(item.id) &&
            !syncedIds.has(item.id) &&
            !mergedMap.has(item.id)
          ) {
            mergedMap.set(item.id, item);
          }
        }

        const merged = Array.from(mergedMap.values()).sort((a, b) => b.id - a.id);
        saveUserProjects(uid, merged);
        setProjects(merged);
      },
      (errMsg) => {
        setProjectsError(`Cloud Projects सिंक करने में समस्या: ${errMsg}`);
      }
    );
    snapshotUnsubRef.current = unsubscribe;

    return () => {
      unsubscribe();
      if (snapshotUnsubRef.current === unsubscribe) {
        snapshotUnsubRef.current = null;
      }
    };
  }, [authReady, user?.uid]);

  function switchAuthMode(nextMode: 'login' | 'signup' | 'reset') {
    setAuthMode(nextMode);
    setAuthError('');
    setAuthNotice('');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
  }

  async function handlePasswordReset() {
    setAuthError('');
    setAuthNotice('');

    if (!isFirebaseApiKeyConfigured) {
      setAuthError(
        'Firebase API Key सेट नहीं है। Settings > Secrets में VITE_FIREBASE_API_KEY जोड़ें।'
      );
      return;
    }

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setAuthError('Password Reset लिंक पाने के लिए अपना Email पता लिखें।');
      return;
    }
    if (!isValidEmailFormat(cleanEmail)) {
      setAuthError('कृपया एक मान्य (Valid) Email पता लिखें।');
      return;
    }

    setAuthLoading(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setAuthNotice(
        `${cleanEmail} पर Password Reset लिंक भेज दिया गया है। कृपया अपना Inbox और Spam फ़ोल्डर जाँचें।`
      );
    } catch (error: unknown) {
      setAuthError(
        mapFirebaseAuthError(
          error,
          'Password Reset ईमेल नहीं भेजा जा सका। कृपया थोड़ी देर बाद प्रयास करें।'
        )
      );
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleAuth() {
    if (authMode === 'reset') {
      await handlePasswordReset();
      return;
    }

    setAuthError('');
    setAuthNotice('');

    if (!isFirebaseApiKeyConfigured) {
      setAuthError(
        'Firebase API Key सेट नहीं है। Settings > Secrets में VITE_FIREBASE_API_KEY जोड़ें।'
      );
      return;
    }

    const cleanEmail = email.trim();
    if (!cleanEmail || !password.trim()) {
      setAuthError('Email और Password दोनों भरें।');
      return;
    }

    if (!isValidEmailFormat(cleanEmail)) {
      setAuthError('कृपया एक मान्य (Valid) Email पता लिखें।');
      return;
    }

    if (authMode === 'signup') {
      if (!name.trim()) {
        setAuthError('अपना पूरा नाम लिखें।');
        return;
      }
      if (password.length < 6) {
        setAuthError('Password कम से कम 6 अक्षर का होना चाहिए।');
        return;
      }
      if (password !== confirmPassword) {
        setAuthError('Password और Confirm Password मेल नहीं खा रहे हैं।');
        return;
      }
    }

    setAuthLoading(true);

    try {
      let profile: RudraUser;

      if (authMode === 'signup') {
        const result = await createUserWithEmailAndPassword(
          auth,
          cleanEmail,
          password
        );

        markRecentSignupUid(result.user.uid);

        await updateProfile(result.user, {
          displayName: name.trim(),
        });

        profile = {
          uid: result.user.uid,
          name: name.trim(),
          email: result.user.email,
        };
      } else {
        const result = await signInWithEmailAndPassword(
          auth,
          cleanEmail,
          password
        );

        profile = {
          uid: result.user.uid,
          name: result.user.displayName || 'RUDRA User',
          email: result.user.email,
        };
      }

      activeUidRef.current = profile.uid;
      localStorage.setItem('rudraUser', JSON.stringify(profile));
      setUser(profile);
      setProjects(loadUserProjects(profile.uid));
      setName('');
      setEmail('');
      setPassword('');
      setConfirmPassword('');
      setShowPassword(false);
      setShowConfirmPassword(false);
      setAuthMode('login');
      setActiveTab('dashboard');
      void refreshWallet(true);
      showToast({
        type: 'ok',
        text:
          authMode === 'signup'
            ? `अकाउंट बन गया! स्वागत है, ${profile.name}।`
            : `स्वागत है, ${profile.name}! Cloud Workspace तैयार है।`,
      });
    } catch (error: unknown) {
      setAuthError(
        mapFirebaseAuthError(error, 'Login में समस्या हुई। कृपया दोबारा प्रयास करें।')
      );
    } finally {
      setAuthLoading(false);
    }
  }

  async function logout() {
    try {
      snapshotUnsubRef.current?.();
      snapshotUnsubRef.current = null;
      await signOut(auth);
      activeUidRef.current = null;
      localStorage.removeItem('rudraUser');
      setUser(null);
      setActiveTab('dashboard');
      setAuthMode('login');
      setAuthError('');
      setAuthNotice('आप सफलतापूर्वक Logout हो गए हैं।');
      setProjects([]);
      setAutoDevExternal(null);
      setReply('आप सफलतापूर्वक Logout हो गए हैं।');
      setMessage('');
      setPreviewHtml('');
      setMainPreviewErrors([]);
      setMainPreviewSaveNotice(null);
      setHistory([]);
      setCopyStatus('');
      setSelectedFeature('');
      setToast(null);
    } catch {
      setAuthError('Logout नहीं हो पाया।');
    }
  }

  async function saveProject(
    promptText: string,
    answerText: string,
    featureName?: string
  ): Promise<{ ok: boolean; error?: string }> {
    const uid = auth.currentUser?.uid || user?.uid;
    if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) {
      const errMsg = 'प्रोजेक्ट सेव करने के लिए कृपया फिर से Firebase Login करें।';
      setProjectsError(errMsg);
      showToast({ type: 'err', text: errMsg });
      return { ok: false, error: errMsg };
    }

    setProjectsError('');
    const { project, projects: updatedProjects } = createUserProject(uid, {
      title: promptText.slice(0, 45),
      prompt: promptText,
      answer: answerText,
      feature: featureName || selectedFeature || 'AI Developer',
    });

    setProjects(updatedProjects);
    const res = await upsertFirestoreUserProjectResult(uid, project, true);
    if (res.ok) {
      markProjectSynced(uid, project.id);
      showToast({
        type: 'ok',
        text: `"${project.title}" My Projects और Cloud में सेव हो गया।`,
      });
      return { ok: true };
    }
    const errMsg = res.error || 'Unknown Cloud sync error';
    setProjectsError(`Cloud में प्रोजेक्ट सेव करने में समस्या: ${errMsg}`);
    showToast({ type: 'err', text: `Cloud सेव त्रुटि: ${errMsg}` });
    return { ok: false, error: errMsg };
  }

  async function saveMainPreviewToProjects() {
    if (!previewHtml.trim()) return;
    setMainPreviewSaveNotice(null);
    const titleMatch = previewHtml.match(/<title[^>]*>([^<]+)<\/title>/i);
    const titleText =
      message.trim().slice(0, 45) ||
      titleMatch?.[1]?.trim().slice(0, 45) ||
      'Live Website Preview';
    const studioFiles = extractProjectFiles(reply);
    const answerToSave =
      studioFiles.length > 1
        ? formatProjectFilesForCopy(studioFiles, previewHtml)
        : `\`\`\`html\n${previewHtml}\n\`\`\``;
    const res = await saveProject(
      titleText,
      answerToSave,
      selectedFeature || 'Live Preview'
    );
    if (res.ok) {
      setMainPreviewSaveNotice({
        type: 'ok',
        text: 'प्रोजेक्ट My Projects और Cloud में सेव हो गया।',
      });
    } else {
      setMainPreviewSaveNotice({
        type: 'err',
        text: `Cloud में प्रोजेक्ट सेव नहीं हो सका: ${res.error || 'Unknown error'}`,
      });
    }
  }

  async function sendCommand(text?: string) {
    const userMessage = (text ?? message).trim();

    if (!userMessage || loading) return;

    const previousReply = reply;
    if (text !== undefined && message !== text) {
      setMessage(text);
    }
    setStudioError(null);
    setCopyStatus('');
    setMainPreviewSaveNotice(null);
    setLoading(true);

    try {
      const answer = await callRudraChatApi({
        message: userMessage,
        feature: selectedFeature || 'AI Developer',
        history,
      });

      setMessage('');
      setReply(answer);
      setHistory((prev) => [
        ...prev.slice(-6),
        { role: 'user', text: userMessage },
        { role: 'assistant', text: answer },
      ]);

      const html = extractHtml(answer);
      if (html) {
        setMainPreviewErrors([]);
        setPreviewHtml(html);
        setMainPreviewKey((k) => k + 1);
      }

      await saveProject(userMessage, answer);
    } catch (error: unknown) {
      const isCopyright = isCopyrightRecitationError(error);
      const rawMsg = error instanceof Error ? error.message : 'Unknown error';
      const hint = error instanceof RudraApiError ? error.hint : undefined;

      // Preserve user's original prompt & prior working workspace state on error
      setMessage((current) => (current.trim() ? current : userMessage));
      setReply(previousReply);
      setStudioError({
        message: rawMsg,
        hint,
        isCopyrightBlocked: isCopyright,
      });
      showToast({ type: 'err', text: rawMsg });
    } finally {
      setLoading(false);
    }
  }

  function startVoice() {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const browser = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onstart: () => void;
        onend: () => void;
        onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: (event: { error?: string }) => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onstart: () => void;
        onend: () => void;
        onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: (event: { error?: string }) => void;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechRecognition =
      browser.SpeechRecognition || browser.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setReply('आपके Browser में Voice Command उपलब्ध नहीं है। कृपया Chrome या Edge का उपयोग करें।');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'hi-IN';
    recognition.continuous = false;
    recognition.interimResults = false;
    recognitionRef.current = recognition;

    recognition.onstart = () => {
      setListening(true);
      setReply('मैं आपकी आवाज सुन रहा हूँ... हिंदी में बोलें।');
    };

    recognition.onresult = (event) => {
      const spokenText = event.results[0]?.[0]?.transcript || '';
      setListening(false);
      if (spokenText.trim()) {
        setMessage(spokenText);
        void sendCommand(spokenText);
      }
    };

    recognition.onerror = (event) => {
      setListening(false);
      if (event.error === 'not-allowed') {
        setReply('Microphone की अनुमति नहीं मिली। कृपया ब्राउज़र में Mic permission दें।');
      } else {
        setReply('आवाज सुनने में समस्या हुई। दोबारा कोशिश करें।');
      }
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognition.start();
  }

  const studioFiles = useMemo(() => extractProjectFiles(reply), [reply]);

  async function copyCode() {
    setCopyStatus('');
    try {
      const textToCopy =
        studioFiles.length > 1
          ? formatProjectFilesForCopy(studioFiles, reply)
          : studioFiles.length === 1
            ? studioFiles[0].content
            : reply;
      await navigator.clipboard.writeText(textToCopy);
      setCopyStatus(
        studioFiles.length > 1
          ? `सभी ${studioFiles.length} फाइलें Copy हो गईं!`
          : 'Code Copy हो गया!'
      );
      showToast({
        type: 'ok',
        text:
          studioFiles.length > 1
            ? `सभी ${studioFiles.length} प्रोजेक्ट फाइलें Clipboard पर Copy हो गईं।`
            : 'Code Clipboard पर Copy हो गया।',
      });
    } catch {
      setCopyStatus('Code Copy नहीं हो पाया।');
    }
  }

  async function downloadCode() {
    if (studioFiles.length > 1) {
      const titleMatch = previewHtml.match(/<title[^>]*>([^<]+)<\/title>/i);
      const baseName =
        message.trim() || titleMatch?.[1]?.trim() || selectedFeature || 'rudra-project';
      await downloadProjectZip(studioFiles, baseName);
      showToast({
        type: 'ok',
        text: `Multi-File Project (${studioFiles.length} फाइलें) ZIP के रूप में डाउनलोड शुरू हुआ।`,
      });
      return;
    }

    const rawContent = previewHtml || (studioFiles[0]?.content ?? reply);
    const isHtml =
      Boolean(previewHtml) || /<html[\s>]|<!doctype html/i.test(rawContent);
    const content = isHtml ? repairPreviewHtml(rawContent) : rawContent;
    downloadSingleFile(
      content,
      isHtml ? 'rudra-project.html' : 'rudra-code.txt',
      isHtml ? 'text/html;charset=utf-8' : 'text/plain;charset=utf-8'
    );
  }

  function downloadStudioSingleHtml() {
    if (!previewHtml) return;
    downloadSingleFile(
      repairPreviewHtml(previewHtml),
      'rudra-project.html',
      'text/html;charset=utf-8'
    );
  }

  function openProject(project: SavedProject) {
    setMessage(project.prompt);
    setReply(project.answer);
    setCopyStatus('');
    setMainPreviewErrors([]);
    setMainPreviewSaveNotice(null);

    const html = extractHtml(project.answer);
    setPreviewHtml(html);
    setMainPreviewKey((k) => k + 1);
    setActiveTab('studio');

    window.setTimeout(() => {
      document
        .getElementById(html ? 'preview-section' : 'reply-section')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }

  async function deleteProject(id: number) {
    if (!user?.uid || !auth.currentUser || auth.currentUser.uid !== user.uid) {
      const msg = 'प्रोजेक्ट हटाने के लिए कृपया फिर से Login करें।';
      setProjectsError(msg);
      showToast({ type: 'err', text: msg });
      return;
    }

    setProjectsError('');
    const updated = deleteUserProject(user.uid, id);
    setProjects(updated);
    const res = await removeFirestoreUserProjectResult(user.uid, id);
    if (res.ok) {
      showToast({ type: 'info', text: 'प्रोजेक्ट हटा दिया गया।' });
    } else if (res.error) {
      const msg = `Cloud से प्रोजेक्ट हटाने में समस्या: ${res.error}`;
      setProjectsError(msg);
      showToast({ type: 'err', text: msg });
    }
  }

  function selectFeature(featureDef: FeatureDef) {
    setSelectedFeature(featureDef.id);
    setCopyStatus('');
    setActiveModuleId(null);
    setMobileMenuOpen(false);
    setActiveTab(featureDef.targetTab);

    if (featureDef.id === 'Voice Command') {
      startVoice();
      return;
    }

    if (featureDef.targetTab === 'studio') {
      setReply(
        `आपने चुना: ${featureDef.label}\nअब अपना निर्देश लिखें या Voice Command दबाएँ।`
      );
      window.setTimeout(() => {
        document
          .getElementById('prompt-section')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  }

  function openPlatformModule(mod: RudraModuleDef) {
    setMobileMenuOpen(false);
    if (mod.id === 'web-app-builder' && mod.status === 'live') {
      setActiveModuleId(null);
      setActiveTab('autodev');
      return;
    }
    if (mod.id === 'poster-logo-maker' && mod.status === 'live') {
      setActiveModuleId(null);
      setActiveTab('poster-maker');
      return;
    }
    if (mod.id === 'social-media-creator' && mod.status === 'live') {
      setActiveModuleId(null);
      setActiveTab('social-creator');
      return;
    }
    if (mod.id === 'business-launcher' && mod.status === 'live') {
      setActiveModuleId(null);
      setActiveTab('business-launcher');
      return;
    }
    if (mod.id === 'whatsapp-marketing' && mod.status === 'live') {
      setActiveModuleId(null);
      setActiveTab('whatsapp-marketing');
      return;
    }
    setActiveModuleId(mod.id);
    setActiveTab('module');
  }

  const visibleProjects = useMemo(
    () =>
      projects.filter(
        (p) => !user?.uid || !p.ownerUid || p.ownerUid === user.uid
      ),
    [projects, user?.uid]
  );

  const projectHtmlMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const project of visibleProjects) {
      const html = extractHtml(project.answer);
      if (html) map.set(project.id, html);
    }
    return map;
  }, [visibleProjects]);

  const filteredProjects = useMemo(() => {
    const q = projectSearch.trim().toLowerCase();
    return visibleProjects.filter((p) => {
      const matchesFilter =
        projectFilter === 'all' ||
        (p.feature || '').toLowerCase().includes(projectFilter.toLowerCase());
      if (!matchesFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.prompt.toLowerCase().includes(q) ||
        (p.feature || '').toLowerCase().includes(q)
      );
    });
  }, [visibleProjects, projectSearch, projectFilter]);

  if (!user) {
    const isSignupMode = authMode === 'signup';
    const isResetMode = authMode === 'reset';

    const focusAuthPanel = (mode: 'login' | 'signup') => {
      switchAuthMode(mode);
      requestAnimationFrame(() => {
        const panel = document.getElementById('auth-panel');
        panel?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const targetInput = document.getElementById(
          mode === 'signup' ? 'auth-name' : 'auth-email'
        );
        targetInput?.focus();
      });
    };

    return (
      <main className="min-h-[100svh] bg-[#090d16] text-slate-100 px-4 py-5 sm:py-8">
        <div className="w-full max-w-5xl mx-auto space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-medium text-slate-400">
              RUDRA AI – Create • Grow • Earn
            </span>
            <LanguageToggle />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <section className="lg:col-span-6 rounded-2xl border border-slate-800 bg-[#0f1624] p-6 sm:p-8 flex flex-col justify-between min-w-0">
              <div>
                <BrandLogo size="lg" />
                <h1 className="mt-4 text-2xl sm:text-3xl font-bold text-slate-50 leading-tight text-balance">
                  RUDRA AI DEVELOPER – AI Website Builder &amp; Code Generator
                </h1>
                <p className="mt-3 text-sm sm:text-base text-slate-300 leading-relaxed">
                  <strong>RUDRA AI DEVELOPER</strong> एक AI-powered website और software development प्लेटफॉर्म तथा Hindi AI Coding Assistant है — जहाँ आप अपने विचार लिखकर या हिंदी में बोलकर वेबसाइट, वेब ऐप और पूरा कोड बना सकते हैं, तुरंत Live Preview देख सकते हैं और अपने प्रोजेक्ट Cloud में सुरक्षित रख सकते हैं।
                </p>

                <div className="mt-5 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => focusAuthPanel('signup')}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    <Rocket className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>AI Developer अभी आज़माएँ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => focusAuthPanel('login')}
                    className="inline-flex items-center justify-center min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-700 bg-[#151e30] hover:border-slate-500 text-slate-200 text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Login करें
                  </button>
                </div>

                <nav
                  aria-label="Homepage sections"
                  className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm"
                >
                  <a
                    href="#features-heading"
                    className="inline-flex items-center min-h-[36px] text-blue-400 hover:text-blue-300 underline underline-offset-4 transition-colors"
                  >
                    मुख्य फीचर्स देखें
                  </a>
                  <a
                    href="#about-section"
                    className="inline-flex items-center min-h-[36px] text-blue-400 hover:text-blue-300 underline underline-offset-4 transition-colors"
                  >
                    About
                  </a>
                  <a
                    href="#faq-section"
                    className="inline-flex items-center min-h-[36px] text-blue-400 hover:text-blue-300 underline underline-offset-4 transition-colors"
                  >
                    FAQ देखें
                  </a>
                </nav>

                <div className="mt-6 space-y-3 border-t border-slate-800 pt-5">
                  <div className="flex items-start gap-3">
                    <Zap className="w-4 h-4 text-blue-400 mt-1 shrink-0" aria-hidden="true" />
                    <div>
                      <div className="text-sm font-semibold text-slate-200">AI Auto Developer &amp; AI Code Editor</div>
                      <div className="text-xs text-slate-400">
                        Desktop और Mobile Live Preview के साथ वेबसाइट व कोड तुरंत बनाएं और अपडेट करें
                      </div>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Cloud className="w-4 h-4 text-blue-400 mt-1 shrink-0" aria-hidden="true" />
                    <div>
                      <div className="text-sm font-semibold text-slate-200">Firebase UID Cloud Sync</div>
                      <div className="text-xs text-slate-400">
                        मोबाइल और डेस्कटॉप पर लॉग-इन करते ही आपके प्रोजेक्ट और ड्राफ्ट उपलब्ध
                      </div>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="w-4 h-4 text-blue-400 mt-1 shrink-0" aria-hidden="true" />
                    <div>
                      <div className="text-sm font-semibold text-slate-200">Firebase Auth &amp; Password Recovery</div>
                      <div className="text-xs text-slate-400">
                        सुरक्षित Email/Password Login, नया Sign Up और ईमेल से Password Reset
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-800 text-xs text-slate-500">
                सुरक्षित Firebase Authentication · सर्वर-साइड Gemini AI प्रॉक्सी
              </div>
            </section>

            <section
              id="auth-panel"
              className="lg:col-span-6 rounded-2xl border border-slate-800 bg-[#0f1624] p-6 sm:p-8 flex flex-col justify-center min-w-0"
            >
              {!isResetMode ? (
                <div
                  role="tablist"
                  aria-label="Authentication Mode"
                  className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#090d16] border border-slate-800 mb-5"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={authMode === 'login'}
                    onClick={() => switchAuthMode('login')}
                    className={`min-h-[42px] rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                      authMode === 'login'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Login
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'signup'}
                  onClick={() => switchAuthMode('signup')}
                  className={`min-h-[42px] rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                    authMode === 'signup'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Sign Up
                </button>
              </div>
            ) : (
              <div className="mb-4">
                <button
                  type="button"
                  onClick={() => switchAuthMode('login')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-400 hover:text-blue-300 cursor-pointer min-h-[36px]"
                >
                  <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Login पर वापस जाएँ</span>
                </button>
              </div>
            )}

            <div>
              <div className="flex items-center gap-2">
                {isResetMode && (
                  <KeyRound className="w-5 h-5 text-blue-400 shrink-0" aria-hidden="true" />
                )}
                <h2 className="text-xl sm:text-2xl font-bold text-slate-50">
                  {isResetMode
                    ? 'Reset Password'
                    : isSignupMode
                      ? 'Create Account'
                      : 'Welcome Back'}
                </h2>
              </div>
              <p className="mt-1 text-sm text-slate-400">
                {isResetMode
                  ? 'अपना रजिस्टर्ड Email लिखें — हम आपके ईमेल पर Password Reset लिंक भेजेंगे'
                  : isSignupMode
                    ? 'नया सुरक्षित डेवलपर अकाउंट बनाने के लिए विवरण भरें'
                    : 'अपने Cloud प्रोजेक्ट और Dashboard खोलने के लिए लॉग-इन करें'}
              </p>
            </div>

            {!isFirebaseApiKeyConfigured && (
              <StatusAlert
                variant="warning"
                message="Firebase Login चलाने के लिए Settings > Secrets में VITE_FIREBASE_API_KEY सेट होना आवश्यक है।"
                className="mt-4"
              />
            )}

            {authNotice && (
              <StatusAlert variant="success" message={authNotice} className="mt-4" />
            )}

            <form
              className="mt-5 space-y-3.5"
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                void handleAuth();
              }}
            >
              {isSignupMode && (
                <div>
                  <label htmlFor="auth-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                    आपका नाम
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    autoComplete="name"
                    placeholder="पूरा नाम लिखें"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#090d16] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#090d16] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
              </div>

              {!isResetMode && (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label htmlFor="auth-password" className="block text-xs font-medium text-slate-300">
                      Password
                    </label>
                    {!isSignupMode && (
                      <button
                        type="button"
                        onClick={() => switchAuthMode('reset')}
                        className="text-xs font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
                      >
                        Forgot Password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={isSignupMode ? 'new-password' : 'current-password'}
                      placeholder="कम से कम 6 अक्षर"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#090d16] pl-3.5 pr-11 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Password छिपाएँ' : 'Password दिखाएँ'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              {isSignupMode && (
                <div>
                  <label htmlFor="auth-confirm-password" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <input
                      id="auth-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder="Password दोबारा लिखें"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#090d16] pl-3.5 pr-11 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      aria-label={showConfirmPassword ? 'Confirm Password छिपाएँ' : 'Confirm Password दिखाएँ'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              {authError && <StatusAlert variant="error" message={authError} />}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {authLoading && <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />}
                <span>
                  {authLoading
                    ? 'कृपया प्रतीक्षा करें...'
                    : isResetMode
                      ? 'Password Reset ईमेल भेजें'
                      : isSignupMode
                        ? 'Create Account'
                        : 'Login'}
                </span>
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="text-slate-400">
                {isResetMode
                  ? 'Password याद आ गया?'
                  : isSignupMode
                    ? 'पहले से अकाउंट है?'
                    : 'नया अकाउंट बनाना चाहते हैं?'}
              </span>
              <button
                type="button"
                onClick={() =>
                  switchAuthMode(
                    isResetMode ? 'login' : isSignupMode ? 'login' : 'signup'
                  )
                }
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-700 hover:border-slate-500 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                {isResetMode
                  ? 'Login करें'
                  : isSignupMode
                    ? 'Login करें'
                    : 'Create Account'}
              </button>
            </div>
            </section>
          </div>

          <section
            aria-labelledby="features-heading"
            className="rounded-2xl border border-slate-800 bg-[#0f1624] p-6 sm:p-8"
          >
            <div className="max-w-3xl">
              <h2
                id="features-heading"
                className="text-xl sm:text-2xl font-bold text-slate-50 leading-snug"
              >
                RUDRA AI DEVELOPER के मुख्य फीचर्स (Website Builder with AI)
              </h2>
              <p className="mt-2 text-sm sm:text-base text-slate-400 leading-relaxed">
                सरल हिंदी या English निर्देश देकर वेबसाइट, ऐप और कोड बनाने से लेकर उसे एडिट, डीबग और Live Preview करने तक — हर ज़रूरी टूल एक ही जगह पर उपलब्ध है।
              </p>
            </div>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <article className="rounded-xl border border-slate-800 bg-[#0b111d] p-4 sm:p-5">
                <Globe className="w-5 h-5 text-blue-400" aria-hidden="true" />
                <h3 className="mt-3 text-base font-semibold text-slate-100">
                  AI Website Builder
                </h3>
                <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">
                  रेस्पॉन्सिव वेबसाइट, लैंडिंग पेज और मल्टी-फाइल HTML, CSS और JavaScript प्रोजेक्ट तैयार करें — Desktop और Mobile दोनों के लिए।
                </p>
              </article>

              <article className="rounded-xl border border-slate-800 bg-[#0b111d] p-4 sm:p-5">
                <Smartphone className="w-5 h-5 text-blue-400" aria-hidden="true" />
                <h3 className="mt-3 text-base font-semibold text-slate-100">
                  AI App Builder
                </h3>
                <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">
                  इंटरैक्टिव वेब ऐप और यूटिलिटी टूल्स बनाएँ। AI Auto Developer की मदद से एक निर्देश में नया प्रोजेक्ट बिल्ड या पुराना प्रोजेक्ट अपडेट करें।
                </p>
              </article>

              <article className="rounded-xl border border-slate-800 bg-[#0b111d] p-4 sm:p-5">
                <Cpu className="w-5 h-5 text-blue-400" aria-hidden="true" />
                <h3 className="mt-3 text-base font-semibold text-slate-100">
                  AI Code Generator &amp; Voice Commands
                </h3>
                <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">
                  जरूरत लिखकर पूरा कोड जनरेट करवाएँ या हिंदी Voice Command से सीधे बोलकर अपना कोड और वेबसाइट तैयार करें।
                </p>
              </article>

              <article className="rounded-xl border border-slate-800 bg-[#0b111d] p-4 sm:p-5">
                <Bug className="w-5 h-5 text-blue-400" aria-hidden="true" />
                <h3 className="mt-3 text-base font-semibold text-slate-100">
                  AI Bug Fixer
                </h3>
                <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">
                  कोड में आ रही गलतियों और त्रुटियों को पहचानें और सही, चलने वाला सुधारित कोड तुरंत पाएँ।
                </p>
              </article>

              <article className="rounded-xl border border-slate-800 bg-[#0b111d] p-4 sm:p-5">
                <Code2 className="w-5 h-5 text-blue-400" aria-hidden="true" />
                <h3 className="mt-3 text-base font-semibold text-slate-100">
                  AI Code Editor
                </h3>
                <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">
                  अपना मौजूदा HTML, CSS, JavaScript या React कोड पेस्ट करें, बदलाव बताएँ और Live Preview के साथ अपडेटेड कोड देखें।
                </p>
              </article>

              <article className="rounded-xl border border-slate-800 bg-[#0b111d] p-4 sm:p-5">
                <FolderKanban className="w-5 h-5 text-blue-400" aria-hidden="true" />
                <h3 className="mt-3 text-base font-semibold text-slate-100">
                  Live Preview, Terminal &amp; My Projects
                </h3>
                <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">
                  हर प्रोजेक्ट को Desktop/Mobile Live Preview में जाँचें, ZIP या HTML डाउनलोड करें, Terminal चलाएँ और Cloud में सुरक्षित सेव रखें।
                </p>
              </article>
            </div>
          </section>

          <section
            id="about-section"
            aria-labelledby="about-heading"
            className="rounded-2xl border border-slate-800 bg-[#0f1624] p-6 sm:p-8"
          >
            <div className="max-w-3xl space-y-3">
              <h2
                id="about-heading"
                className="text-xl sm:text-2xl font-bold text-slate-50 leading-snug"
              >
                About RUDRA AI DEVELOPER
              </h2>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                <strong>RUDRA AI DEVELOPER</strong> एक वेब-आधारित AI वेबसाइट और सॉफ्टवेयर डेवलपमेंट प्लेटफॉर्म है, जिसे हिंदी और English दोनों में सरल ढंग से कोडिंग व प्रोजेक्ट निर्माण के लिए बनाया गया है। यह प्लेटफॉर्म एक ही जगह पर AI Website Builder, AI App Builder, AI Code Generator, AI Bug Fixer, AI Auto Developer, AI Code Editor, हिंदी Voice Command और Developer Terminal को जोड़ता है।
              </p>
              <p className="text-sm sm:text-base text-slate-400 leading-relaxed">
                हर प्रोजेक्ट को Desktop और Mobile Live Preview में तुरंत देखा जा सकता है और ZIP या HTML फाइल के रूप में डाउनलोड किया जा सकता है। सुरक्षित Firebase Authentication के ज़रिए हर यूज़र के सेव किए गए प्रोजेक्ट और ड्राफ्ट Cloud Firestore में अलग और सुरक्षित रहते हैं, जबकि AI अनुरोध सर्वर-साइड Gemini AI प्रॉक्सी के माध्यम से प्रोसेस होते हैं।
              </p>
            </div>
          </section>

          <section
            aria-labelledby="platform-roadmap-heading"
            className="rounded-2xl border border-slate-800 bg-[#0f1624] p-6 sm:p-8"
          >
            <div className="max-w-3xl">
              <h2
                id="platform-roadmap-heading"
                className="text-xl sm:text-2xl font-bold text-slate-50 leading-snug"
              >
                {t({
                  hi: 'RUDRA AI – Create • Grow • Earn (5 मॉड्यूल विज़न)',
                  en: 'RUDRA AI – Create • Grow • Earn (5-Module Vision)',
                })}
              </h2>
              <p className="mt-2 text-sm sm:text-base text-slate-400 leading-relaxed">
                {t({
                  hi: 'सभी 5 मुख्य मॉड्यूल अब लाइव हैं — AI Website & App Builder, AI Poster & Logo Maker, Social Media Content Creator, AI Business Launcher और WhatsApp Marketing Assistant।',
                  en: 'All 5 core modules are live today — AI Website & App Builder, AI Poster & Logo Maker, Social Media Content Creator, AI Business Launcher, and WhatsApp Marketing Assistant.',
                })}
              </p>
            </div>
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {RUDRA_MODULES.map((mod) => {
                const Icon = mod.icon;
                const isLive = mod.status === 'live';
                return (
                  <div
                    key={mod.id}
                    className="rounded-xl border border-slate-800 bg-[#0b111d] p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${isLive ? 'text-blue-400' : 'text-slate-400'}`}
                          aria-hidden="true"
                        />
                        <span
                          className={`text-[11px] font-medium ${
                            isLive ? 'text-emerald-400' : 'text-slate-400'
                          }`}
                        >
                          {isLive
                            ? t({ hi: 'सक्रिय', en: 'Active' })
                            : t({ hi: 'आगामी', en: 'Planned' })}
                        </span>
                      </div>
                      <h3 className="mt-2.5 text-sm font-semibold text-slate-100">
                        {t(mod.name)}
                      </h3>
                      <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                        {t(mod.description)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <HomeFaqSection />

          <section className="rounded-2xl border border-slate-800 bg-[#0f1624] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-bold text-slate-50">
                अपना पहला AI प्रोजेक्ट अभी शुरू करें
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                नया अकाउंट बनाएँ या Login करके AI Website Builder, Code Editor और Live Preview का उपयोग करें।
              </p>
            </div>
            <button
              type="button"
              onClick={() => focusAuthPanel('signup')}
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Rocket className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>अकाउंट बनाकर शुरू करें</span>
            </button>
          </section>
        </div>
      </main>
    );
  }

  const activeModuleDef = activeModuleId
    ? RUDRA_MODULES.find((m) => m.id === activeModuleId) ?? null
    : null;

  const navItems: Array<{ id: WorkspaceTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: t({ hi: 'Dashboard', en: 'Dashboard' }), icon: LayoutDashboard },
    { id: 'studio', label: t({ hi: 'AI Studio', en: 'AI Studio' }), icon: Wand2 },
    { id: 'autodev', label: t({ hi: 'Auto Dev', en: 'Auto Dev' }), icon: Zap },
    { id: 'poster-maker', label: t({ hi: 'Poster & Logo', en: 'Poster & Logo' }), icon: Palette },
    { id: 'social-creator', label: t({ hi: 'Social Creator', en: 'Social Creator' }), icon: Share2 },
    { id: 'business-launcher', label: t({ hi: 'Business Launcher', en: 'Business Launcher' }), icon: Briefcase },
    { id: 'whatsapp-marketing', label: t({ hi: 'WhatsApp Asst.', en: 'WhatsApp Asst.' }), icon: MessageCircle },
    { id: 'lead-manager', label: t({ hi: 'Lead Manager', en: 'Lead Manager' }), icon: BarChart3 },
    { id: 'editor', label: t({ hi: 'Code Editor', en: 'Code Editor' }), icon: Code2 },
    { id: 'terminal', label: t({ hi: 'Terminal', en: 'Terminal' }), icon: TerminalIcon },
    { id: 'projects', label: t({ hi: 'My Projects', en: 'My Projects' }), icon: FolderKanban },
    { id: 'plans', label: t({ hi: 'Plans & Credits', en: 'Plans & Credits' }), icon: CreditCard },
    ...(walletData?.isAdmin === true
      ? [{ id: 'admin' as WorkspaceTab, label: t({ hi: 'Admin Panel', en: 'Admin Panel' }), icon: ShieldCheck }]
      : []),
  ];

  const handleTabSelect = (next: WorkspaceTab) => {
    setActiveModuleId(null);
    setMobileMenuOpen(false);
    setActiveTab(next);
    if (next === 'dashboard' || next === 'plans' || next === 'admin') {
      void refreshWallet();
    }
  };

  return (
    <div className="min-h-[100svh] bg-[#090d16] text-slate-100 flex">
      {/* Desktop Workspace Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-800 bg-[#0b101b]">
        <div className="h-16 px-4 flex items-center border-b border-slate-800">
          <button
            type="button"
            onClick={() => handleTabSelect('dashboard')}
            aria-label="RUDRA AI Dashboard"
            className="cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-xl"
          >
            <BrandLogo size="md" />
          </button>
        </div>

        <nav aria-label="Workspace Navigation" className="flex-1 p-3 space-y-5 overflow-y-auto">
          <div className="space-y-1">
            <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {t({ hi: 'वर्कस्पेस', en: 'Workspace' })}
            </div>
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTabSelect(item.id)}
                  className={`w-full flex items-center justify-between gap-2.5 min-h-[42px] px-3 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.id === 'projects' && (
                    <span
                      className={`text-xs font-mono tabular-nums ${
                        active ? 'text-blue-100' : 'text-slate-400'
                      }`}
                    >
                      {visibleProjects.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="space-y-1 pt-2 border-t border-slate-800/80">
            <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {t({ hi: 'प्लेटफॉर्म मॉड्यूल', en: 'Modules' })}
            </div>
            {RUDRA_MODULES.map((mod) => {
              const Icon = mod.icon;
              const isLive = mod.status === 'live';
              const active =
                activeTab === 'module' && activeModuleId === mod.id;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => openPlatformModule(mod)}
                  className={`w-full flex items-center justify-between gap-2 min-h-[40px] px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-600/20 border border-blue-500/40 text-blue-200'
                      : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isLive ? 'text-blue-400' : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{t(mod.shortName)}</span>
                  </span>
                  {!isLive && (
                    <Clock
                      className="w-3 h-3 text-slate-500 shrink-0"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-3">
          <LanguageToggle uid={user.uid} className="w-full justify-center" />

          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#151e30] border border-slate-700 flex items-center justify-center text-blue-400 shrink-0">
              <User className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-100 truncate">
                {user.name}
              </div>
              <div className="text-xs text-slate-400 truncate">
                {user.email || user.uid}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void logout()}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[42px] px-3 py-2 rounded-xl border border-slate-700 hover:border-red-500/60 hover:bg-red-950/30 text-slate-200 hover:text-red-200 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{t({ hi: 'Logout', en: 'Logout' })}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-[56px] lg:h-16 border-b border-slate-800 bg-[#090d16]/95 backdrop-blur-md px-4 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => handleTabSelect('dashboard')}
              aria-label="RUDRA AI Home"
              className="lg:hidden shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-lg"
            >
              <BrandLogo size="sm" />
            </button>
            <span className="hidden lg:inline text-sm font-semibold text-slate-200 whitespace-nowrap truncate">
              RUDRA AI · {WORKSPACE_TAB_TITLES[activeTab]}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <LanguageToggle uid={user.uid} compact className="lg:hidden" />

            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label={lang === 'en' ? 'Open Navigation Menu' : 'नेविगेशन मेन्यू खोलें'}
              className="lg:hidden inline-flex items-center justify-center min-h-[38px] min-w-[38px] rounded-lg border border-slate-700 bg-[#151e30] text-slate-200 hover:text-white cursor-pointer"
            >
              <Menu className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => void logout()}
              className="hidden lg:inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#151e30] border border-slate-700 hover:border-red-500/60 text-slate-100 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Logout</span>
            </button>
          </div>
        </header>

        {/* Mobile Quick Tool Selector Strip (non-sticky, scrollable) */}
        <div className="lg:hidden border-b border-slate-800/80 bg-[#0b101b] px-4 py-2 flex items-center gap-2 overflow-x-auto">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleTabSelect(item.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'bg-[#151e30] text-slate-300 border border-slate-800'
                }`}
              >
                {item.label}
                {item.id === 'projects' ? ` (${visibleProjects.length})` : ''}
              </button>
            );
          })}
        </div>

        {/* Mobile Slide-Over Navigation Drawer */}
        {mobileMenuOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="RUDRA AI Menu"
            className="lg:hidden fixed inset-0 z-50 flex"
          >
            <div
              className="fixed inset-0 bg-black/65"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <div className="relative ml-auto w-[85%] max-w-xs h-full bg-[#0b101b] border-l border-slate-800 flex flex-col z-10">
              <div className="h-14 px-4 border-b border-slate-800 flex items-center justify-between">
                <BrandLogo size="sm" />
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label={lang === 'en' ? 'Close Menu' : 'मेन्यू बंद करें'}
                  className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-5">
                <div className="space-y-1">
                  <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {t({ hi: 'वर्कस्पेस', en: 'Workspace' })}
                  </div>
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleTabSelect(item.id)}
                        className={`w-full flex items-center justify-between gap-2 min-h-[44px] px-3 py-2 rounded-xl text-sm font-medium cursor-pointer ${
                          active
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-300 hover:bg-slate-800/70'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 truncate">
                          <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.id === 'projects' && (
                          <span className="text-xs font-mono tabular-nums">
                            {visibleProjects.length}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-1 pt-2 border-t border-slate-800">
                  <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {t({ hi: '5 प्लेटफॉर्म मॉड्यूल', en: '5 Platform Modules' })}
                  </div>
                  {RUDRA_MODULES.map((mod) => {
                    const Icon = mod.icon;
                    const isLive = mod.status === 'live';
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => openPlatformModule(mod)}
                        className="w-full flex items-center justify-between gap-2 min-h-[44px] px-3 py-2 rounded-xl text-sm font-medium text-slate-300 hover:bg-slate-800/70 cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              isLive ? 'text-blue-400' : 'text-slate-400'
                            }`}
                            aria-hidden="true"
                          />
                          <span className="truncate">{t(mod.shortName)}</span>
                        </span>
                        <span
                          className={`text-[11px] shrink-0 ${
                            isLive ? 'text-emerald-400' : 'text-slate-500'
                          }`}
                        >
                          {isLive
                            ? t({ hi: 'सक्रिय', en: 'Live' })
                            : t({ hi: 'आगामी', en: 'Plan' })}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-4 border-t border-slate-800 space-y-3">
                <LanguageToggle uid={user.uid} className="w-full justify-center" />
                <div className="text-xs text-slate-400 truncate">
                  {user.name} · {user.email || user.uid}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void logout();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl border border-slate-700 hover:border-red-500/60 hover:bg-red-950/30 text-slate-200 text-xs font-semibold cursor-pointer"
                >
                  <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Logout</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Floating Non-Blocking Toast */}
        {toast && (
          <div className="fixed top-16 right-4 left-4 sm:left-auto sm:w-96 z-40">
            <StatusAlert
              variant={toast.type === 'ok' ? 'success' : toast.type === 'err' ? 'error' : 'info'}
              message={toast.text}
              className="shadow-xl"
              action={
                <button
                  type="button"
                  onClick={() => setToast(null)}
                  aria-label="सूचना बंद करें"
                  className="p-1 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              }
            />
          </div>
        )}

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10 space-y-6">
          {/* Global Sync Error Visibility when outside Projects tab */}
          {projectsError && activeTab !== 'projects' && (
            <StatusAlert
              variant="error"
              message={projectsError}
              action={
                <button
                  type="button"
                  onClick={() => {
                    handleTabSelect('projects');
                    void syncProjectsWithCloud(user.uid);
                  }}
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-red-900/60 hover:bg-red-800 text-red-100 text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  पुनः Sync करें
                </button>
              }
            />
          )}

          {/* TAB 1: RUDRA AI DASHBOARD */}
          {activeTab === 'dashboard' && (
            <RudraDashboard
              userName={user.name}
              userEmail={user.email}
              visibleProjects={visibleProjects}
              projectHtmlMap={projectHtmlMap}
              projectsLoading={projectsLoading}
              devFeatures={PLATFORM_FEATURES.map((f) => ({
                id: f.id,
                label: f.label,
                subtitle: f.subtitle,
                icon: f.icon,
              }))}
              selectedFeatureId={selectedFeature}
              onOpenModule={openPlatformModule}
              onSelectDevFeature={(id) => {
                const found = PLATFORM_FEATURES.find((f) => f.id === id);
                if (found) selectFeature(found);
              }}
              onOpenAutoDev={() => handleTabSelect('autodev')}
              onOpenStudio={() => handleTabSelect('studio')}
              onOpenProjects={() => handleTabSelect('projects')}
              onOpenPlans={() => handleTabSelect('plans')}
              onOpenAdmin={() => handleTabSelect('admin')}
              onOpenLeadManager={() => handleTabSelect('lead-manager')}
              walletData={walletData}
              walletLoading={walletLoading}
              verificationSending={verificationSending}
              onRefreshWallet={() => void refreshWallet(true)}
              onSendVerificationEmail={() => void handleSendVerificationEmail()}
              onRefreshProjects={() => void syncProjectsWithCloud(user.uid)}
              onOpenProject={openProject}
              onEditProjectInAutoDev={(project, html) => {
                setAutoDevExternal({
                  html,
                  rawAnswer: project.answer,
                  title: project.title,
                  projectId: project.id,
                  nonce: Date.now(),
                });
                handleTabSelect('autodev');
              }}
            />
          )}

          {/* LIVE MODULE 2: AI POSTER & LOGO MAKER */}
          {activeTab === 'poster-maker' && (
            <PosterLogoMaker
              key={`poster-maker-${user.uid}`}
              userUid={user.uid}
              onBackToDashboard={() => handleTabSelect('dashboard')}
              onProjectSaved={(updated) => {
                setProjectsError('');
                setProjects(
                  updated.filter((p) => !p.ownerUid || p.ownerUid === user.uid)
                );
              }}
              onSyncError={(errMsg) => {
                setProjectsError(errMsg);
                showToast({ type: 'err', text: errMsg });
              }}
            />
          )}

          {/* LIVE MODULE 3: AI SOCIAL MEDIA CONTENT CREATOR */}
          {activeTab === 'social-creator' && (
            <SocialMediaCreator
              key={`social-creator-${user.uid}`}
              userUid={user.uid}
              onBackToDashboard={() => handleTabSelect('dashboard')}
              onProjectSaved={(updated) => {
                setProjectsError('');
                setProjects(
                  updated.filter((p) => !p.ownerUid || p.ownerUid === user.uid)
                );
              }}
              onSyncError={(errMsg) => {
                setProjectsError(errMsg);
                showToast({ type: 'err', text: errMsg });
              }}
            />
          )}

          {/* LIVE MODULE 4: AI BUSINESS LAUNCHER */}
          {activeTab === 'business-launcher' && (
            <BusinessLauncher
              key={`business-launcher-${user.uid}`}
              userUid={user.uid}
              onBackToDashboard={() => handleTabSelect('dashboard')}
              onProjectSaved={(updated) => {
                setProjectsError('');
                setProjects(
                  updated.filter((p) => !p.ownerUid || p.ownerUid === user.uid)
                );
              }}
              onSyncError={(errMsg) => {
                setProjectsError(errMsg);
                showToast({ type: 'err', text: errMsg });
              }}
              onSendBriefToStudio={(briefPrompt) => {
                setSelectedFeature('Create Website');
                setMessage(briefPrompt);
                setActiveTab('studio');
                showToast({
                  type: 'info',
                  text: t({
                    hi: 'आपका वेबसाइट ब्रीफ AI Studio में भर दिया गया है — अब Generate दबाएँ।',
                    en: 'Your website brief is loaded in AI Studio — click Generate to build it.',
                  }),
                });
                window.setTimeout(() => {
                  studioPromptRef.current?.focus();
                  studioPromptRef.current?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'center',
                  });
                }, 80);
              }}
            />
          )}

          {/* LIVE MODULE 5: WHATSAPP MARKETING ASSISTANT */}
          {activeTab === 'whatsapp-marketing' && (
            <WhatsAppMarketing
              key={`whatsapp-marketing-${user.uid}`}
              userUid={user.uid}
              onBackToDashboard={() => handleTabSelect('dashboard')}
              onProjectSaved={(updated) => {
                setProjectsError('');
                setProjects(
                  updated.filter((p) => !p.ownerUid || p.ownerUid === user.uid)
                );
              }}
              onSyncError={(errMsg) => {
                setProjectsError(errMsg);
                showToast({ type: 'err', text: errMsg });
              }}
            />
          )}

          {/* LIVE CRM MODULE: RUDRA LEAD MANAGER (Zero AI Credits, Pure Cloud Firestore) */}
          {activeTab === 'lead-manager' && (
            <LeadManager
              key={`lead-manager-${user.uid}`}
              userUid={user.uid}
              onBackToDashboard={() => handleTabSelect('dashboard')}
            />
          )}

          {/* UPCOMING MODULE ROADMAP VIEW */}
          {activeTab === 'module' && activeModuleDef && (
            <UpcomingModuleView
              moduleDef={activeModuleDef}
              onBackToDashboard={() => handleTabSelect('dashboard')}
              onOpenBuilder={() => handleTabSelect('autodev')}
              onOpenPlans={() => handleTabSelect('plans')}
            />
          )}

          {/* PLANS, AI CREDIT WALLET & TRANSACTION HISTORY */}
          {activeTab === 'plans' && (
            <PlansAndCreditsView
              userEmail={user.email}
              projectCount={visibleProjects.length}
              walletData={walletData}
              walletLoading={walletLoading}
              onRefreshWallet={() => void refreshWallet()}
              onBackToDashboard={() => handleTabSelect('dashboard')}
            />
          )}

          {/* ROLE-GATED ADMIN DASHBOARD */}
          {activeTab === 'admin' && (
            <AdminDashboard
              currentUserUid={user.uid}
              onBackToDashboard={() => handleTabSelect('dashboard')}
              onWalletUpdated={() => void refreshWallet()}
            />
          )}

          {/* TAB 2: AI PROMPT STUDIO */}
          {activeTab === 'studio' && (
            <div className="space-y-6">
              {/* Feature Quick Selector */}
              <div className="flex flex-wrap gap-2">
                {PLATFORM_FEATURES.filter((f) => f.targetTab === 'studio').map((feat) => {
                  const Icon = feat.icon;
                  const active = selectedFeature === feat.id;
                  return (
                    <button
                      key={feat.id}
                      type="button"
                      onClick={() => selectFeature(feat)}
                      className={`inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                        active
                          ? 'bg-blue-600 border-blue-500 text-white'
                          : 'bg-[#0f1624] border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{feat.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Prompt Card */}
              <section
                id="prompt-section"
                className="rounded-2xl border border-slate-800 bg-[#0f1624] p-4 sm:p-6"
              >
                <div className="flex items-center gap-2.5 pb-4 border-b border-slate-800/80">
                  <div className="w-9 h-9 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
                    <Wand2 className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-lg sm:text-xl font-bold text-slate-100">
                      {selectedFeature || 'AI Prompt Studio'}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-400">
                      अपना निर्देश लिखें या हिंदी Voice Command से कोड व वेबसाइट बनाएं
                    </p>
                  </div>
                </div>

                <div className="mt-4 space-y-3">
                  <textarea
                    ref={studioPromptRef}
                    rows={5}
                    placeholder="यहाँ अपना निर्देश लिखें..."
                    value={message}
                    onChange={(e) => {
                      setMessage(e.target.value);
                      if (studioError) setStudioError(null);
                    }}
                    aria-label="AI निर्देश लिखें"
                    className="w-full rounded-xl border border-slate-700 bg-[#0b111d] px-4 py-3 text-sm sm:text-base text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none resize-y"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => void sendCommand()}
                      disabled={loading}
                      className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer"
                    >
                      {loading ? (
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                      ) : (
                        <Rocket className="w-4 h-4 shrink-0" aria-hidden="true" />
                      )}
                      <span>{loading ? 'Gemini सोच रहा है...' : 'बनाएं (Generate)'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={startVoice}
                      className={`inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl border text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                        listening
                          ? 'bg-red-600 border-red-500 text-white'
                          : 'bg-[#151e30] border-slate-700 hover:border-slate-500 text-slate-100'
                      }`}
                    >
                      {listening ? (
                        <MicOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {listening ? 'सुन रहा हूँ... (रोकने के लिए दबाएँ)' : 'Voice Command'}
                      </span>
                    </button>
                  </div>

                  {studioError && (
                    <StatusAlert
                      variant={studioError.isCopyrightBlocked ? 'warning' : 'error'}
                      message={
                        studioError.hint
                          ? `${studioError.message} ${studioError.hint}`
                          : studioError.message
                      }
                      action={
                        studioError.isCopyrightBlocked ? (
                          <button
                            type="button"
                            onClick={() => {
                              const inputEl = studioPromptRef.current;
                              if (inputEl) {
                                inputEl.focus();
                                const len = inputEl.value.length;
                                inputEl.setSelectionRange(len, len);
                                inputEl.scrollIntoView({
                                  behavior: 'smooth',
                                  block: 'center',
                                });
                              }
                            }}
                            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/50 hover:bg-amber-500/30 text-amber-100 text-xs font-semibold whitespace-nowrap cursor-pointer"
                          >
                            नए शब्दों में Prompt लिखें
                          </button>
                        ) : undefined
                      }
                    />
                  )}
                </div>
              </section>

              {/* Gemini AI Reply */}
              <section
                id="reply-section"
                className="rounded-2xl border border-slate-800 bg-[#0f1624] p-4 sm:p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
                  <h2 className="text-base sm:text-lg font-bold text-slate-100">
                    Gemini AI आउटपुट
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void copyCode()}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-700 bg-[#151e30] hover:border-slate-500 text-slate-100 text-xs font-medium whitespace-nowrap cursor-pointer"
                    >
                      <ClipboardCopy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{studioFiles.length > 1 ? 'Copy All Files' : 'Copy Code'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void downloadCode()}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-700 bg-[#151e30] hover:border-slate-500 text-slate-100 text-xs font-medium whitespace-nowrap cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{studioFiles.length > 1 ? 'Download ZIP' : 'Download Code'}</span>
                    </button>
                    {studioFiles.length > 1 && previewHtml && (
                      <button
                        type="button"
                        onClick={downloadStudioSingleHtml}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-700 bg-[#151e30] hover:border-slate-500 text-slate-100 text-xs font-medium whitespace-nowrap cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Single HTML</span>
                      </button>
                    )}
                  </div>
                </div>

                {loading && (
                  <StatusAlert
                    variant="loading"
                    message="Gemini AI कोड और उत्तर तैयार कर रहा है..."
                    className="mt-3"
                  />
                )}

                <ProjectFilesBar
                  files={studioFiles}
                  onCopyFile={(f) => {
                    setCopyStatus(`${f.path} Copy हो गया!`);
                    showToast({ type: 'ok', text: `${f.path} Clipboard पर Copy हो गया।` });
                  }}
                />

                <pre className="mt-3 whitespace-pre-wrap break-words rounded-xl border border-slate-800 bg-[#060911] p-4 text-xs sm:text-sm text-slate-200 font-mono min-h-[96px] max-h-[420px] overflow-y-auto">
                  {reply}
                </pre>

                {copyStatus && (
                  <StatusAlert variant="success" message={copyStatus} className="mt-3" />
                )}
              </section>

              {/* Main Live Preview */}
              {previewHtml && (
                <section id="preview-section">
                  <LivePreviewFrame
                    title="Live Website Preview"
                    iframeTitle="RUDRA Website Preview"
                    srcDoc={preparedPreviewHtml}
                    previewKey={mainPreviewKey}
                    previewMode={mainPreviewMode}
                    onChangeMode={setMainPreviewMode}
                    onReload={() => {
                      setMainPreviewErrors([]);
                      setMainPreviewKey((k) => k + 1);
                    }}
                    previewErrors={mainPreviewErrors}
                    onClearPreviewErrors={() => setMainPreviewErrors([])}
                    onSaveProject={() => void saveMainPreviewToProjects()}
                    saveNotice={mainPreviewSaveNotice}
                  />
                </section>
              )}
            </div>
          )}

          {/* TAB 3: AI AUTO DEVELOPER (Kept mounted for state preservation) */}
          <div className={activeTab === 'autodev' ? 'block' : 'hidden'}>
            <AutoDeveloper
              key={`auto-dev-${user.uid}`}
              userUid={user.uid}
              authReady={authReady}
              externalHtml={autoDevExternal}
              onProjectSaved={(updated) => {
                setProjectsError('');
                setProjects(
                  updated.filter((p) => !p.ownerUid || p.ownerUid === user.uid)
                );
              }}
              onSyncError={(errMsg) => {
                setProjectsError(errMsg);
                showToast({ type: 'err', text: errMsg });
              }}
            />
          </div>

          {/* TAB 4: AI CODE EDITOR (Kept mounted for state preservation) */}
          <div className={activeTab === 'editor' ? 'block' : 'hidden'}>
            <AICodeEditor
              key={`code-editor-${user.uid}`}
              userUid={user.uid}
              authReady={authReady}
              onProjectSaved={(updated) => {
                setProjectsError('');
                setProjects(
                  updated.filter((p) => !p.ownerUid || p.ownerUid === user.uid)
                );
              }}
              onSyncError={(errMsg) => {
                setProjectsError(errMsg);
                showToast({ type: 'err', text: errMsg });
              }}
              onPreviewHtml={(html, rawReply) => {
                setMainPreviewErrors([]);
                setMainPreviewSaveNotice(null);
                if (rawReply) setReply(rawReply);
                setPreviewHtml(repairPreviewHtml(html));
                setMainPreviewKey((k) => k + 1);
                setActiveTab('studio');
                window.setTimeout(() => {
                  document
                    .getElementById('preview-section')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 60);
              }}
            />
          </div>

          {/* TAB 5: TERMINAL (Kept mounted for command history preservation) */}
          <div className={activeTab === 'terminal' ? 'block' : 'hidden'}>
            <Terminal
              key={`terminal-${user.uid}`}
              userName={user.name}
              userEmail={user.email}
              projects={visibleProjects}
              onOpenProject={openProject}
              onAiOutput={(promptText, answerText) => {
                setMessage(promptText);
                setReply(answerText);
                const html = extractHtml(answerText);
                if (html) setPreviewHtml(html);
                void saveProject(promptText, answerText, 'Terminal');
              }}
            />
          </div>

          {/* TAB 6: MY PROJECTS */}
          {activeTab === 'projects' && (
            <section
              id="projects-section"
              className="rounded-2xl border border-slate-800 bg-[#0f1624] p-4 sm:p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800/80">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
                    <FolderKanban className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-lg sm:text-xl font-bold text-slate-100 tabular-nums">
                      My Projects ({visibleProjects.length})
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-400">
                      आपका Cloud Firestore प्रोजेक्ट डेटा · UID सुरक्षित
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void syncProjectsWithCloud(user.uid)}
                  disabled={projectsLoading}
                  className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-xl border border-slate-700 bg-[#151e30] hover:border-slate-500 disabled:opacity-60 disabled:cursor-not-allowed text-slate-100 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer"
                >
                  <RefreshCw
                    className={`w-4 h-4 shrink-0 ${projectsLoading ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{projectsLoading ? 'Loading...' : 'Refresh'}</span>
                </button>
              </div>

              {projectsError && <StatusAlert variant="error" message={projectsError} />}

              {/* Search & Feature Filter */}
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search
                    className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={projectSearch}
                    onChange={(e) => setProjectSearch(e.target.value)}
                    placeholder="प्रोजेक्ट खोजें..."
                    aria-label="प्रोजेक्ट खोजें"
                    className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#0b111d] pl-10 pr-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0b111d] border border-slate-800 overflow-x-auto">
                  {[
                    { id: 'all', label: 'सभी' },
                    { id: 'Auto', label: 'Auto Dev' },
                    { id: 'Poster', label: 'Poster/Logo' },
                    { id: 'Social', label: 'Social' },
                    { id: 'Business', label: 'Business' },
                    { id: 'WhatsApp', label: 'WhatsApp' },
                    { id: 'Editor', label: 'Code Editor' },
                    { id: 'Terminal', label: 'Terminal' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setProjectFilter(tab.id)}
                      className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                        projectFilter === tab.id
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {projectsLoading && visibleProjects.length === 0 ? (
                <div className="space-y-3 pt-2">
                  {[1, 2, 3].map((row) => (
                    <div
                      key={row}
                      className="h-20 rounded-xl bg-slate-800/50 animate-pulse"
                    />
                  ))}
                </div>
              ) : filteredProjects.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-[#0b111d] p-8 text-center space-y-3">
                  <p className="text-sm text-slate-300">
                    {visibleProjects.length === 0
                      ? 'अभी कोई Project Save नहीं है।'
                      : 'खोज के अनुसार कोई Project नहीं मिला।'}
                  </p>
                  {visibleProjects.length === 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('autodev')}
                      className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold whitespace-nowrap cursor-pointer"
                    >
                      <Zap className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>पहला प्रोजेक्ट बनाएँ</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredProjects.map((project) => {
                    const projectHtml = projectHtmlMap.get(project.id);
                    return (
                      <div
                        key={project.id}
                        className="rounded-xl border border-slate-800 bg-[#0b111d] hover:border-slate-700 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => openProject(project)}
                          className="text-left min-w-0 flex-1 cursor-pointer group"
                        >
                          <div className="text-sm sm:text-base font-semibold text-slate-100 group-hover:text-blue-400 truncate transition-colors">
                            {project.title}
                          </div>
                          <div className="mt-1 text-xs text-slate-400 flex flex-wrap items-center gap-2 font-mono tabular-nums">
                            {project.feature && <span>{project.feature}</span>}
                            {project.feature && <span aria-hidden="true">·</span>}
                            <span>{project.date}</span>
                          </div>
                        </button>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => openProject(project)}
                            className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-700 bg-[#151e30] hover:border-slate-500 text-slate-200 text-xs font-medium whitespace-nowrap cursor-pointer"
                          >
                            Open
                          </button>

                          {projectHtml && (
                            <button
                              type="button"
                              onClick={() => {
                                setAutoDevExternal({
                                  html: projectHtml,
                                  rawAnswer: project.answer,
                                  title: project.title,
                                  projectId: project.id,
                                  nonce: Date.now(),
                                });
                                setActiveTab('autodev');
                              }}
                              title="AI Auto Developer में बदलें"
                              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg bg-amber-600/20 border border-amber-500/40 hover:bg-amber-600/30 text-amber-200 text-xs font-semibold whitespace-nowrap cursor-pointer"
                            >
                              <Zap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => void deleteProject(project.id)}
                            aria-label={`${project.title} हटाएँ`}
                            className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] px-2.5 py-1.5 rounded-lg border border-red-900/60 bg-red-950/40 hover:bg-red-900/50 text-red-300 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </main>

        <footer className="hidden lg:flex items-center justify-between px-8 py-4 border-t border-slate-800/80 text-xs text-slate-500">
          <BrandLogo size="sm" />
          <span>RUDRA AI – Create • Grow • Earn · Firebase Auth · Gemini Server Proxy</span>
        </footer>
      </div>

      {/* Mobile Fixed Thumb Bottom Navigation (60px) */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-[62px] pb-safe bg-[#0b101b]/95 backdrop-blur-md border-t border-slate-800 grid grid-cols-5 items-center"
      >
        {[
          { id: 'dashboard' as const, label: t({ hi: 'होम', en: 'Home' }), icon: LayoutDashboard },
          { id: 'autodev' as const, label: t({ hi: 'Builder', en: 'Builder' }), icon: Zap },
          { id: 'poster-maker' as const, label: t({ hi: 'Poster', en: 'Poster' }), icon: Palette },
          { id: 'projects' as const, label: t({ hi: 'Projects', en: 'Projects' }), icon: FolderKanban },
        ].map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleTabSelect(item.id)}
              className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                active ? 'text-blue-400' : 'text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
            mobileMenuOpen || activeTab === 'module' ? 'text-blue-400' : 'text-slate-400'
          }`}
        >
          <Menu className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>{t({ hi: 'मेन्यू', en: 'Menu' })}</span>
        </button>
      </nav>
    </div>
  );
}
