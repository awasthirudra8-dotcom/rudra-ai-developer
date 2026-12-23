import express from 'express';
import dotenv from 'dotenv';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import {
  classifyGeminiApiError,
  isCopyrightRecitationText,
} from './src/utils/geminiErrors.ts';
import {
  buildFallbackGeometricSvg,
  sanitizeLogoSvg,
} from './src/utils/svgSanitizer.ts';
import {
  DEFAULT_CREDIT_COSTS,
  type PlanTier,
  type SubscriptionStatus,
  type UserRole,
} from './server/saasStore.ts';
import { getActiveSaasStore } from './server/saasStoreFactory.ts';
import { buildSafeSourceZipBuffer } from './server/sourceZipExport.ts';

dotenv.config();

const saasStore = getActiveSaasStore();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const FIREBASE_PROJECT_ID = 'rudra-ai-developer-b55b8';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}

let certCache: CertCache = {
  certs: {},
  expiresAt: 0,
};

function decodeBase64Url(segment: string): Buffer {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLength = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLength), 'base64');
}

async function getFirebaseCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && now < certCache.expiresAt && Object.keys(certCache.certs).length > 0) {
    return certCache.certs;
  }

  const response = await fetch(GOOGLE_CERTS_URL);
  if (!response.ok) {
    throw new Error(`Firebase certificates fetch failed (${response.status})`);
  }

  const cacheControl = response.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const rawMaxAge = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  const maxAgeSeconds = Number.isFinite(rawMaxAge)
    ? Math.max(60, Math.min(rawMaxAge, 21600))
    : 3600;

  const certs = (await response.json()) as Record<string, string>;
  certCache = {
    certs,
    expiresAt: now + maxAgeSeconds * 1000,
  };
  return certs;
}

interface VerifiedFirebaseUser {
  uid: string;
  email?: string;
  emailVerified: boolean;
  name?: string;
  customClaimAdmin: boolean;
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseUser> {
  if (token.length > 16384) {
    throw new Error('Token exceeds maximum size');
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid token format');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(decodeBase64Url(headerB64).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
    admin?: boolean;
  };

  if (header.alg !== 'RS256' || !header.kid || typeof header.kid !== 'string') {
    throw new Error('Invalid token header');
  }

  let certs = await getFirebaseCerts(false);
  let cert = certs[header.kid];
  if (!cert) {
    certs = await getFirebaseCerts(true);
    cert = certs[header.kid];
  }
  if (!cert) {
    throw new Error('Unknown token signing key');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signature = decodeBase64Url(signatureB64);
  if (!verifier.verify(cert, signature)) {
    throw new Error('Invalid token signature');
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;

  if (payload.aud !== FIREBASE_PROJECT_ID) {
    throw new Error('Token audience mismatch');
  }
  if (payload.iss !== expectedIssuer) {
    throw new Error('Token issuer mismatch');
  }
  if (typeof payload.sub !== 'string' || payload.sub.trim().length === 0) {
    throw new Error('Missing token subject');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSeconds) {
    throw new Error('Token expired');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSeconds + 300) {
    throw new Error('Token issued in the future');
  }
  if (typeof payload.auth_time === 'number' && payload.auth_time > nowSeconds + 300) {
    throw new Error('Invalid auth time');
  }

  return {
    uid: payload.sub,
    email: payload.email,
    emailVerified: payload.email_verified === true,
    name: payload.name,
    customClaimAdmin: payload.admin === true,
  };
}

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

interface ChatHistoryItem {
  role?: string;
  text?: string;
}

function buildSystemInstruction(feature: string): string {
  const webFeatures = [
    'Create Website',
    'Create App',
    'Code Generator',
    'Voice Command',
    'AI Developer',
    'AI Auto Developer',
    'Code Editor',
    'Terminal',
  ];
  const wantsWebPreviewQuality = webFeatures.includes(feature);

  return `आप RUDRA AI DEVELOPER हैं। आप हिंदी में उपयोगकर्ता की सहायता करेंगे।

आपकी मुख्य सुविधाएँ:
1. Create Website
2. Create App
3. Code Generator
4. Bug Fixer
5. Voice Command
6. My Projects
7. AI Auto Developer
8. AI Code Editor
9. Terminal

वर्तमान Feature: ${feature}

निर्देश:
- हमेशा स्पष्ट, उपयोगी और पूरा कोड दें।
- हर फाइल का नाम साफ लिखें (जैसे ### index.html, ### style.css, ### script.js)।
- वेबसाइट और ऐप बनाने, कोड लिखने और बग ठीक करने में मदद करें।
- बिना प्रमाण यह दावा न करें कि कोड चल चुका है।${
    wantsWebPreviewQuality
      ? `\n- जब उपयोगकर्ता वेबसाइट, वेब ऐप, UI, या HTML/CSS/JavaScript प्रोजेक्ट बनवाए या बदलाव करने को कहे:
  * यदि single-file HTML दे रहे हों तो पूरा <!doctype html>, <style> CSS और <script> JS एक \`\`\`html ... \`\`\` code block में दें।
  * यदि अलग-अलग HTML, CSS और JavaScript फाइलें (जैसे index.html, style.css, script.js) दे रहे हों, तो प्रत्येक फाइल का नाम \`\`\`html, \`\`\`css, \`\`\`js block के ठीक ऊपर स्पष्ट लिखें और HTML में <link rel="stylesheet" href="style.css"> व <script src="script.js"></script> का वही सटीक relative path उपयोग करें।
- डिज़ाइन और स्टाइलिंग: केवल बाहरी Tailwind CDN या बाहरी CSS/JS लाइब्रेरी पर निर्भर न रहें — सभी मुख्य layout, रंग, बटन, कार्ड और responsive स्टाइलिंग सीधे अपनी CSS में लिखें ताकि CDN उपलब्ध न होने पर भी पूरा पेज और डिज़ाइन साफ़ दिखे।
- इंटरैक्टिव ऐप (जैसे To-Do List, Calculator आदि) बनाते समय:
  * Checkbox, Delete बटन और अन्य क्लिक इवेंट के लिए नाजुक inline onclick="..." के बजाय clean addEventListener / event delegation का उपयोग करें।
  * Checkbox दबाने पर item की completed स्थिति (boolean) को सही से toggle करें, completed टेक्स्ट पर line-through और हल्का रंग दिखाएँ, Pending और Completed गिनती हर बदलाव पर अपडेट करें।
  * डेटा और स्थिति को localStorage में सेव और रीलोड पर लोड करें।
- वेबसाइट या Login/Signup पेज (जैसे Digital Marketing Website, Login Page, Portfolio आदि) बनाते समय:
  * हर Navigation Link (Home, About, Services, Contact आदि) और CTA बटन का href हमेशा उसी पेज के सही सेक्शन ID से जोड़ें (जैसे href="#home" -> <section id="home">, href="#about" -> <section id="about">, href="#services" -> <section id="services">, href="#contact" -> <section id="contact">)।
  * कभी भी <base> टैग, /contact, contact.html, window.location.href='/...' या history.pushState न इस्तेमाल करें।
  * सेक्शन को display: none करके एक-एक करके छिपाने के बजाय सभी सेक्शन को वर्टिकल स्क्रॉल पेज में दृश्यमान (visible) रखें, scroll-behavior: smooth और scroll-margin-top लगाएँ, और reveal एनीमेशन से कोई सेक्शन opacity: 0 पर अटका न रहे।
  * मोबाइल मेनू लिंक पर क्लिक होते ही मोबाइल मेनू बंद करें और document.body.style.overflow = '' रीसेट करें ताकि पेज स्क्रॉल हो सके।
  * Contact या Login Form के submit event listener में हमेशा e.preventDefault() लगाएँ, फॉर्म वैलिडेशन और पेज के भीतर स्पष्ट धन्यवाद/सफलता संदेश दिखाएँ।
  * मोबाइल हैमबर्गर मेनू और डेस्कटॉप नेविगेशन दोनों सही काम करें।`
      : ''
  }`;
}

function isTransientModelError(err: unknown): boolean {
  const e = err as { status?: number; statusCode?: number; message?: string };
  const status = e?.status || e?.statusCode;
  const msg = String(e?.message || '').toLowerCase();

  // Never retry 4xx filter/copyright/bad-request blocks or attempt bypass
  if (
    status === 400 ||
    status === 401 ||
    status === 403 ||
    status === 404 ||
    isCopyrightRecitationText(msg) ||
    msg.includes('safety') ||
    msg.includes('prohibited') ||
    msg.includes('blocked')
  ) {
    return false;
  }

  return (
    status === 503 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 504 ||
    msg.includes('high demand') ||
    msg.includes('service_unavailable') ||
    msg.includes('temporarily unavailable')
  );
}

function extractInteractionText(interaction: unknown): {
  text: string;
  blockReason?: string;
} {
  if (!interaction || typeof interaction !== 'object') {
    return { text: '' };
  }

  const record = interaction as Record<string, unknown>;
  if (typeof record.output_text === 'string' && record.output_text.trim()) {
    return { text: record.output_text.trim() };
  }

  // Fallback: collect text parts from steps/outputs if output_text is omitted
  const collected: string[] = [];
  if (Array.isArray(record.steps)) {
    for (const step of record.steps) {
      if (!step || typeof step !== 'object') continue;
      const s = step as Record<string, unknown>;
      if (s.type === 'model_output' && Array.isArray(s.parts)) {
        for (const part of s.parts) {
          if (
            part &&
            typeof part === 'object' &&
            (part as Record<string, unknown>).type === 'text' &&
            typeof (part as Record<string, unknown>).text === 'string'
          ) {
            collected.push((part as Record<string, unknown>).text as string);
          }
        }
      }
    }
  }

  if (collected.length === 0 && Array.isArray(record.outputs)) {
    for (const out of record.outputs) {
      if (!out || typeof out !== 'object') continue;
      const o = out as Record<string, unknown>;
      if (typeof o.text === 'string' && o.text.trim()) {
        collected.push(o.text);
      }
    }
  }

  const merged = collected.join('').trim();
  if (merged) {
    return { text: merged };
  }

  const statusText = typeof record.status === 'string' ? record.status : '';
  const details = [
    record.error,
    record.status_details,
    record.finish_reason,
    record.block_reason,
  ]
    .filter((v) => v !== undefined && v !== null)
    .map((v) => (typeof v === 'string' ? v : JSON.stringify(v)))
    .join(' | ');

  if (details || (statusText && statusText !== 'completed')) {
    return {
      text: '',
      blockReason: [statusText, details].filter(Boolean).join(': '),
    };
  }

  return { text: '' };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateWithFallback(
  ai: GoogleGenAI,
  input: string,
  systemInstruction: string
): Promise<string> {
  const configuredModel = (process.env.GEMINI_MODEL || '').trim();
  const primaryModel = configuredModel || 'gemini-3.5-flash-lite';
  const fallbackModel =
    primaryModel === 'gemini-3.5-flash-lite'
      ? 'gemini-4-hydrogen'
      : 'gemini-3.5-flash-lite';

  const attempts = [primaryModel, fallbackModel, primaryModel];
  let lastError: unknown;

  for (let i = 0; i < attempts.length; i++) {
    const model = attempts[i];
    try {
      const interaction = await ai.interactions.create({
        model,
        input,
        system_instruction: systemInstruction,
        ...(model === 'gemini-4-hydrogen'
          ? { generation_config: { thinking_level: 'low' as const } }
          : {}),
        store: false,
      });
      const { text, blockReason } = extractInteractionText(interaction);
      if (text) return text;

      const emptyErr = new Error(
        blockReason
          ? `Gemini interaction failed (${blockReason})`
          : 'Gemini से खाली जवाब मिला।'
      ) as Error & { status?: number };
      if (blockReason && isCopyrightRecitationText(blockReason)) {
        emptyErr.status = 400;
      }
      throw emptyErr;
    } catch (err) {
      lastError = err;
      if (!isTransientModelError(err) || i === attempts.length - 1) {
        throw err;
      }
      console.warn(
        `Model "${model}" transient failure (attempt ${i + 1}/${attempts.length}), retrying next candidate:`,
        err instanceof Error ? err.message : err
      );
      await sleep(1200 * (i + 1));
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Gemini Server Error');
}

const CHAT_RATE_WINDOW_MS = 60_000;
const CHAT_RATE_MAX_REQUESTS = 25;
const uidRequestLog = new Map<string, number[]>();

function isRateLimited(uid: string): boolean {
  const now = Date.now();
  const recent = (uidRequestLog.get(uid) || []).filter(
    (ts) => now - ts < CHAT_RATE_WINDOW_MS
  );
  if (recent.length >= CHAT_RATE_MAX_REQUESTS) {
    uidRequestLog.set(uid, recent);
    return true;
  }
  recent.push(now);
  uidRequestLog.set(uid, recent);
  if (uidRequestLog.size > 2000) {
    for (const [k, list] of uidRequestLog.entries()) {
      if (list.length === 0 || now - list[list.length - 1] >= CHAT_RATE_WINDOW_MS) {
        uidRequestLog.delete(k);
      }
    }
  }
  return false;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'microphone=(self)');
    next();
  });
  app.use(
    express.json({
      limit: '4mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
      },
    })
  );

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      message: 'RUDRA AI server is running',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.post('/api/chat', async (req, res) => {
    let creditTxId: string | null = null;
    let creditUid: string | null = null;
    let creditDayKey: string | null = null;
    try {
      const authHeader = String(req.headers.authorization || '');
      if (!authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
          error: 'कृपया पहले Firebase से Login करें।',
        });
      }

      const idToken = authHeader.slice('Bearer '.length).trim();
      if (!idToken) {
        return res.status(401).json({
          error: 'कृपया पहले Firebase से Login करें।',
        });
      }

      let verifiedUser: VerifiedFirebaseUser;
      try {
        verifiedUser = await verifyFirebaseIdToken(idToken);
      } catch (authErr) {
        const msg = authErr instanceof Error ? authErr.message : 'Auth error';
        console.error('Firebase token verification error:', msg);
        return res.status(401).json({
          error: 'Firebase Login सत्र अमान्य या समाप्त हो गया है। कृपया दोबारा Login करें।',
        });
      }

      if (isRateLimited(verifiedUser.uid)) {
        return res.status(429).json({
          error: 'बहुत अधिक अनुरोध भेजे गए हैं। कृपया कुछ सेकंड रुककर पुनः प्रयास करें।',
        });
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(500).json({
          error: 'GEMINI_API_KEY सर्वर के Settings > Secrets में सेट नहीं है।',
        });
      }

      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        return res.status(400).json({
          error: 'अमान्य अनुरोध डेटा।',
        });
      }

      const rawMessage = (req.body as { message?: unknown }).message;
      const rawFeature = (req.body as { feature?: unknown }).feature;
      const rawHistory = (req.body as { history?: unknown }).history;

      const message = typeof rawMessage === 'string' ? rawMessage.trim() : '';
      const feature =
        typeof rawFeature === 'string' && rawFeature.trim()
          ? rawFeature.trim().slice(0, 80)
          : 'AI Developer';
      const history: ChatHistoryItem[] = Array.isArray(rawHistory)
        ? rawHistory.slice(-8)
        : [];

      if (!message) {
        return res.status(400).json({
          error: 'कृपया अपना निर्देश लिखें।',
        });
      }

      if (message.length > 150000) {
        return res.status(400).json({
          error: 'निर्देश या कोड बहुत लंबा है। कृपया थोड़ा छोटा करके भेजें।',
        });
      }

      const historyText = history
        .filter(
          (item): item is ChatHistoryItem =>
            Boolean(item && typeof item === 'object' && typeof item.text === 'string')
        )
        .map(
          (item) =>
            `${item.role === 'user' ? 'User' : 'Assistant'}: ${String(item.text || '').slice(0, 4000)}`
        )
        .join('\n');

      const input = historyText
        ? `पिछली बातचीत:\n${historyText}\n\nनया निर्देश:\n${message}`
        : message;

      const chatReservation = await saasStore.reserveCreditsForModule(
        verifiedUser,
        'chat',
        feature
      );
      if (!chatReservation.ok) {
        return res.status(chatReservation.httpStatus).json({
          error: chatReservation.error,
          code: chatReservation.code,
          walletBalance: chatReservation.walletBalance,
          requiredCredits: chatReservation.requiredCredits,
        });
      }
      creditTxId = chatReservation.txId;
      creditUid = verifiedUser.uid;
      creditDayKey = chatReservation.dayKey;

      const reply = await generateWithFallback(
        ai,
        input,
        buildSystemInstruction(feature)
      );

      await saasStore.completeCreditReservation(creditUid, creditTxId);
      return res.json({
        reply,
        walletBalance: chatReservation.walletBalance,
        creditsCharged: chatReservation.cost,
      });
    } catch (error) {
      if (creditUid && creditTxId && creditDayKey) {
        await saasStore.refundCreditReservation(
          creditUid,
          creditTxId,
          'chat',
          creditDayKey,
          'AI request failed'
        );
      }
      console.error('Gemini API error:', error);
      const classified = classifyGeminiApiError(error);
      return res.status(classified.httpStatus).json({
        error: classified.error,
        code: classified.code,
        ...(classified.hint ? { hint: classified.hint } : {}),
      });
    }
  });

  // ---- Poster & Logo Maker (Plan-aware limits & credits via saasStore) ----

  // ---- Guarded Real AI Image Generation (OFF by default: ENABLE_AI_IMAGE_GEN=false) ----
  const ALLOWED_IMAGE_MODELS = [
    'gemini-3.1-flash-lite-image',
    'gemini-nano-banana-3',
  ] as const;
  type AllowedImageModel = (typeof ALLOWED_IMAGE_MODELS)[number];

  const ALLOWED_IMAGE_ASPECT_RATIOS = new Set([
    '1:1',
    '2:3',
    '3:2',
    '3:4',
    '4:3',
    '4:5',
    '5:4',
    '9:16',
    '16:9',
  ]);
  const ALLOWED_IMAGE_SIZES = new Set(['1K', '2K', '4K']);

  function parsePositiveIntEnv(raw: string | undefined, fallback: number, max: number): number {
    const parsed = Number.parseInt(String(raw || '').trim(), 10);
    if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
    return Math.min(parsed, max);
  }

  function getImageGenConfig(): {
    enabled: boolean;
    apiKeyConfigured: boolean;
    model: AllowedImageModel;
    freeDailyLimit: number;
    paidDailyLimit: number;
  } {
    const enabled = String(process.env.ENABLE_AI_IMAGE_GEN || '').trim().toLowerCase() === 'true';
    const apiKeyConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
    const envModel = String(process.env.GEMINI_IMAGE_MODEL || '').trim();
    const model: AllowedImageModel = (ALLOWED_IMAGE_MODELS as readonly string[]).includes(envModel)
      ? (envModel as AllowedImageModel)
      : 'gemini-3.1-flash-lite-image';
    return {
      enabled,
      apiKeyConfigured,
      model,
      freeDailyLimit: parsePositiveIntEnv(process.env.FREE_DAILY_IMAGE_LIMIT, 3, 50),
      paidDailyLimit: parsePositiveIntEnv(process.env.PAID_DAILY_IMAGE_LIMIT, 50, 500),
    };
  }

  async function getImageGenSnapshot(uid: string) {
    const cfg = getImageGenConfig();
    const modSnap = await saasStore.getModuleUsageSnapshot(uid, 'image');
    return {
      enabled: cfg.enabled,
      apiKeyConfigured: cfg.apiKeyConfigured,
      available: cfg.enabled && cfg.apiKeyConfigured,
      defaultModel: cfg.model,
      allowedModels: [...ALLOWED_IMAGE_MODELS],
      tier: modSnap.tier,
      used: modSnap.used,
      limit: modSnap.limit,
      remaining: modSnap.remaining,
      freeDailyLimit: modSnap.tiers.free,
      paidDailyLimit: modSnap.tiers.pro,
      resetAt: modSnap.resetAt,
      scope: 'server-session' as const,
      creditCost: modSnap.creditCost,
      walletBalance: modSnap.walletBalance,
      reason: !cfg.enabled
        ? 'ENABLE_AI_IMAGE_GEN is disabled (default safe mode). No paid API calls are made.'
        : !cfg.apiKeyConfigured
          ? 'GEMINI_API_KEY is not configured in server secrets.'
          : undefined,
    };
  }

  async function getDesignUsageSnapshot(uid: string) {
    const [modSnap, imgSnap] = await Promise.all([
      saasStore.getModuleUsageSnapshot(uid, 'poster'),
      getImageGenSnapshot(uid),
    ]);
    return {
      tier: modSnap.tier,
      used: modSnap.used,
      limit: modSnap.limit,
      remaining: modSnap.remaining,
      resetAt: modSnap.resetAt,
      scope: 'server-session' as const,
      creditCost: modSnap.creditCost,
      walletBalance: modSnap.walletBalance,
      imageGenerationAvailable: imgSnap.available,
      imageGen: imgSnap,
    };
  }

  function isSafeHexColor(value: unknown, fallback: string): string {
    return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim())
      ? value.trim()
      : fallback;
  }

  const ALLOWED_DESIGN_TYPES = new Set([
    'logo',
    'social',
    'instagram',
    'youtube',
    'promo',
    'festival',
  ]);
  const ALLOWED_LAYOUTS = new Set([
    'center-spotlight',
    'bold-split',
    'editorial',
    'minimal-frame',
    'diagonal-accent',
  ]);
  const ALLOWED_MOTIFS = new Set([
    'geometric',
    'radial',
    'grid',
    'festive',
    'spotlight',
    'waves',
  ]);

  app.get('/api/design/usage', async (req, res) => {
    try {
      const authHeader = String(req.headers.authorization || '');
      if (!authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'कृपया पहले Firebase से Login करें।' });
      }
      const idToken = authHeader.slice('Bearer '.length).trim();
      const verifiedUser = await verifyFirebaseIdToken(idToken);
      await saasStore.syncUserFromAuth(verifiedUser);
      return res.json(await getDesignUsageSnapshot(verifiedUser.uid));
    } catch {
      return res.status(401).json({
        error: 'Firebase Login सत्र अमान्य या समाप्त हो गया है। कृपया दोबारा Login करें।',
      });
    }
  });

  app.post('/api/design/generate', async (req, res) => {
    let reservedUid: string | null = null;
    let creditTxId: string | null = null;
    let creditDayKey: string | null = null;

    try {
      const authHeader = String(req.headers.authorization || '');
      if (!authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'कृपया पहले Firebase से Login करें।' });
      }
      const idToken = authHeader.slice('Bearer '.length).trim();
      if (!idToken) {
        return res.status(401).json({ error: 'कृपया पहले Firebase से Login करें।' });
      }

      let verifiedUser: VerifiedFirebaseUser;
      try {
        verifiedUser = await verifyFirebaseIdToken(idToken);
      } catch {
        return res.status(401).json({
          error: 'Firebase Login सत्र अमान्य या समाप्त हो गया है। कृपया दोबारा Login करें।',
        });
      }

      if (isRateLimited(verifiedUser.uid)) {
        return res.status(429).json({
          error: 'बहुत अधिक अनुरोध भेजे गए हैं। कृपया कुछ सेकंड रुककर पुनः प्रयास करें।',
        });
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(500).json({
          error: 'GEMINI_API_KEY सर्वर के Settings > Secrets में सेट नहीं है।',
        });
      }

      const body =
        req.body && typeof req.body === 'object' && !Array.isArray(req.body)
          ? (req.body as Record<string, unknown>)
          : null;
      if (!body) {
        return res.status(400).json({ error: 'अमान्य अनुरोध डेटा।' });
      }

      const rawType = typeof body.designType === 'string' ? body.designType.trim() : 'social';
      const designType = ALLOWED_DESIGN_TYPES.has(rawType) ? rawType : 'social';
      const language = body.language === 'en' ? 'en' : 'hi';
      const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 1200) : '';
      const brandName = typeof body.brandName === 'string' ? body.brandName.trim().slice(0, 80) : '';
      const tagline = typeof body.tagline === 'string' ? body.tagline.trim().slice(0, 140) : '';
      const offerBadge = typeof body.offerBadge === 'string' ? body.offerBadge.trim().slice(0, 40) : '';
      const ctaText = typeof body.ctaText === 'string' ? body.ctaText.trim().slice(0, 50) : '';
      const primaryColor = isSafeHexColor(body.primaryColor, '#2563eb');
      const accentColor = isSafeHexColor(body.accentColor, '#7c3aed');

      if (!prompt && !brandName) {
        return res.status(400).json({
          error: 'कृपया अपने बिज़नेस का नाम या डिज़ाइन का विवरण लिखें।',
        });
      }

      // Single authoritative plan-aware daily limit + credit reservation
      const creditRes = await saasStore.reserveCreditsForModule(
        verifiedUser,
        'poster',
        `Poster & Logo (${designType})`
      );
      if (!creditRes.ok) {
        return res.status(creditRes.httpStatus).json({
          error: creditRes.error,
          code: creditRes.code,
          walletBalance: creditRes.walletBalance,
          requiredCredits: creditRes.requiredCredits,
          usage: await getDesignUsageSnapshot(verifiedUser.uid),
        });
      }
      reservedUid = verifiedUser.uid;
      creditTxId = creditRes.txId;
      creditDayKey = creditRes.dayKey;

      const designSchema = {
        type: 'object',
        properties: {
          headline: { type: 'string' },
          subheadline: { type: 'string' },
          badgeText: { type: 'string' },
          ctaText: { type: 'string' },
          hashtags: { type: 'array', items: { type: 'string' } },
          layoutStyle: { type: 'string' },
          decorativeMotif: { type: 'string' },
          bgStart: { type: 'string' },
          bgEnd: { type: 'string' },
          primary: { type: 'string' },
          accent: { type: 'string' },
          textPrimary: { type: 'string' },
          textSecondary: { type: 'string' },
          logoSvg: { type: 'string' },
          designNotes: { type: 'string' },
        },
        required: [
          'headline',
          'subheadline',
          'badgeText',
          'ctaText',
          'hashtags',
          'layoutStyle',
          'decorativeMotif',
          'bgStart',
          'bgEnd',
          'primary',
          'accent',
          'textPrimary',
          'textSecondary',
          'logoSvg',
          'designNotes',
        ],
      };

      const sysInstruction = `You are RUDRA AI Poster & Logo Designer.
Generate strictly valid JSON matching the requested schema.
Write headline, subheadline, badgeText, ctaText, and designNotes in ${
        language === 'hi'
          ? 'simple, punchy, natural Hindi (Devanagari script) suitable for Indian audiences (brand name can stay in English if given)'
          : 'concise, high-impact English'
      }.
layoutStyle must be one of: "center-spotlight", "bold-split", "editorial", "minimal-frame", "diagonal-accent".
decorativeMotif must be one of: "geometric", "radial", "grid", "festive", "spotlight", "waves".
bgStart, bgEnd, primary, accent, textPrimary, textSecondary must be 6-digit hex colors (#rrggbb) with high contrast between background and textPrimary.
logoSvg MUST be a clean, original, minimal geometric vector mark inside <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">...</svg> using ONLY basic shapes (<rect>, <circle>, <ellipse>, <path>, <polygon>, <line>, <defs>, <linearGradient>, <stop>, <text>). Never use <script>, <image>, <foreignObject>, external URLs, or event handlers. Never make fake earnings claims or copy copyrighted brand logos.`;

      const userPrompt = [
        `Design Type: ${designType}`,
        `Output Language: ${language}`,
        brandName ? `Brand Name: ${brandName}` : '',
        tagline ? `Tagline / Subtitle: ${tagline}` : '',
        offerBadge ? `Offer / Badge Hint: ${offerBadge}` : '',
        ctaText ? `CTA Hint: ${ctaText}` : '',
        `Preferred Primary Color: ${primaryColor}`,
        `Preferred Accent Color: ${accentColor}`,
        prompt ? `Creative Brief: ${prompt}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const configuredModel = (process.env.GEMINI_MODEL || '').trim();
      const model = configuredModel || 'gemini-3.5-flash-lite';

      const interaction = await ai.interactions.create({
        model,
        input: userPrompt,
        system_instruction: sysInstruction,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: designSchema,
        },
      });

      const { text: rawJson, blockReason } = extractInteractionText(interaction);
      if (!rawJson) {
        const err = new Error(
          blockReason ? `Gemini interaction failed (${blockReason})` : 'Gemini से खाली डिज़ाइन रिस्पॉन्स मिला।'
        ) as Error & { status?: number };
        if (blockReason && isCopyrightRecitationText(blockReason)) {
          err.status = 400;
        }
        throw err;
      }

      const parsed = JSON.parse(rawJson) as Record<string, unknown>;
      const sanitizedSvg =
        typeof parsed.logoSvg === 'string' ? sanitizeLogoSvg(parsed.logoSvg) : null;
      const svgFallbackUsed = !sanitizedSvg;
      const finalLogoSvg =
        sanitizedSvg ||
        buildFallbackGeometricSvg(
          brandName || String(parsed.headline || 'R'),
          isSafeHexColor(parsed.primary, primaryColor),
          isSafeHexColor(parsed.accent, accentColor)
        );

      const layoutStyle =
        typeof parsed.layoutStyle === 'string' && ALLOWED_LAYOUTS.has(parsed.layoutStyle)
          ? parsed.layoutStyle
          : designType === 'logo'
            ? 'center-spotlight'
            : designType === 'youtube'
              ? 'diagonal-accent'
              : 'bold-split';

      const decorativeMotif =
        typeof parsed.decorativeMotif === 'string' && ALLOWED_MOTIFS.has(parsed.decorativeMotif)
          ? parsed.decorativeMotif
          : designType === 'festival'
            ? 'festive'
            : designType === 'logo'
              ? 'radial'
              : 'geometric';

      const hashtags = Array.isArray(parsed.hashtags)
        ? parsed.hashtags
            .filter((item): item is string => typeof item === 'string')
            .slice(0, 10)
            .map((h) => h.trim().slice(0, 40))
            .filter(Boolean)
        : [];

      await saasStore.completeCreditReservation(verifiedUser.uid, creditTxId);
      return res.json({
        design: {
          headline:
            typeof parsed.headline === 'string' && parsed.headline.trim()
              ? parsed.headline.trim().slice(0, 100)
              : brandName || 'RUDRA AI',
          subheadline:
            typeof parsed.subheadline === 'string'
              ? parsed.subheadline.trim().slice(0, 200)
              : tagline,
          badgeText:
            typeof parsed.badgeText === 'string'
              ? parsed.badgeText.trim().slice(0, 40)
              : offerBadge,
          ctaText:
            typeof parsed.ctaText === 'string'
              ? parsed.ctaText.trim().slice(0, 50)
              : ctaText,
          hashtags,
          layoutStyle,
          decorativeMotif,
          palette: {
            bgStart: isSafeHexColor(parsed.bgStart, '#0b1224'),
            bgEnd: isSafeHexColor(parsed.bgEnd, '#1a1038'),
            primary: isSafeHexColor(parsed.primary, primaryColor),
            accent: isSafeHexColor(parsed.accent, accentColor),
            textPrimary: isSafeHexColor(parsed.textPrimary, '#f8fafc'),
            textSecondary: isSafeHexColor(parsed.textSecondary, '#cbd5e1'),
          },
          logoSvg: finalLogoSvg,
          designNotes:
            typeof parsed.designNotes === 'string'
              ? parsed.designNotes.trim().slice(0, 260)
              : '',
          svgFallbackUsed,
        },
        usage: await getDesignUsageSnapshot(verifiedUser.uid),
        walletBalance: creditRes.walletBalance,
        creditsCharged: creditRes.cost,
      });
    } catch (error) {
      if (reservedUid && creditTxId && creditDayKey) {
        await saasStore.refundCreditReservation(
          reservedUid,
          creditTxId,
          'poster',
          creditDayKey,
          'Design generation failed'
        );
      }
      console.error('Design generation error:', error);
      const classified = classifyGeminiApiError(error);
      return res.status(classified.httpStatus).json({
        error: classified.error,
        code: classified.code,
        ...(classified.hint ? { hint: classified.hint } : {}),
        ...(reservedUid ? { usage: await getDesignUsageSnapshot(reservedUid) } : {}),
      });
    }
  });

  app.get('/api/design/image-status', async (req, res) => {
    try {
      const authHeader = String(req.headers.authorization || '');
      if (!authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'कृपया पहले Firebase से Login करें।' });
      }
      const idToken = authHeader.slice('Bearer '.length).trim();
      const verifiedUser = await verifyFirebaseIdToken(idToken);
      await saasStore.syncUserFromAuth(verifiedUser);
      return res.json(await getImageGenSnapshot(verifiedUser.uid));
    } catch {
      return res.status(401).json({
        error: 'Firebase Login सत्र अमान्य या समाप्त हो गया है। कृपया दोबारा Login करें।',
      });
    }
  });

  app.post('/api/design/generate-image', async (req, res) => {
    let reservedUid: string | null = null;
    let creditTxId: string | null = null;
    let creditDayKey: string | null = null;

    try {
      const authHeader = String(req.headers.authorization || '');
      if (!authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'कृपया पहले Firebase से Login करें।' });
      }
      const idToken = authHeader.slice('Bearer '.length).trim();
      if (!idToken) {
        return res.status(401).json({ error: 'कृपया पहले Firebase से Login करें।' });
      }

      let verifiedUser: VerifiedFirebaseUser;
      try {
        verifiedUser = await verifyFirebaseIdToken(idToken);
      } catch {
        return res.status(401).json({
          error: 'Firebase Login सत्र अमान्य या समाप्त हो गया है। कृपया दोबारा Login करें।',
        });
      }

      const cfg = getImageGenConfig();

      // Guard 1: Server safety switch OFF by default — NEVER call paid API
      if (!cfg.enabled) {
        return res.status(403).json({
          error:
            'वास्तविक AI Image Generation अभी सुरक्षा मोड में बंद (Disabled) है। किसी भी Paid API या Billing को सक्रिय करने से पहले सर्वर वातावरण में ENABLE_AI_IMAGE_GEN=true सेट होना आवश्यक है।',
          code: 'IMAGE_GEN_DISABLED',
          hint: 'अपनी खुद की फ़ोटो अपलोड करके या निःशुल्क Gemini AI कॉपी व वेक्टर SVG लोगो से पोस्टर अभी भी बना सकते हैं।',
          imageGen: await getImageGenSnapshot(verifiedUser.uid),
        });
      }

      // Guard 2: Missing server-side GEMINI_API_KEY
      if (!cfg.apiKeyConfigured) {
        return res.status(503).json({
          error:
            'सर्वर के Settings > Secrets में GEMINI_API_KEY उपलब्ध नहीं है। वास्तविक AI Image Generation के लिए billing-enabled Paid API Key आवश्यक है।',
          code: 'API_KEY_MISSING',
          imageGen: await getImageGenSnapshot(verifiedUser.uid),
        });
      }

      if (isRateLimited(verifiedUser.uid)) {
        return res.status(429).json({
          error: 'बहुत अधिक अनुरोध भेजे गए हैं। कृपया कुछ सेकंड रुककर पुनः प्रयास करें।',
          imageGen: await getImageGenSnapshot(verifiedUser.uid),
        });
      }

      const body =
        req.body && typeof req.body === 'object' && !Array.isArray(req.body)
          ? (req.body as Record<string, unknown>)
          : null;
      if (!body) {
        return res.status(400).json({ error: 'अमान्य अनुरोध डेटा।' });
      }

      const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 1200) : '';
      if (!prompt) {
        return res.status(400).json({
          error: 'कृपया अपनी इमेज का विवरण (हिंदी या English में) लिखें।',
        });
      }

      const rawCategory = typeof body.category === 'string' ? body.category.trim().slice(0, 40) : 'poster';
      const rawAspect = typeof body.aspectRatio === 'string' ? body.aspectRatio.trim() : '1:1';
      const aspectRatio = ALLOWED_IMAGE_ASPECT_RATIOS.has(rawAspect) ? rawAspect : '1:1';
      const rawModel = typeof body.model === 'string' ? body.model.trim() : cfg.model;
      const selectedModel: AllowedImageModel = (ALLOWED_IMAGE_MODELS as readonly string[]).includes(rawModel)
        ? (rawModel as AllowedImageModel)
        : cfg.model;
      const rawSize = typeof body.imageSize === 'string' ? body.imageSize.trim().toUpperCase() : '1K';
      const imageSize = ALLOWED_IMAGE_SIZES.has(rawSize) ? rawSize : '1K';

      // Guard 3: Single authoritative plan-aware daily limit + credit reservation
      const creditRes = await saasStore.reserveCreditsForModule(
        verifiedUser,
        'image',
        `AI Image (${selectedModel})`
      );
      if (!creditRes.ok) {
        return res.status(creditRes.httpStatus).json({
          error: creditRes.error,
          code: creditRes.code,
          walletBalance: creditRes.walletBalance,
          requiredCredits: creditRes.requiredCredits,
          imageGen: await getImageGenSnapshot(verifiedUser.uid),
        });
      }
      reservedUid = verifiedUser.uid;
      creditTxId = creditRes.txId;
      creditDayKey = creditRes.dayKey;

      const ai = getGeminiClient();
      if (!ai) {
        throw Object.assign(new Error('GEMINI_API_KEY missing'), { status: 503 });
      }

      const composedPrompt = [
        `Create a high-quality, original visual for category "${rawCategory}" suitable for modern commercial/social design.`,
        'Do not copy copyrighted logos, trademarks, or celebrity likenesses.',
        `User prompt: ${prompt}`,
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: selectedModel,
        input: composedPrompt,
        response_format: {
          type: 'image',
          aspect_ratio: aspectRatio,
          ...(selectedModel === 'gemini-nano-banana-3' ? { image_size: imageSize } : {}),
        },
        store: false,
      });

      let imgData: string | undefined = interaction.output_image?.data;
      let imgMime: string | undefined = interaction.output_image?.mime_type;

      if (!imgData && Array.isArray(interaction.steps)) {
        for (const step of interaction.steps) {
          const s = step as { type?: string; content?: Array<{ type?: string; data?: string; mime_type?: string }> };
          if (s.type === 'model_output' && Array.isArray(s.content)) {
            for (const block of s.content) {
              if (block.type === 'image' && block.data) {
                imgData = block.data;
                imgMime = block.mime_type;
                break;
              }
            }
          }
          if (imgData) break;
        }
      }

      if (!imgData) {
        throw Object.assign(
          new Error('Gemini से इमेज डेटा प्राप्त नहीं हुआ। कृपया अलग शब्दों में प्रॉम्प्ट लिखकर प्रयास करें।'),
          { status: 502 }
        );
      }

      const safeMime =
        imgMime && /^image\/(png|jpeg|webp)$/i.test(imgMime) ? imgMime : 'image/png';

      await saasStore.completeCreditReservation(verifiedUser.uid, creditTxId);
      return res.json({
        imageDataUrl: `data:${safeMime};base64,${imgData}`,
        mimeType: safeMime,
        model: selectedModel,
        aspectRatio,
        imageSize: selectedModel === 'gemini-nano-banana-3' ? imageSize : 'auto',
        imageGen: await getImageGenSnapshot(verifiedUser.uid),
        walletBalance: creditRes.walletBalance,
        creditsCharged: creditRes.cost,
      });
    } catch (error) {
      if (reservedUid && creditTxId && creditDayKey) {
        await saasStore.refundCreditReservation(
          reservedUid,
          creditTxId,
          'image',
          creditDayKey,
          'AI image generation failed'
        );
      }
      console.error('AI Image generation error:', error);
      const errObj = error as { status?: number; statusCode?: number; message?: string };
      const status = errObj?.status || errObj?.statusCode || 500;
      const msgLower = String(errObj?.message || '').toLowerCase();

      if (
        status === 403 ||
        status === 429 ||
        msgLower.includes('resource_exhausted') ||
        msgLower.includes('permission_denied') ||
        msgLower.includes('billing') ||
        msgLower.includes('quota')
      ) {
        return res.status(status === 403 ? 403 : 429).json({
          error:
            'यह Gemini Image मॉडल billing-enabled (Paid) API Key मांगता है या इसकी वर्तमान कोटा सीमा समाप्त है।',
          code: 'PAID_KEY_REQUIRED',
          hint: 'कृपया Settings > Secrets में अपनी API Key जाँचें। आपका Free इमेज स्लॉट वापस (refund) कर दिया गया है।',
          ...(reservedUid ? { imageGen: await getImageGenSnapshot(reservedUid) } : {}),
        });
      }

      const classified = classifyGeminiApiError(error);
      return res.status(classified.httpStatus).json({
        error: classified.error,
        code: classified.code,
        ...(classified.hint ? { hint: classified.hint } : {}),
        ...(reservedUid ? { imageGen: await getImageGenSnapshot(reservedUid) } : {}),
      });
    }
  });

  // ---- Module 3: Social Media Content Creator (Plan-aware limits & credits via saasStore) ----

  const ALLOWED_SOCIAL_FORMATS = new Set([
    'instagram-reels',
    'youtube-shorts',
    'youtube-long',
    'facebook-post',
    'instagram-caption',
    'viral-hooks',
    'trending-hashtags',
    'whatsapp-business',
    'product-promotion',
    'motivational-edu',
  ]);
  const ALLOWED_SOCIAL_LANGUAGES = new Set(['hi', 'en', 'hinglish']);
  const ALLOWED_SOCIAL_LENGTHS = new Set(['short', 'medium', 'long']);
  const ALLOWED_SOCIAL_AUDIENCES = new Set([
    'students',
    'creators',
    'professionals',
    'business-owners',
    'general',
  ]);
  const ALLOWED_SOCIAL_CATEGORIES = new Set([
    'education',
    'business',
    'technology',
    'motivation',
    'fitness',
    'food',
    'fashion',
    'finance',
    'entertainment',
    'local-service',
  ]);

  async function getSocialUsageSnapshot(uid: string) {
    const modSnap = await saasStore.getModuleUsageSnapshot(uid, 'social');
    return {
      tier: modSnap.tier,
      used: modSnap.used,
      limit: modSnap.limit,
      remaining: modSnap.remaining,
      tiers: modSnap.tiers,
      resetAt: modSnap.resetAt,
      scope: 'server-session' as const,
      billingActive: modSnap.billingActive,
      creditCost: modSnap.creditCost,
      walletBalance: modSnap.walletBalance,
    };
  }

  function cleanStringList(input: unknown, maxItems: number, maxLen: number): string[] {
    if (!Array.isArray(input)) return [];
    return input
      .filter((item): item is string => typeof item === 'string')
      .map((s) => s.trim().slice(0, maxLen))
      .filter(Boolean)
      .slice(0, maxItems);
  }

  app.get('/api/social/usage', async (req, res) => {
    try {
      const authHeader = String(req.headers.authorization || '');
      if (!authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'कृपया पहले Firebase से Login करें।' });
      }
      const idToken = authHeader.slice('Bearer '.length).trim();
      const verifiedUser = await verifyFirebaseIdToken(idToken);
      await saasStore.syncUserFromAuth(verifiedUser);
      return res.json(await getSocialUsageSnapshot(verifiedUser.uid));
    } catch {
      return res.status(401).json({
        error: 'Firebase Login सत्र अमान्य या समाप्त हो गया है। कृपया दोबारा Login करें।',
      });
    }
  });

  app.post('/api/social/generate', async (req, res) => {
    let reservedUid: string | null = null;
    let creditTxId: string | null = null;
    let creditDayKey: string | null = null;

    try {
      const authHeader = String(req.headers.authorization || '');
      if (!authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'कृपया पहले Firebase से Login करें।' });
      }
      const idToken = authHeader.slice('Bearer '.length).trim();
      if (!idToken) {
        return res.status(401).json({ error: 'कृपया पहले Firebase से Login करें।' });
      }

      let verifiedUser: VerifiedFirebaseUser;
      try {
        verifiedUser = await verifyFirebaseIdToken(idToken);
      } catch {
        return res.status(401).json({
          error: 'Firebase Login सत्र अमान्य या समाप्त हो गया है। कृपया दोबारा Login करें।',
        });
      }

      if (isRateLimited(verifiedUser.uid)) {
        return res.status(429).json({
          error: 'बहुत अधिक अनुरोध भेजे गए हैं। कृपया कुछ सेकंड रुककर पुनः प्रयास करें।',
        });
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(500).json({
          error: 'GEMINI_API_KEY सर्वर के Settings > Secrets में सेट नहीं है।',
        });
      }

      const body =
        req.body && typeof req.body === 'object' && !Array.isArray(req.body)
          ? (req.body as Record<string, unknown>)
          : null;
      if (!body) {
        return res.status(400).json({ error: 'अमान्य अनुरोध डेटा।' });
      }

      const rawFormat = typeof body.format === 'string' ? body.format.trim() : 'instagram-reels';
      const format = ALLOWED_SOCIAL_FORMATS.has(rawFormat) ? rawFormat : 'instagram-reels';
      const rawLang = typeof body.language === 'string' ? body.language.trim() : 'hi';
      const language = ALLOWED_SOCIAL_LANGUAGES.has(rawLang) ? rawLang : 'hi';
      const rawLength = typeof body.length === 'string' ? body.length.trim() : 'medium';
      const length = ALLOWED_SOCIAL_LENGTHS.has(rawLength) ? rawLength : 'medium';
      const rawAudience = typeof body.audience === 'string' ? body.audience.trim() : 'general';
      const audience = ALLOWED_SOCIAL_AUDIENCES.has(rawAudience) ? rawAudience : 'general';
      const rawCategory = typeof body.category === 'string' ? body.category.trim() : 'business';
      const category = ALLOWED_SOCIAL_CATEGORIES.has(rawCategory) ? rawCategory : 'business';

      const topic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 600) : '';
      const brandName =
        typeof body.brandName === 'string' ? body.brandName.trim().slice(0, 100) : '';
      const extraDetails =
        typeof body.extraDetails === 'string' ? body.extraDetails.trim().slice(0, 1000) : '';

      if (!topic) {
        return res.status(400).json({
          error: 'कृपया कंटेंट का विषय (Topic) लिखें।',
        });
      }

      const creditRes = await saasStore.reserveCreditsForModule(
        verifiedUser,
        'social',
        `Social Content (${format})`
      );
      if (!creditRes.ok) {
        return res.status(creditRes.httpStatus).json({
          error: creditRes.error,
          code: creditRes.code,
          walletBalance: creditRes.walletBalance,
          requiredCredits: creditRes.requiredCredits,
          usage: await getSocialUsageSnapshot(verifiedUser.uid),
        });
      }
      reservedUid = verifiedUser.uid;
      creditTxId = creditRes.txId;
      creditDayKey = creditRes.dayKey;

      const isVideoFormat =
        format === 'instagram-reels' ||
        format === 'youtube-shorts' ||
        format === 'youtube-long';
      const isWhatsAppOrPromo =
        format === 'whatsapp-business' || format === 'product-promotion';

      const langInstruction =
        language === 'hi'
          ? 'natural, clear, engaging Hindi in Devanagari script (common brand/tech terms may stay in English)'
          : language === 'hinglish'
            ? 'natural, conversational Hinglish (Hindi written in Roman/Latin script mixed with everyday English words, popular among Indian social media creators)'
            : 'clear, engaging, modern English';

      const lengthInstruction =
        length === 'short'
          ? 'Keep content crisp and punchy (15–30s for video scripts, 2–4 scenes, concise captions/messages).'
          : length === 'long'
            ? 'Make content comprehensive and rich (3–8 min outline for YouTube Long or detailed 60–90s for Reels/Shorts, 6–10 scenes, thorough caption/post/message).'
            : 'Keep content balanced and complete (45–60s for video scripts, 4–6 scenes, well-structured caption/post/message).';

      const socialSchema = {
        type: 'object',
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          hook: { type: 'string' },
          viralHooks: { type: 'array', items: { type: 'string' } },
          mainContent: { type: 'string' },
          scenes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                timeRange: { type: 'string' },
                visual: { type: 'string' },
                dialogue: { type: 'string' },
              },
              required: ['timeRange', 'visual', 'dialogue'],
            },
          },
          voiceover: { type: 'string' },
          cta: { type: 'string' },
          hashtags: { type: 'array', items: { type: 'string' } },
          whatsappVariations: { type: 'array', items: { type: 'string' } },
          tips: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'title',
          'description',
          'hook',
          'viralHooks',
          'mainContent',
          'scenes',
          'voiceover',
          'cta',
          'hashtags',
          'whatsappVariations',
          'tips',
        ],
      };

      const sysInstruction = `You are RUDRA AI Social Media Content Creator.
Return strictly valid JSON matching the requested schema. No markdown fences around JSON.
Write all text fields in ${langInstruction}.
${lengthInstruction}
Format guidance:
- Requested format: ${format}.
- Target audience: ${audience}.
- Category: ${category}.
- Provide a compelling "title", concise platform-ready "description", strong opening "hook", 4–5 scroll-stopping "viralHooks", and a ready-to-publish "mainContent".
- ${
        isVideoFormat
          ? 'Provide a detailed scene-by-scene script in "scenes" with realistic timeRange (e.g. "0:00–0:03"), clear camera/visual direction in "visual", and spoken/on-screen lines in "dialogue". Also write a smooth, recording-ready "voiceover" script.'
          : 'Include 2–4 suggested visual shot/slide ideas in "scenes" (with Slide/Part labels in timeRange) so the creator can pair visuals with the post, and a short optional narration in "voiceover" (or empty string if not applicable).'
      }
- Provide a strong, natural "cta" (Call To Action) appropriate for ${audience}.
- Provide 8–15 relevant "hashtags" (each starting with "#", mix of broad and niche tags — do NOT invent fake live trend metrics).
- ${
        isWhatsAppOrPromo
          ? 'Provide 2–3 distinct ready-to-send promotional/follow-up message variants in "whatsappVariations" (friendly, urgent offer, gentle follow-up).'
          : 'Leave "whatsappVariations" as an empty array unless useful short shareable message variants add clear value.'
      }
- Provide 2–4 practical, honest creator tips in "tips".
- Never make fake earnings guarantees, medical/financial guarantees, or copy copyrighted works.`;

      const userPrompt = [
        `Format: ${format}`,
        `Topic: ${topic}`,
        brandName ? `Brand / Channel Name: ${brandName}` : '',
        `Audience: ${audience}`,
        `Category: ${category}`,
        `Output Language: ${language}`,
        `Desired Length: ${length}`,
        extraDetails ? `Extra Instructions / Offer Details: ${extraDetails}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const configuredModel = (process.env.GEMINI_MODEL || '').trim();
      const primaryModel = configuredModel || 'gemini-3.5-flash-lite';
      const fallbackModel =
        primaryModel === 'gemini-3.5-flash-lite'
          ? 'gemini-4-hydrogen'
          : 'gemini-3.5-flash-lite';
      const candidates = [primaryModel, fallbackModel];

      let rawJson = '';
      let lastErr: unknown;
      for (let i = 0; i < candidates.length; i++) {
        const model = candidates[i];
        try {
          const interaction = await ai.interactions.create({
            model,
            input: userPrompt,
            system_instruction: sysInstruction,
            ...(model === 'gemini-4-hydrogen'
              ? { generation_config: { thinking_level: 'low' as const } }
              : {}),
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: socialSchema,
            },
          });
          const { text, blockReason } = extractInteractionText(interaction);
          if (text) {
            rawJson = text;
            break;
          }
          const emptyErr = new Error(
            blockReason
              ? `Gemini interaction failed (${blockReason})`
              : 'Gemini से खाली कंटेंट रिस्पॉन्स मिला।'
          ) as Error & { status?: number };
          if (blockReason && isCopyrightRecitationText(blockReason)) {
            emptyErr.status = 400;
          }
          throw emptyErr;
        } catch (err) {
          lastErr = err;
          if (!isTransientModelError(err) || i === candidates.length - 1) {
            throw err;
          }
          await sleep(1000);
        }
      }

      if (!rawJson) {
        throw lastErr instanceof Error
          ? lastErr
          : new Error('Gemini से सोशल मीडिया कंटेंट नहीं बन सका।');
      }

      const parsed = JSON.parse(rawJson) as Record<string, unknown>;
      const rawScenes = Array.isArray(parsed.scenes) ? parsed.scenes : [];
      const scenes = rawScenes
        .filter(
          (item): item is Record<string, unknown> =>
            Boolean(item && typeof item === 'object')
        )
        .slice(0, 14)
        .map((scene, idx) => ({
          timeRange:
            typeof scene.timeRange === 'string' && scene.timeRange.trim()
              ? scene.timeRange.trim().slice(0, 40)
              : `Scene ${idx + 1}`,
          visual:
            typeof scene.visual === 'string' ? scene.visual.trim().slice(0, 600) : '',
          dialogue:
            typeof scene.dialogue === 'string' ? scene.dialogue.trim().slice(0, 1000) : '',
        }))
        .filter((s) => s.visual || s.dialogue);

      const hashtags = cleanStringList(parsed.hashtags, 25, 50).map((tag) => {
        const cleaned = tag.replace(/\s+/g, '');
        return cleaned.startsWith('#') ? cleaned : `#${cleaned}`;
      });

      const content = {
        title:
          typeof parsed.title === 'string' && parsed.title.trim()
            ? parsed.title.trim().slice(0, 180)
            : topic.slice(0, 120),
        description:
          typeof parsed.description === 'string'
            ? parsed.description.trim().slice(0, 1200)
            : '',
        hook:
          typeof parsed.hook === 'string' ? parsed.hook.trim().slice(0, 500) : '',
        viralHooks: cleanStringList(parsed.viralHooks, 10, 400),
        mainContent:
          typeof parsed.mainContent === 'string'
            ? parsed.mainContent.trim().slice(0, 12000)
            : '',
        scenes,
        voiceover:
          typeof parsed.voiceover === 'string'
            ? parsed.voiceover.trim().slice(0, 10000)
            : '',
        cta:
          typeof parsed.cta === 'string' ? parsed.cta.trim().slice(0, 600) : '',
        hashtags,
        whatsappVariations: cleanStringList(parsed.whatsappVariations, 5, 2500),
        tips: cleanStringList(parsed.tips, 6, 400),
      };

      await saasStore.completeCreditReservation(verifiedUser.uid, creditTxId);
      return res.json({
        content,
        usage: await getSocialUsageSnapshot(verifiedUser.uid),
        walletBalance: creditRes.walletBalance,
        creditsCharged: creditRes.cost,
      });
    } catch (error) {
      if (reservedUid && creditTxId && creditDayKey) {
        await saasStore.refundCreditReservation(
          reservedUid,
          creditTxId,
          'social',
          creditDayKey,
          'Social generation failed'
        );
      }
      console.error('Social content generation error:', error);
      const classified = classifyGeminiApiError(error);
      return res.status(classified.httpStatus).json({
        error: classified.error,
        code: classified.code,
        ...(classified.hint ? { hint: classified.hint } : {}),
        ...(reservedUid ? { usage: await getSocialUsageSnapshot(reservedUid) } : {}),
      });
    }
  });

  // ---- Module 4: AI Business Launcher (Plan-aware limits & credits via saasStore) ----

  const ALLOWED_BUSINESS_TOOLS = new Set([
    'starter-kit',
    'business-idea',
    'business-name',
    'brand-tagline',
    'business-plan',
    'target-audience',
    'product-service-ideas',
    'marketing-strategy',
    'offer-pricing',
    'customer-script',
    'landing-page-content',
    'growth-planner',
    'competitor-analysis',
  ]);
  const ALLOWED_BUSINESS_CATEGORIES = new Set([
    'retail-shop',
    'food-bakery',
    'education-coaching',
    'digital-agency',
    'fashion-beauty',
    'health-fitness',
    'tech-saas',
    'freelancing',
    'home-business',
    'local-services',
  ]);
  const ALLOWED_BUSINESS_TYPES = new Set([
    'online',
    'offline-local',
    'hybrid',
    'service-agency',
    'product-ecommerce',
    'digital-product',
  ]);
  const ALLOWED_BUSINESS_BUDGETS = new Set([
    'under-10k',
    '10k-50k',
    '50k-2l',
    '2l-10l',
    'above-10l',
  ]);
  const ALLOWED_BUSINESS_LEVELS = new Set(['beginner', 'advanced']);
  const ALLOWED_BUSINESS_LANGUAGES = new Set(['hi', 'hinglish', 'en']);

  async function getBusinessUsageSnapshot(uid: string) {
    const modSnap = await saasStore.getModuleUsageSnapshot(uid, 'business');
    return {
      tier: modSnap.tier,
      used: modSnap.used,
      limit: modSnap.limit,
      remaining: modSnap.remaining,
      tiers: modSnap.tiers,
      resetAt: modSnap.resetAt,
      scope: 'server-session' as const,
      billingActive: modSnap.billingActive,
      creditCost: modSnap.creditCost,
      walletBalance: modSnap.walletBalance,
    };
  }

  app.get('/api/business/usage', async (req, res) => {
    try {
      const authHeader = String(req.headers.authorization || '');
      if (!authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'कृपया पहले Firebase से Login करें।' });
      }
      const idToken = authHeader.slice('Bearer '.length).trim();
      const verifiedUser = await verifyFirebaseIdToken(idToken);
      await saasStore.syncUserFromAuth(verifiedUser);
      return res.json(await getBusinessUsageSnapshot(verifiedUser.uid));
    } catch {
      return res.status(401).json({
        error: 'Firebase Login सत्र अमान्य या समाप्त हो गया है। कृपया दोबारा Login करें।',
      });
    }
  });

  app.post('/api/business/generate', async (req, res) => {
    let reservedUid: string | null = null;
    let creditTxId: string | null = null;
    let creditDayKey: string | null = null;

    try {
      const authHeader = String(req.headers.authorization || '');
      if (!authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'कृपया पहले Firebase से Login करें।' });
      }
      const idToken = authHeader.slice('Bearer '.length).trim();
      if (!idToken) {
        return res.status(401).json({ error: 'कृपया पहले Firebase से Login करें।' });
      }

      let verifiedUser: VerifiedFirebaseUser;
      try {
        verifiedUser = await verifyFirebaseIdToken(idToken);
      } catch {
        return res.status(401).json({
          error: 'Firebase Login सत्र अमान्य या समाप्त हो गया है। कृपया दोबारा Login करें।',
        });
      }

      if (isRateLimited(verifiedUser.uid)) {
        return res.status(429).json({
          error: 'बहुत अधिक अनुरोध भेजे गए हैं। कृपया कुछ सेकंड रुककर पुनः प्रयास करें।',
        });
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(500).json({
          error: 'GEMINI_API_KEY सर्वर के Settings > Secrets में सेट नहीं है।',
        });
      }

      const body =
        req.body && typeof req.body === 'object' && !Array.isArray(req.body)
          ? (req.body as Record<string, unknown>)
          : null;
      if (!body) {
        return res.status(400).json({ error: 'अमान्य अनुरोध डेटा।' });
      }

      const rawTool = typeof body.toolId === 'string' ? body.toolId.trim() : 'starter-kit';
      const toolId = ALLOWED_BUSINESS_TOOLS.has(rawTool) ? rawTool : 'starter-kit';
      const rawCat = typeof body.category === 'string' ? body.category.trim() : 'digital-agency';
      const category = ALLOWED_BUSINESS_CATEGORIES.has(rawCat) ? rawCat : 'digital-agency';
      const rawType = typeof body.businessType === 'string' ? body.businessType.trim() : 'hybrid';
      const businessType = ALLOWED_BUSINESS_TYPES.has(rawType) ? rawType : 'hybrid';
      const rawBudget = typeof body.budget === 'string' ? body.budget.trim() : '10k-50k';
      const budget = ALLOWED_BUSINESS_BUDGETS.has(rawBudget) ? rawBudget : '10k-50k';
      const rawLevel = typeof body.level === 'string' ? body.level.trim() : 'beginner';
      const level = ALLOWED_BUSINESS_LEVELS.has(rawLevel) ? rawLevel : 'beginner';
      const rawLang = typeof body.language === 'string' ? body.language.trim() : 'hi';
      const language = ALLOWED_BUSINESS_LANGUAGES.has(rawLang) ? rawLang : 'hi';

      const businessIdea =
        typeof body.businessIdea === 'string' ? body.businessIdea.trim().slice(0, 800) : '';
      const location =
        typeof body.location === 'string' ? body.location.trim().slice(0, 200) : '';
      const targetAudience =
        typeof body.targetAudience === 'string' ? body.targetAudience.trim().slice(0, 300) : '';
      const extraNotes =
        typeof body.extraNotes === 'string' ? body.extraNotes.trim().slice(0, 1000) : '';

      if (!businessIdea) {
        return res.status(400).json({
          error: 'कृपया अपने बिज़नेस का आइडिया या विवरण लिखें।',
        });
      }

      const creditRes = await saasStore.reserveCreditsForModule(
        verifiedUser,
        'business',
        `Business Launcher (${toolId})`
      );
      if (!creditRes.ok) {
        return res.status(creditRes.httpStatus).json({
          error: creditRes.error,
          code: creditRes.code,
          walletBalance: creditRes.walletBalance,
          requiredCredits: creditRes.requiredCredits,
          usage: await getBusinessUsageSnapshot(verifiedUser.uid),
        });
      }
      reservedUid = verifiedUser.uid;
      creditTxId = creditRes.txId;
      creditDayKey = creditRes.dayKey;

      const langInstruction =
        language === 'hi'
          ? 'clear, practical Hindi in Devanagari script (brand names and common business/tech terms can stay in English)'
          : language === 'hinglish'
            ? 'natural, practical Hinglish (Hindi written in Roman/Latin script mixed with everyday English business words)'
            : 'clear, professional, actionable English';

      const levelInstruction =
        level === 'advanced'
          ? 'Provide deeper strategic insights, structured execution frameworks, unit-economics considerations, retention loops, and operational checklists.'
          : 'Keep language beginner-friendly, simple, step-by-step, and realistic for first-time Indian entrepreneurs starting on a practical budget.';

      const businessSchema = {
        type: 'object',
        properties: {
          businessName: { type: 'string' },
          tagline: { type: 'string' },
          summary: { type: 'string' },
          nameIdeas: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                tagline: { type: 'string' },
                reason: { type: 'string' },
              },
              required: ['name', 'tagline', 'reason'],
            },
          },
          mainPlan: { type: 'string' },
          targetCustomers: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                segment: { type: 'string' },
                needs: { type: 'string' },
                channel: { type: 'string' },
              },
              required: ['segment', 'needs', 'channel'],
            },
          },
          productsOrOffers: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                priceSuggestion: { type: 'string' },
                value: { type: 'string' },
              },
              required: ['name', 'priceSuggestion', 'value'],
            },
          },
          marketingStrategy: { type: 'array', items: { type: 'string' } },
          socialMediaPlan: { type: 'array', items: { type: 'string' } },
          whatsappMessages: { type: 'array', items: { type: 'string' } },
          roadmap30Days: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                phase: { type: 'string' },
                actions: { type: 'array', items: { type: 'string' } },
              },
              required: ['phase', 'actions'],
            },
          },
          landingPageDraft: {
            type: 'object',
            properties: {
              headline: { type: 'string' },
              subheadline: { type: 'string' },
              benefits: { type: 'array', items: { type: 'string' } },
              cta: { type: 'string' },
            },
            required: ['headline', 'subheadline', 'benefits', 'cta'],
          },
          competitorFramework: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                aspect: { type: 'string' },
                howToCompare: { type: 'string' },
                differentiationIdea: { type: 'string' },
              },
              required: ['aspect', 'howToCompare', 'differentiationIdea'],
            },
          },
          disclaimerNote: { type: 'string' },
        },
        required: [
          'businessName',
          'tagline',
          'summary',
          'nameIdeas',
          'mainPlan',
          'targetCustomers',
          'productsOrOffers',
          'marketingStrategy',
          'socialMediaPlan',
          'whatsappMessages',
          'roadmap30Days',
          'landingPageDraft',
          'competitorFramework',
          'disclaimerNote',
        ],
      };

      const isStarterKit = toolId === 'starter-kit';
      const sysInstruction = `You are RUDRA AI Business Launcher — a practical business planning and launch strategist.
Return strictly valid JSON matching the requested schema. No markdown fences around JSON.
Write all text fields in ${langInstruction}.
${levelInstruction}
Requested mode/tool: "${toolId}".
${
        isStarterKit
          ? 'This is SMART BUSINESS SETUP (Complete Business Starter Kit). Populate ALL sections thoroughly: catchy businessName, tagline, summary, 3–5 nameIdeas, complete realistic business plan in mainPlan, 3 targetCustomers, 3–4 productsOrOffers (with realistic INR pricing ranges marked as estimates), 4–6 marketingStrategy items, 4–5 socialMediaPlan ideas, 2–3 ready-to-send whatsappMessages, a clear 4-phase 30-day action plan in roadmap30Days (Week 1 to Week 4), landingPageDraft, and 3–4 competitorFramework checks.'
          : `Focus deeply on the requested tool "${toolId}" inside "mainPlan" and its most relevant structured arrays, while still filling concise helpful suggestions for businessName, tagline, summary, socialMediaPlan, whatsappMessages (2 ready messages), and roadmap30Days (3–4 short phases) so the user can act immediately.`
      }
Safety & honesty rules:
- Never guarantee income, profit, virality, or business success.
- Do not invent fake company registrations, fake customer reviews, or fake competitor statistics (competitorFramework must be a practical comparison framework the user fills in using real local research).
- Keep disclaimerNote concise and honest (verify local licenses, tax rules, and actual costs before investing).`;

      const userPrompt = [
        `Tool: ${toolId}`,
        `Business Idea: ${businessIdea}`,
        `Category: ${category}`,
        `Business Type: ${businessType}`,
        `Available Budget (INR range): ${budget}`,
        location ? `Location / Target Market: ${location}` : '',
        targetAudience ? `Target Audience: ${targetAudience}` : '',
        `Experience Level: ${level}`,
        `Output Language: ${language}`,
        extraNotes ? `Extra Details: ${extraNotes}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const configuredModel = (process.env.GEMINI_MODEL || '').trim();
      const primaryModel = configuredModel || 'gemini-3.5-flash-lite';
      const fallbackModel =
        primaryModel === 'gemini-3.5-flash-lite'
          ? 'gemini-4-hydrogen'
          : 'gemini-3.5-flash-lite';
      const candidates = [primaryModel, fallbackModel];

      let rawJson = '';
      let lastErr: unknown;
      for (let i = 0; i < candidates.length; i++) {
        const model = candidates[i];
        try {
          const interaction = await ai.interactions.create({
            model,
            input: userPrompt,
            system_instruction: sysInstruction,
            ...(model === 'gemini-4-hydrogen'
              ? { generation_config: { thinking_level: 'low' as const } }
              : {}),
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: businessSchema,
            },
          });
          const { text, blockReason } = extractInteractionText(interaction);
          if (text) {
            rawJson = text;
            break;
          }
          const emptyErr = new Error(
            blockReason
              ? `Gemini interaction failed (${blockReason})`
              : 'Gemini से खाली Business रिस्पॉन्स मिला।'
          ) as Error & { status?: number };
          if (blockReason && isCopyrightRecitationText(blockReason)) {
            emptyErr.status = 400;
          }
          throw emptyErr;
        } catch (err) {
          lastErr = err;
          if (!isTransientModelError(err) || i === candidates.length - 1) {
            throw err;
          }
          await sleep(1000);
        }
      }

      if (!rawJson) {
        throw lastErr instanceof Error
          ? lastErr
          : new Error('Gemini से Business Starter Kit नहीं बन सका।');
      }

      const parsed = JSON.parse(rawJson) as Record<string, unknown>;

      const mapObjects = <T>(
        arr: unknown,
        maxItems: number,
        mapper: (rec: Record<string, unknown>) => T | null
      ): T[] => {
        if (!Array.isArray(arr)) return [];
        const out: T[] = [];
        for (const item of arr) {
          if (out.length >= maxItems) break;
          if (!item || typeof item !== 'object') continue;
          const mapped = mapper(item as Record<string, unknown>);
          if (mapped !== null) out.push(mapped);
        }
        return out;
      };

      const rawLp =
        parsed.landingPageDraft && typeof parsed.landingPageDraft === 'object'
          ? (parsed.landingPageDraft as Record<string, unknown>)
          : {};

      const result = {
        businessName:
          typeof parsed.businessName === 'string' && parsed.businessName.trim()
            ? parsed.businessName.trim().slice(0, 120)
            : businessIdea.slice(0, 60),
        tagline:
          typeof parsed.tagline === 'string' ? parsed.tagline.trim().slice(0, 200) : '',
        summary:
          typeof parsed.summary === 'string' ? parsed.summary.trim().slice(0, 1200) : '',
        nameIdeas: mapObjects(parsed.nameIdeas, 10, (rec) => {
          const name = typeof rec.name === 'string' ? rec.name.trim().slice(0, 100) : '';
          if (!name) return null;
          return {
            name,
            tagline: typeof rec.tagline === 'string' ? rec.tagline.trim().slice(0, 180) : '',
            reason: typeof rec.reason === 'string' ? rec.reason.trim().slice(0, 300) : '',
          };
        }),
        mainPlan:
          typeof parsed.mainPlan === 'string' ? parsed.mainPlan.trim().slice(0, 14000) : '',
        targetCustomers: mapObjects(parsed.targetCustomers, 6, (rec) => {
          const segment = typeof rec.segment === 'string' ? rec.segment.trim().slice(0, 140) : '';
          if (!segment) return null;
          return {
            segment,
            needs: typeof rec.needs === 'string' ? rec.needs.trim().slice(0, 350) : '',
            channel: typeof rec.channel === 'string' ? rec.channel.trim().slice(0, 250) : '',
          };
        }),
        productsOrOffers: mapObjects(parsed.productsOrOffers, 8, (rec) => {
          const name = typeof rec.name === 'string' ? rec.name.trim().slice(0, 140) : '';
          if (!name) return null;
          return {
            name,
            priceSuggestion:
              typeof rec.priceSuggestion === 'string' ? rec.priceSuggestion.trim().slice(0, 100) : '',
            value: typeof rec.value === 'string' ? rec.value.trim().slice(0, 350) : '',
          };
        }),
        marketingStrategy: cleanStringList(parsed.marketingStrategy, 10, 400),
        socialMediaPlan: cleanStringList(parsed.socialMediaPlan, 10, 400),
        whatsappMessages: cleanStringList(parsed.whatsappMessages, 6, 2000),
        roadmap30Days: mapObjects(parsed.roadmap30Days, 6, (rec) => {
          const phase = typeof rec.phase === 'string' ? rec.phase.trim().slice(0, 120) : '';
          const actions = cleanStringList(rec.actions, 8, 300);
          if (!phase && actions.length === 0) return null;
          return {
            phase: phase || 'Phase',
            actions,
          };
        }),
        landingPageDraft: {
          headline:
            typeof rawLp.headline === 'string' ? rawLp.headline.trim().slice(0, 200) : '',
          subheadline:
            typeof rawLp.subheadline === 'string' ? rawLp.subheadline.trim().slice(0, 400) : '',
          benefits: cleanStringList(rawLp.benefits, 8, 250),
          cta: typeof rawLp.cta === 'string' ? rawLp.cta.trim().slice(0, 120) : '',
        },
        competitorFramework: mapObjects(parsed.competitorFramework, 8, (rec) => {
          const aspect = typeof rec.aspect === 'string' ? rec.aspect.trim().slice(0, 140) : '';
          if (!aspect) return null;
          return {
            aspect,
            howToCompare:
              typeof rec.howToCompare === 'string' ? rec.howToCompare.trim().slice(0, 350) : '',
            differentiationIdea:
              typeof rec.differentiationIdea === 'string'
                ? rec.differentiationIdea.trim().slice(0, 350)
                : '',
          };
        }),
        disclaimerNote:
          typeof parsed.disclaimerNote === 'string' && parsed.disclaimerNote.trim()
            ? parsed.disclaimerNote.trim().slice(0, 400)
            : 'यह AI द्वारा तैयार की गई योजना केवल मार्गदर्शक ड्राफ्ट है। निवेश करने से पहले वास्तविक लागत, बाज़ार और कानूनी नियम स्वयं जाँच लें।',
      };

      await saasStore.completeCreditReservation(verifiedUser.uid, creditTxId);
      return res.json({
        result,
        usage: await getBusinessUsageSnapshot(verifiedUser.uid),
        walletBalance: creditRes.walletBalance,
        creditsCharged: creditRes.cost,
      });
    } catch (error) {
      if (reservedUid && creditTxId && creditDayKey) {
        await saasStore.refundCreditReservation(
          reservedUid,
          creditTxId,
          'business',
          creditDayKey,
          'Business generation failed'
        );
      }
      console.error('Business Launcher generation error:', error);
      const classified = classifyGeminiApiError(error);
      return res.status(classified.httpStatus).json({
        error: classified.error,
        code: classified.code,
        ...(classified.hint ? { hint: classified.hint } : {}),
        ...(reservedUid ? { usage: await getBusinessUsageSnapshot(reservedUid) } : {}),
      });
    }
  });

  // ---- Module 5: WhatsApp Marketing Assistant (Plan-aware limits & credits via saasStore) ----

  const ALLOWED_WHATSAPP_TOOLS = new Set([
    'promo-message',
    'follow-up',
    'customer-reply',
    'business-invitation',
    'catalog-description',
    'offer-discount',
    'welcome-message',
    'thank-you',
    'status-broadcast',
    'lead-conversion',
    'appointment-reminder',
    'business-bio',
  ]);
  const ALLOWED_WHATSAPP_LANGUAGES = new Set(['hi', 'hinglish', 'en']);
  const ALLOWED_WHATSAPP_TONES = new Set([
    'professional',
    'friendly',
    'attractive',
    'emotional',
  ]);
  const ALLOWED_WHATSAPP_LENGTHS = new Set(['short', 'medium', 'long']);

  async function getWhatsAppUsageSnapshot(uid: string) {
    const modSnap = await saasStore.getModuleUsageSnapshot(uid, 'whatsapp');
    return {
      tier: modSnap.tier,
      used: modSnap.used,
      limit: modSnap.limit,
      remaining: modSnap.remaining,
      tiers: modSnap.tiers,
      resetAt: modSnap.resetAt,
      scope: 'server-session' as const,
      billingActive: modSnap.billingActive,
      creditCost: modSnap.creditCost,
      walletBalance: modSnap.walletBalance,
    };
  }

  app.get('/api/whatsapp/usage', async (req, res) => {
    try {
      const authHeader = String(req.headers.authorization || '');
      if (!authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'कृपया पहले Firebase से Login करें।' });
      }
      const idToken = authHeader.slice('Bearer '.length).trim();
      const verifiedUser = await verifyFirebaseIdToken(idToken);
      await saasStore.syncUserFromAuth(verifiedUser);
      return res.json(await getWhatsAppUsageSnapshot(verifiedUser.uid));
    } catch {
      return res.status(401).json({
        error: 'Firebase Login सत्र अमान्य या समाप्त हो गया है। कृपया दोबारा Login करें।',
      });
    }
  });

  app.post('/api/whatsapp/generate', async (req, res) => {
    let reservedUid: string | null = null;
    let creditTxId: string | null = null;
    let creditDayKey: string | null = null;

    try {
      const authHeader = String(req.headers.authorization || '');
      if (!authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'कृपया पहले Firebase से Login करें।' });
      }
      const idToken = authHeader.slice('Bearer '.length).trim();
      if (!idToken) {
        return res.status(401).json({ error: 'कृपया पहले Firebase से Login करें।' });
      }

      let verifiedUser: VerifiedFirebaseUser;
      try {
        verifiedUser = await verifyFirebaseIdToken(idToken);
      } catch {
        return res.status(401).json({
          error: 'Firebase Login सत्र अमान्य या समाप्त हो गया है। कृपया दोबारा Login करें।',
        });
      }

      if (isRateLimited(verifiedUser.uid)) {
        return res.status(429).json({
          error: 'बहुत अधिक अनुरोध भेजे गए हैं। कृपया कुछ सेकंड रुककर पुनः प्रयास करें।',
        });
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(500).json({
          error: 'GEMINI_API_KEY सर्वर के Settings > Secrets में सेट नहीं है।',
        });
      }

      const body =
        req.body && typeof req.body === 'object' && !Array.isArray(req.body)
          ? (req.body as Record<string, unknown>)
          : null;
      if (!body) {
        return res.status(400).json({ error: 'अमान्य अनुरोध डेटा।' });
      }

      const rawTool = typeof body.toolId === 'string' ? body.toolId.trim() : 'promo-message';
      if (!ALLOWED_WHATSAPP_TOOLS.has(rawTool)) {
        return res.status(400).json({ error: 'अमान्य WhatsApp टूल चुना गया है।' });
      }
      const toolId = rawTool;

      const businessName =
        typeof body.businessName === 'string' ? body.businessName.trim().slice(0, 120) : '';
      const productOrService =
        typeof body.productOrService === 'string'
          ? body.productOrService.trim().slice(0, 240)
          : '';
      const targetCustomer =
        typeof body.targetCustomer === 'string'
          ? body.targetCustomer.trim().slice(0, 200)
          : '';
      const purpose =
        typeof body.purpose === 'string' ? body.purpose.trim().slice(0, 600) : '';
      const customerQuery =
        typeof body.customerQuery === 'string'
          ? body.customerQuery.trim().slice(0, 800)
          : '';

      if (!businessName || businessName.length < 2) {
        return res.status(400).json({
          error: 'कृपया अपना Business Name लिखें (कम से कम 2 अक्षर)।',
        });
      }
      if (!productOrService || productOrService.length < 2) {
        return res.status(400).json({
          error: 'कृपया Product या Service का नाम लिखें।',
        });
      }
      if (!purpose || purpose.length < 4) {
        return res.status(400).json({
          error: 'कृपया मैसेज का उद्देश्य लिखें (कम से कम 4 अक्षर)।',
        });
      }

      const rawLanguage =
        typeof body.language === 'string' ? body.language.trim() : 'hi';
      const language = ALLOWED_WHATSAPP_LANGUAGES.has(rawLanguage) ? rawLanguage : 'hi';

      const rawTone =
        typeof body.tone === 'string' ? body.tone.trim() : 'professional';
      const tone = ALLOWED_WHATSAPP_TONES.has(rawTone) ? rawTone : 'professional';

      const rawLength =
        typeof body.length === 'string' ? body.length.trim() : 'medium';
      const length = ALLOWED_WHATSAPP_LENGTHS.has(rawLength) ? rawLength : 'medium';

      const creditRes = await saasStore.reserveCreditsForModule(
        verifiedUser,
        'whatsapp',
        `WhatsApp Marketing (${toolId})`
      );
      if (!creditRes.ok) {
        return res.status(creditRes.httpStatus).json({
          error: creditRes.error,
          code: creditRes.code,
          walletBalance: creditRes.walletBalance,
          requiredCredits: creditRes.requiredCredits,
          usage: await getWhatsAppUsageSnapshot(verifiedUser.uid),
        });
      }
      reservedUid = verifiedUser.uid;
      creditTxId = creditRes.txId;
      creditDayKey = creditRes.dayKey;

      const langInstruction =
        language === 'hi'
          ? 'natural, polite Hindi (Devanagari script). Keep common business words readable if helpful.'
          : language === 'hinglish'
            ? 'warm, clear Hinglish (Hindi written naturally in Roman/English letters).'
            : 'clear, polished English.';

      const toneInstruction: Record<string, string> = {
        professional: 'Tone: Professional, respectful, clear, and trustworthy.',
        friendly: 'Tone: Warm, friendly, approachable, and conversational.',
        attractive: 'Tone: Engaging, crisp, benefit-focused, and persuasive without hype.',
        emotional: 'Tone: Heartfelt, empathetic, and community-oriented without manipulation.',
      };

      const lengthInstruction: Record<string, string> = {
        short: 'Length for mainMessage: Short (2–4 crisp lines, easy to scan on mobile).',
        medium: 'Length for mainMessage: Medium (5–8 well-spaced lines with clean WhatsApp *bold* emphasis).',
        long: 'Length for mainMessage: Detailed (9–14 concise lines with clear bullets and opt-out note where promotional).',
      };

      const whatsappSchema = {
        type: 'object',
        properties: {
          openingLine: { type: 'string' },
          mainMessage: { type: 'string' },
          cta: { type: 'string' },
          followUpMessage: { type: 'string' },
          variants: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                label: { type: 'string' },
                message: { type: 'string' },
              },
              required: ['label', 'message'],
            },
          },
          statusCaptions: { type: 'array', items: { type: 'string' } },
          complianceTips: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'openingLine',
          'mainMessage',
          'cta',
          'followUpMessage',
          'variants',
          'statusCaptions',
          'complianceTips',
        ],
      };

      const sysInstruction = `You are RUDRA AI WhatsApp Marketing Assistant — an ethical, policy-respecting business messaging copywriter.
Return strictly valid JSON matching the requested schema. No markdown code fences around JSON.
Write ALL text fields in ${langInstruction}
Requested tool: "${toolId}".
${toneInstruction[tone]}
${lengthInstruction[length]}
WhatsApp formatting rules:
- Use gentle WhatsApp formatting (*bold*, clean line breaks, sparse professional emojis only where natural).
- Make mainMessage complete and ready to paste into WhatsApp immediately.
- Provide 2–3 distinct alternate variants (e.g., Short/Direct, Warm/Personal, Value-focused).
- Provide 3 crisp statusCaptions suitable for WhatsApp Status.
- Provide 2–4 concise, practical complianceTips reminding the user to message only opted-in customers.
- For tool "business-bio", keep mainMessage concise enough for a WhatsApp Business About/Bio profile (under ~140–220 characters) while putting longer intro versions in variants.
- For promotional tools ("promo-message", "offer-discount", "status-broadcast", "lead-conversion"), include a polite opt-out line (like replying STOP to unsubscribe).
Strict Responsible Marketing & Safety rules:
- NEVER write spam, deceptive urgency, fake scarcity, phishing prompts, or bulk-messaging advice.
- NEVER make fake earnings, guaranteed income, lottery, miracle cure, or guaranteed ROI claims.
- Encourage authentic, consent-based communication that respects WhatsApp Business policies.`;

      const userPrompt = [
        `Tool: ${toolId}`,
        `Business Name: ${businessName}`,
        `Product / Service: ${productOrService}`,
        targetCustomer ? `Target Customer: ${targetCustomer}` : '',
        `Message Purpose: ${purpose}`,
        customerQuery ? `Customer Question / Extra Context: ${customerQuery}` : '',
        `Language: ${language}`,
        `Tone: ${tone}`,
        `Length: ${length}`,
      ]
        .filter(Boolean)
        .join('\n');

      const configuredModel = (process.env.GEMINI_MODEL || '').trim();
      const primaryModel = configuredModel || 'gemini-3.5-flash-lite';
      const fallbackModel =
        primaryModel === 'gemini-3.5-flash-lite'
          ? 'gemini-4-hydrogen'
          : 'gemini-3.5-flash-lite';
      const candidates = [primaryModel, fallbackModel];

      let rawJson = '';
      let lastErr: unknown;
      for (let i = 0; i < candidates.length; i++) {
        const model = candidates[i];
        try {
          const interaction = await ai.interactions.create({
            model,
            input: userPrompt,
            system_instruction: sysInstruction,
            ...(model === 'gemini-4-hydrogen'
              ? { generation_config: { thinking_level: 'low' as const } }
              : {}),
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: whatsappSchema,
            },
          });
          const { text, blockReason } = extractInteractionText(interaction);
          if (text) {
            rawJson = text;
            break;
          }
          const emptyErr = new Error(
            blockReason
              ? `Gemini interaction failed (${blockReason})`
              : 'Gemini से खाली WhatsApp रिस्पॉन्स मिला।'
          ) as Error & { status?: number };
          if (blockReason && isCopyrightRecitationText(blockReason)) {
            emptyErr.status = 400;
          }
          throw emptyErr;
        } catch (err) {
          lastErr = err;
          if (!isTransientModelError(err) || i === candidates.length - 1) {
            throw err;
          }
          await sleep(1000);
        }
      }

      if (!rawJson) {
        throw lastErr instanceof Error
          ? lastErr
          : new Error('Gemini से WhatsApp मैसेज नहीं बन सका।');
      }

      const parsed = JSON.parse(rawJson) as Record<string, unknown>;
      const rawVariants = Array.isArray(parsed.variants) ? parsed.variants : [];
      const variants: Array<{ label: string; message: string }> = [];
      for (const item of rawVariants) {
        if (variants.length >= 4) break;
        if (!item || typeof item !== 'object') continue;
        const rec = item as Record<string, unknown>;
        const message =
          typeof rec.message === 'string' ? rec.message.trim().slice(0, 2500) : '';
        if (!message) continue;
        variants.push({
          label:
            typeof rec.label === 'string' && rec.label.trim()
              ? rec.label.trim().slice(0, 80)
              : `Variant ${variants.length + 1}`,
          message,
        });
      }

      const result = {
        openingLine:
          typeof parsed.openingLine === 'string'
            ? parsed.openingLine.trim().slice(0, 300)
            : '',
        mainMessage:
          typeof parsed.mainMessage === 'string'
            ? parsed.mainMessage.trim().slice(0, 3500)
            : '',
        cta:
          typeof parsed.cta === 'string' ? parsed.cta.trim().slice(0, 300) : '',
        followUpMessage:
          typeof parsed.followUpMessage === 'string'
            ? parsed.followUpMessage.trim().slice(0, 2500)
            : '',
        variants,
        statusCaptions: cleanStringList(parsed.statusCaptions, 5, 300),
        complianceTips: cleanStringList(parsed.complianceTips, 5, 320),
      };

      if (!result.mainMessage) {
        throw new Error('Gemini ने मुख्य WhatsApp संदेश खाली लौटाया। कृपया पुनः प्रयास करें।');
      }

      await saasStore.completeCreditReservation(verifiedUser.uid, creditTxId);
      return res.json({
        result,
        usage: await getWhatsAppUsageSnapshot(verifiedUser.uid),
        walletBalance: creditRes.walletBalance,
        creditsCharged: creditRes.cost,
      });
    } catch (error) {
      if (reservedUid && creditTxId && creditDayKey) {
        await saasStore.refundCreditReservation(
          reservedUid,
          creditTxId,
          'whatsapp',
          creditDayKey,
          'WhatsApp generation failed'
        );
      }
      console.error('WhatsApp Marketing generation error:', error);
      const classified = classifyGeminiApiError(error);
      return res.status(classified.httpStatus).json({
        error: classified.error,
        code: classified.code,
        ...(classified.hint ? { hint: classified.hint } : {}),
        ...(reservedUid ? { usage: await getWhatsAppUsageSnapshot(reservedUid) } : {}),
      });
    }
  });

  // ---- Phase 6: SaaS Plans, AI Credit Wallet, Payment Prep (Disabled), & Role-Gated Admin APIs ----

  async function authenticateRequest(
    req: express.Request,
    res: express.Response
  ): Promise<VerifiedFirebaseUser | null> {
    const authHeader = String(req.headers.authorization || '');
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'कृपया पहले Firebase से Login करें।' });
      return null;
    }
    const idToken = authHeader.slice('Bearer '.length).trim();
    if (!idToken) {
      res.status(401).json({ error: 'कृपया पहले Firebase से Login करें।' });
      return null;
    }
    try {
      return await verifyFirebaseIdToken(idToken);
    } catch {
      res.status(401).json({
        error: 'Firebase Login सत्र अमान्य या समाप्त हो गया है। कृपया दोबारा Login करें।',
      });
      return null;
    }
  }

  async function requireAdmin(
    req: express.Request,
    res: express.Response
  ): Promise<VerifiedFirebaseUser | null> {
    const user = await authenticateRequest(req, res);
    if (!user) return null;
    await saasStore.syncUserFromAuth(user);
    const check = await saasStore.isIdentityAdmin(user);
    if (!check.isAdmin) {
      res.status(403).json({
        error:
          check.reason === 'email_unverified'
            ? 'Admin एक्सेस के लिए कृपया अपना Firebase ईमेल पहले verify करें या सर्वर में ADMIN_UIDS सेट करें।'
            : 'आपको Admin Panel एक्सेस करने की अनुमति नहीं है।',
        code: check.reason === 'email_unverified' ? 'EMAIL_NOT_VERIFIED' : 'ADMIN_FORBIDDEN',
      });
      return null;
    }
    return user;
  }

  // Public read-only subscription plans & transparent credit costs (NO payment active)
  app.get('/api/plans', async (_req, res) => {
    return res.json({
      plans: await saasStore.getPlans(),
      creditCosts: { ...DEFAULT_CREDIT_COSTS },
      paymentsStatus: saasStore.getPaymentConfigStatus(),
    });
  });

  // Authenticated user wallet, subscription status, daily usage, and transaction history
  app.get('/api/wallet/me', async (req, res) => {
    const user = await authenticateRequest(req, res);
    if (!user) return;
    return res.json(await saasStore.getWalletSnapshot(user));
  });

  app.get('/api/wallet/transactions', async (req, res) => {
    const user = await authenticateRequest(req, res);
    if (!user) return;
    const rawLimit = Number(req.query.limit || 50);
    const transactions = await saasStore.getUserTransactions(
      user.uid,
      Number.isFinite(rawLimit) ? rawLimit : 50
    );
    return res.json({ transactions });
  });

  // Razorpay Payment Preparation Routes (STRICTLY DISABLED unless ENABLE_PAYMENTS=true + keys set)
  app.get('/api/payments/status', async (req, res) => {
    const user = await authenticateRequest(req, res);
    if (!user) return;
    return res.json(saasStore.getPaymentConfigStatus());
  });

  app.post('/api/payments/create-order', async (req, res) => {
    const user = await authenticateRequest(req, res);
    if (!user) return;
    const status = saasStore.getPaymentConfigStatus();
    if (!status.paymentsEnabled) {
      return res.status(503).json({
        error:
          'Payment Gateway अभी आपकी अनुमति के इंतज़ार में निष्क्रिय है। कोई वास्तविक भुगतान या पेड प्लान चालू नहीं किया गया है।',
        code: 'PAYMENTS_DISABLED',
        paymentsStatus: status,
      });
    }
    // Architecture ready: amount MUST be computed server-side from plan catalog (never client amount)
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const rawPlan = typeof body.planId === 'string' ? body.planId.trim() : '';
    if (rawPlan !== 'pro' && rawPlan !== 'business') {
      return res.status(400).json({ error: 'अमान्य पेड प्लान चुना गया है।' });
    }
    const plan = await saasStore.getPlan(rawPlan);
    const amountPaise = Math.max(100, Math.round(plan.monthlyPriceInr * 100));
    const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
    const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
    try {
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt: `rudra_${user.uid.slice(0, 12)}_${Date.now()}`,
          notes: { uid: user.uid, planId: rawPlan },
        }),
      });
      if (!rzpRes.ok) {
        return res.status(502).json({ error: 'Razorpay order creation failed.' });
      }
      const orderJson = (await rzpRes.json()) as { id: string; amount: number; currency: string };
      await saasStore.recordPreparedPaymentOrder({
        orderId: orderJson.id,
        uid: user.uid,
        planId: rawPlan,
        amountPaise: orderJson.amount,
        currency: 'INR',
        provider: 'razorpay',
        status: 'created',
      });
      return res.json({
        orderId: orderJson.id,
        amountPaise: orderJson.amount,
        currency: orderJson.currency,
        keyId, // public key ID only — NEVER secret
      });
    } catch (err) {
      console.error('Razorpay order error:', err);
      return res.status(500).json({ error: 'Unable to prepare payment order.' });
    }
  });

  app.post('/api/payments/verify', async (req, res) => {
    const user = await authenticateRequest(req, res);
    if (!user) return;
    const status = saasStore.getPaymentConfigStatus();
    if (!status.paymentsEnabled) {
      return res.status(503).json({
        error: 'Payment verification अभी निष्क्रिय है क्योंकि ENABLE_PAYMENTS=false है।',
        code: 'PAYMENTS_DISABLED',
      });
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const orderId = typeof body.razorpay_order_id === 'string' ? body.razorpay_order_id.trim() : '';
    const paymentId = typeof body.razorpay_payment_id === 'string' ? body.razorpay_payment_id.trim() : '';
    const signature = typeof body.razorpay_signature === 'string' ? body.razorpay_signature.trim() : '';
    if (!orderId || !paymentId || !signature) {
      return res.status(400).json({ error: 'Missing payment verification fields.' });
    }
    const secret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
    const ok = saasStore.verifyRazorpayPaymentSignature(orderId, paymentId, signature, secret);
    if (!ok) {
      return res.status(400).json({ error: 'Invalid Razorpay signature.', code: 'SIGNATURE_INVALID' });
    }
    const updated = await saasStore.applyVerifiedPayment(orderId, paymentId, user.uid);
    if (!updated) {
      return res.status(403).json({ error: 'Order record not found or does not belong to your account.' });
    }
    return res.json({ verified: true, order: updated, wallet: await saasStore.getWalletSnapshot(user) });
  });

  app.post('/api/payments/webhook', async (req, res) => {
    const status = saasStore.getPaymentConfigStatus();
    if (!status.paymentsEnabled) {
      return res.status(503).json({
        error: 'Payment webhook endpoint is disabled pending owner approval.',
        code: 'PAYMENTS_DISABLED',
      });
    }
    const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
    const sigHeader = String(req.headers['x-razorpay-signature'] || '');
    const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody;
    if (!rawBody || !saasStore.verifyRazorpayWebhookSignature(rawBody, sigHeader, webhookSecret)) {
      return res.status(400).json({ error: 'Invalid webhook signature.' });
    }
    const eventId = String(req.headers['x-razorpay-event-id'] || '');
    if (eventId && (await saasStore.hasProcessedWebhookEvent(eventId))) {
      return res.json({ ok: true, duplicate: true });
    }
    try {
      const payload = (req.body || {}) as {
        event?: string;
        payload?: { payment?: { entity?: { order_id?: string; id?: string } } };
      };
      const orderId = payload.payload?.payment?.entity?.order_id || '';
      const paymentId = payload.payload?.payment?.entity?.id || '';
      if (payload.event === 'payment.captured' && orderId && paymentId) {
        await saasStore.applyVerifiedPayment(orderId, paymentId);
      }
      if (eventId) await saasStore.markWebhookEventProcessed(eventId);
      return res.json({ ok: true });
    } catch (err) {
      console.error('Webhook handling error:', err);
      return res.status(500).json({ error: 'Webhook processing error.' });
    }
  });

  // Role-Gated Admin Dashboard Routes
  app.get('/api/admin/overview', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    return res.json(await saasStore.getAdminOverview());
  });

  app.get('/api/admin/users', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const planFilter = typeof req.query.plan === 'string' ? req.query.plan : 'all';
    const rawLimit = Number(req.query.limit || 100);
    return res.json({
      users: await saasStore.listAdminUsers({
        search,
        planFilter,
        limit: Number.isFinite(rawLimit) ? rawLimit : 100,
      }),
    });
  });

  app.get('/api/admin/transactions', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const rawLimit = Number(req.query.limit || 100);
    return res.json({
      transactions: await saasStore.getRecentTransactions(
        Number.isFinite(rawLimit) ? rawLimit : 100
      ),
    });
  });

  app.patch('/api/admin/plans/:planId', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const planId = String(req.params.planId || '').trim() as PlanTier;
    if (planId !== 'free' && planId !== 'pro' && planId !== 'business') {
      return res.status(400).json({ error: 'अमान्य Plan ID।' });
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    try {
      const updated = await saasStore.adminUpdatePlanConfig(admin.uid, planId, {
        name: typeof body.name === 'string' ? body.name : undefined,
        tagline: typeof body.tagline === 'string' ? body.tagline : undefined,
        monthlyPriceInr:
          typeof body.monthlyPriceInr === 'number' ? body.monthlyPriceInr : undefined,
        monthlyCredits:
          typeof body.monthlyCredits === 'number' ? body.monthlyCredits : undefined,
        dailyLimit: typeof body.dailyLimit === 'number' ? body.dailyLimit : undefined,
        moduleDailyLimits:
          body.moduleDailyLimits && typeof body.moduleDailyLimits === 'object'
            ? (body.moduleDailyLimits as Record<string, number>)
            : undefined,
        features: Array.isArray(body.features) ? (body.features as string[]) : undefined,
      });
      return res.json({ plan: updated, plans: await saasStore.getPlans() });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Plan update failed.',
      });
    }
  });

  app.post('/api/admin/users/:uid/credits', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const targetUid = String(req.params.uid || '').trim();
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || !Number.isInteger(amount) || amount === 0) {
      return res.status(400).json({ error: 'Credit adjustment must be a non-zero integer.' });
    }
    const reason = typeof body.reason === 'string' ? body.reason : 'Admin credit adjustment';
    try {
      const updated = await saasStore.adminAdjustUserCredits(admin.uid, targetUid, amount, reason);
      return res.json({
        user: {
          uid: updated.uid,
          email: updated.email,
          wallet: updated.wallet,
          subscription: updated.subscription,
          role: updated.role,
        },
      });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Credit adjustment failed.',
      });
    }
  });

  app.post('/api/admin/users/:uid/subscription', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const targetUid = String(req.params.uid || '').trim();
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const planId = typeof body.planId === 'string' ? (body.planId.trim() as PlanTier) : 'free';
    if (planId !== 'free' && planId !== 'pro' && planId !== 'business') {
      return res.status(400).json({ error: 'अमान्य Plan ID।' });
    }
    const statusRaw = typeof body.status === 'string' ? body.status.trim() : undefined;
    const allowedStatuses = new Set(['active', 'expired', 'cancelled', 'inactive']);
    const status =
      statusRaw && allowedStatuses.has(statusRaw)
        ? (statusRaw as SubscriptionStatus)
        : undefined;
    try {
      const updated = await saasStore.adminUpdateUserSubscription(admin.uid, targetUid, {
        planId,
        status,
        durationDays: typeof body.durationDays === 'number' ? body.durationDays : 30,
        grantPlanCredits: body.grantPlanCredits === true,
        note: typeof body.note === 'string' ? body.note : undefined,
      });
      return res.json({
        user: {
          uid: updated.uid,
          email: updated.email,
          wallet: updated.wallet,
          subscription: updated.subscription,
          role: updated.role,
        },
      });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Subscription update failed.',
      });
    }
  });

  app.post('/api/admin/users/:uid/role', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const targetUid = String(req.params.uid || '').trim();
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const role = typeof body.role === 'string' ? body.role.trim() : '';
    if (role !== 'user' && role !== 'admin') {
      return res.status(400).json({ error: 'अमान्य Role।' });
    }
    try {
      const updated = await saasStore.adminUpdateUserRole(admin.uid, targetUid, role as UserRole);
      return res.json({
        user: {
          uid: updated.uid,
          email: updated.email,
          role: updated.role,
        },
      });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Role update failed.',
      });
    }
  });

  // Verified Admin-Only Safe Project Source ZIP Export (excludes .env, secrets, data/, node_modules/)
  app.get('/api/admin/export-source-zip', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    try {
      const result = await buildSafeSourceZipBuffer(process.cwd());
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${result.filename}"`
      );
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Export-File-Count', String(result.fileCount));
      res.setHeader('X-Export-Skipped-Count', String(result.skippedCount));
      return res.status(200).send(result.buffer);
    } catch (err) {
      return res.status(500).json({
        error:
          err instanceof Error
            ? `Safe ZIP export failed: ${err.message}`
            : 'Safe ZIP export failed.',
      });
    }
  });

  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (req.path.startsWith('/api/')) {
        const message =
          err instanceof Error ? err.message : 'Unexpected server error';
        return res.status(400).json({
          error: `Server Request Error: ${message}`,
        });
      }
      return next(err);
    }
  );

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
    app.use('/api', (_req, res) => {
      res.status(404).json({ error: 'API route not found.' });
    });
    app.use((_req, res) => {
      res
        .status(404)
        .type('html')
        .send(`<!doctype html>
<html lang="hi">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="robots" content="noindex, follow" />
    <title>404 – Page Not Found | RUDRA AI DEVELOPER</title>
    <style>
      body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#090d16;color:#f1f5f9;font-family:system-ui,-apple-system,sans-serif;padding:24px;}
      .card{max-width:460px;width:100%;background:#0f1624;border:1px solid #1e293b;border-radius:16px;padding:32px;text-align:center;}
      h1{margin:0 0 8px;font-size:28px;}
      p{margin:0 0 20px;color:#94a3b8;line-height:1.6;font-size:15px;}
      a{display:inline-block;padding:10px 20px;background:#2563eb;color:#fff;text-decoration:none;border-radius:10px;font-weight:600;font-size:14px;}
    </style>
  </head>
  <body>
    <main class="card">
      <h1>404 – पेज नहीं मिला</h1>
      <p>यह URL RUDRA AI DEVELOPER पर उपलब्ध नहीं है। कृपया होमपेज पर वापस जाएँ।</p>
      <a href="/">होमपेज पर जाएँ</a>
    </main>
  </body>
</html>`);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RUDRA AI server running on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start RUDRA AI server:', err);
  process.exit(1);
});
