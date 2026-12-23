import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type PlanTier = 'free' | 'pro' | 'business';
export type UserRole = 'user' | 'admin';
export type SubscriptionStatus = 'active' | 'expired' | 'cancelled' | 'inactive';
export type SaasModuleKey =
  | 'chat'
  | 'poster'
  | 'image'
  | 'social'
  | 'business'
  | 'whatsapp';
export type CreditTransactionType =
  | 'grant'
  | 'debit'
  | 'refund'
  | 'admin_adjust'
  | 'plan_renewal'
  | 'payment_credit';
export type CreditTransactionStatus = 'completed' | 'reserved' | 'refunded';

export interface PlanModuleLimits {
  chat: number;
  poster: number;
  image: number;
  social: number;
  business: number;
  whatsapp: number;
}

export interface PlanConfig {
  id: PlanTier;
  name: string;
  tagline: string;
  monthlyPriceInr: number;
  currency: 'INR';
  isProposedPricing: boolean;
  monthlyCredits: number;
  dailyLimit: number;
  moduleDailyLimits: PlanModuleLimits;
  features: string[];
  badge: string;
  activeForCheckout: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface UserWallet {
  balance: number;
  lifetimeGranted: number;
  lifetimeUsed: number;
  lifetimeRefunded: number;
  updatedAt: string;
}

export interface UserSubscription {
  planId: PlanTier;
  status: SubscriptionStatus;
  billingCycle: 'monthly';
  startedAt: string;
  expiresAt: string | null;
  source: 'default-free' | 'admin-grant' | 'verified-payment';
  autoRenew: boolean;
  updatedAt: string;
}

export interface DailyUsageBucket {
  total: number;
  creditsUsed: number;
  byModule: Partial<Record<SaasModuleKey, number>>;
}

export interface UserStats {
  totalGenerations: number;
  byModule: Record<SaasModuleKey, number>;
  daily: Record<string, DailyUsageBucket>;
}

export interface UserRecord {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  role: UserRole;
  createdAt: string;
  lastSeenAt: string;
  wallet: UserWallet;
  subscription: UserSubscription;
  stats: UserStats;
}

export interface CreditTransaction {
  id: string;
  uid: string;
  email: string;
  type: CreditTransactionType;
  amount: number; // positive for grant/refund/add, negative for debit/deduct
  balanceAfter: number;
  module?: SaasModuleKey;
  feature?: string;
  reason: string;
  status: CreditTransactionStatus;
  refId?: string;
  actorUid?: string;
  createdAt: string;
}

export interface ActivityEvent {
  id: string;
  type:
    | 'user_registered'
    | 'plan_updated'
    | 'credits_adjusted'
    | 'subscription_changed'
    | 'subscription_expired'
    | 'role_changed'
    | 'payment_verified';
  actorUid: string;
  targetUid?: string;
  summary: string;
  createdAt: string;
}

export interface PaymentOrderRecord {
  id: string;
  orderId: string;
  uid: string;
  planId: Exclude<PlanTier, 'free'>;
  amountPaise: number;
  currency: 'INR';
  provider: 'razorpay';
  status: 'created' | 'paid' | 'failed' | 'verified' | 'cancelled';
  paymentId?: string;
  createdAt: string;
  updatedAt: string;
}

interface SaasStoreData {
  version: number;
  plans: Record<PlanTier, PlanConfig>;
  users: Record<string, UserRecord>;
  transactions: CreditTransaction[];
  activities: ActivityEvent[];
  paymentOrders: PaymentOrderRecord[];
  processedWebhookEvents: string[];
}

export interface VerifiedAuthIdentity {
  uid: string;
  email?: string;
  emailVerified?: boolean;
  name?: string;
  customClaimAdmin?: boolean;
}

export const DEFAULT_CREDIT_COSTS: Record<SaasModuleKey, number> = {
  chat: 2,
  poster: 3,
  image: 10,
  social: 2,
  business: 4,
  whatsapp: 2,
};

const MAX_TRANSACTIONS = 5000;
const MAX_ACTIVITIES = 500;
const MAX_WEBHOOK_IDS = 1000;
const DEFAULT_ADMIN_EMAIL = 'awasthirudra8@gmail.com';

function parsePositiveInt(raw: string | undefined, fallback: number, max: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(Math.floor(n), max);
}

export function getUtcDayKey(now = new Date()): { dayKey: string; resetAt: string } {
  const dayKey = now.toISOString().slice(0, 10);
  const next = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0)
  );
  return { dayKey, resetAt: next.toISOString() };
}

export function buildDefaultPlans(): Record<PlanTier, PlanConfig> {
  const now = new Date().toISOString();
  const freeCredits = parsePositiveInt(process.env.FREE_MONTHLY_CREDITS, 100, 100000);
  const proCredits = parsePositiveInt(process.env.PRO_MONTHLY_CREDITS, 1000, 500000);
  const bizCredits = parsePositiveInt(process.env.BUSINESS_MONTHLY_CREDITS, 3000, 1000000);

  const freeImageLimit = parsePositiveInt(process.env.FREE_DAILY_IMAGE_LIMIT, 3, 50);
  const proImageLimit = parsePositiveInt(process.env.PAID_DAILY_IMAGE_LIMIT, 20, 500);
  const bizImageLimit = parsePositiveInt(process.env.PAID_DAILY_IMAGE_LIMIT, 50, 500);
  const freeSocialLimit = parsePositiveInt(process.env.FREE_DAILY_SOCIAL_LIMIT, 20, 200);
  const proSocialLimit = parsePositiveInt(process.env.PRO_DAILY_SOCIAL_LIMIT, 150, 1000);
  const bizSocialLimit = parsePositiveInt(process.env.BUSINESS_DAILY_SOCIAL_LIMIT, 500, 3000);
  const freeBusinessLimit = parsePositiveInt(process.env.FREE_DAILY_BUSINESS_LIMIT, 12, 200);
  const proBusinessLimit = parsePositiveInt(process.env.PRO_DAILY_BUSINESS_LIMIT, 100, 1000);
  const bizBusinessLimit = parsePositiveInt(process.env.BUSINESS_DAILY_BUSINESS_LIMIT, 300, 3000);
  const freeWhatsAppLimit = parsePositiveInt(process.env.FREE_DAILY_WHATSAPP_LIMIT, 20, 300);
  const proWhatsAppLimit = parsePositiveInt(process.env.PRO_DAILY_WHATSAPP_LIMIT, 150, 1500);
  const bizWhatsAppLimit = parsePositiveInt(process.env.BUSINESS_DAILY_WHATSAPP_LIMIT, 500, 5000);

  return {
    free: {
      id: 'free',
      name: 'Free Plan',
      tagline: 'शुरुआती क्रिएटर्स और डेवलपर्स के लिए सभी 5 मॉड्यूल का सीमित उपयोग।',
      monthlyPriceInr: 0,
      currency: 'INR',
      isProposedPricing: false,
      monthlyCredits: freeCredits,
      dailyLimit: 25,
      moduleDailyLimits: {
        chat: 20,
        poster: 15,
        image: freeImageLimit,
        social: freeSocialLimit,
        business: freeBusinessLimit,
        whatsapp: freeWhatsAppLimit,
      },
      features: [
        'सभी 5 Core Modules का सीमित उपयोग',
        `${freeCredits} AI Credits वॉलेट (डिफ़ॉल्ट Free आवंटन)`,
        'बेसिक कोड, वेबसाइट, पोस्टर, सोशल व WhatsApp टूल्स',
        'Firebase Login व Cloud Firestore My Projects सिंक',
      ],
      badge: 'Default Free',
      activeForCheckout: false,
      updatedAt: now,
      updatedBy: 'system',
    },
    pro: {
      id: 'pro',
      name: 'Pro Plan',
      tagline: 'नियमित क्रिएटर्स, फ्रीलांसर्स और डिजिटल बिल्डर्स के लिए विस्तारित क्षमता।',
      monthlyPriceInr: 199,
      currency: 'INR',
      isProposedPricing: true,
      monthlyCredits: proCredits,
      dailyLimit: 150,
      moduleDailyLimits: {
        chat: 120,
        poster: 100,
        image: proImageLimit,
        social: proSocialLimit,
        business: proBusinessLimit,
        whatsapp: proWhatsAppLimit,
      },
      features: [
        `${proCredits} AI Credits प्रति माह (प्रस्तावित)`,
        'सभी 5 Modules का विस्तारित दैनिक उपयोग',
        'Premium Brand Kits, Scripts और Business Templates',
        'उच्चतर प्रोजेक्ट और डाउनलोड सुविधा',
      ],
      badge: 'Proposed',
      activeForCheckout: false,
      updatedAt: now,
      updatedBy: 'system',
    },
    business: {
      id: 'business',
      name: 'Business Plan',
      tagline: 'बढ़ते व्यवसायों, एजेंसियों और टीम प्रोजेक्ट्स के लिए उच्चतम क्षमता।',
      monthlyPriceInr: 499,
      currency: 'INR',
      isProposedPricing: true,
      monthlyCredits: bizCredits,
      dailyLimit: 500,
      moduleDailyLimits: {
        chat: 400,
        poster: 300,
        image: bizImageLimit,
        social: bizSocialLimit,
        business: bizBusinessLimit,
        whatsapp: bizWhatsAppLimit,
      },
      features: [
        `${bizCredits} AI Credits प्रति माह (प्रस्तावित)`,
        'सभी 5 Modules का उच्चतम दैनिक उपयोग',
        'Business Growth Tools व Priority Processing तैयारी',
        'मल्टी-ब्रांड प्रोजेक्ट आर्काइव व रिपोर्टिंग',
      ],
      badge: 'Proposed',
      activeForCheckout: false,
      updatedAt: now,
      updatedBy: 'system',
    },
  };
}

export function emptyModuleCounters(): Record<SaasModuleKey, number> {
  return {
    chat: 0,
    poster: 0,
    image: 0,
    social: 0,
    business: 0,
    whatsapp: 0,
  };
}

export function getAdminEmailsFromEnv(): Set<string> {
  const raw = (process.env.ADMIN_EMAILS ?? DEFAULT_ADMIN_EMAIL).trim();
  const set = new Set<string>();
  for (const part of raw.split(',')) {
    const clean = part.trim().toLowerCase();
    if (clean && clean.includes('@')) set.add(clean);
  }
  return set;
}

export function getAdminUidsFromEnv(): Set<string> {
  const raw = (process.env.ADMIN_UIDS || '').trim();
  const set = new Set<string>();
  for (const part of raw.split(',')) {
    const clean = part.trim();
    if (clean) set.add(clean);
  }
  return set;
}

export function getPaymentConfigStatusFromEnv() {
  const enabled = String(process.env.ENABLE_PAYMENTS || '').trim().toLowerCase() === 'true';
  const provider = (process.env.PAYMENT_PROVIDER || 'razorpay').trim().toLowerCase();
  const keyIdConfigured = Boolean((process.env.RAZORPAY_KEY_ID || '').trim());
  const keySecretConfigured = Boolean((process.env.RAZORPAY_KEY_SECRET || '').trim());
  const webhookSecretConfigured = Boolean((process.env.RAZORPAY_WEBHOOK_SECRET || '').trim());
  const fullyConfigured = keyIdConfigured && keySecretConfigured && webhookSecretConfigured;

  return {
    paymentsEnabled: enabled && fullyConfigured,
    flagEnabled: enabled,
    provider,
    keyIdConfigured,
    keySecretConfigured,
    webhookSecretConfigured,
    currency: 'INR' as const,
    mode: enabled && fullyConfigured ? ('active' as const) : ('preparation-only' as const),
    message:
      enabled && fullyConfigured
        ? 'Razorpay configured and enabled.'
        : 'Payment gateway is strictly disabled pending owner approval. No live charges or automatic paid activations occur.',
  };
}

export function verifyRazorpayPaymentSignatureHmac(
  orderId: string,
  paymentId: string,
  signature: string,
  secret: string
): boolean {
  if (!orderId || !paymentId || !signature || !secret) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export function verifyRazorpayWebhookSignatureHmac(
  rawBody: Buffer,
  signatureHeader: string,
  webhookSecret: string
): boolean {
  if (!rawBody || !signatureHeader || !webhookSecret) return false;
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');
  const sigBuf = Buffer.from(signatureHeader, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export class SaasStore {
  private readonly filePath: string;
  private data: SaasStoreData;
  private persistenceAvailable = true;

  constructor(storePath?: string) {
    this.filePath = storePath || path.resolve(process.cwd(), 'data', 'saas-store.json');
    this.data = this.loadFromDisk();
  }

  private loadFromDisk(): SaasStoreData {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<SaasStoreData>;
        const defaults = buildDefaultPlans();
        return {
          version: 1,
          plans: {
            free: { ...defaults.free, ...(parsed.plans?.free || {}) },
            pro: { ...defaults.pro, ...(parsed.plans?.pro || {}) },
            business: { ...defaults.business, ...(parsed.plans?.business || {}) },
          },
          users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {},
          transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
          activities: Array.isArray(parsed.activities) ? parsed.activities : [],
          paymentOrders: Array.isArray(parsed.paymentOrders) ? parsed.paymentOrders : [],
          processedWebhookEvents: Array.isArray(parsed.processedWebhookEvents)
            ? parsed.processedWebhookEvents
            : [],
        };
      }
    } catch (err) {
      console.error('SaasStore load error, starting fresh:', err);
    }
    return {
      version: 1,
      plans: buildDefaultPlans(),
      users: {},
      transactions: [],
      activities: [],
      paymentOrders: [],
      processedWebhookEvents: [],
    };
  }

  private persist(): void {
    if (!this.persistenceAvailable) return;
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const tmpPath = `${this.filePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.data, null, 2), 'utf8');
      fs.renameSync(tmpPath, this.filePath);
    } catch (err) {
      this.persistenceAvailable = false;
      console.error('SaasStore persist disabled (read-only fs?):', err);
    }
  }

  private makeId(prefix: string): string {
    return `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  }

  private pushActivity(event: Omit<ActivityEvent, 'id' | 'createdAt'>): void {
    this.data.activities.unshift({
      id: this.makeId('act'),
      createdAt: new Date().toISOString(),
      ...event,
    });
    if (this.data.activities.length > MAX_ACTIVITIES) {
      this.data.activities.length = MAX_ACTIVITIES;
    }
  }

  private pushTransaction(tx: Omit<CreditTransaction, 'id' | 'createdAt'>): CreditTransaction {
    const record: CreditTransaction = {
      id: this.makeId('tx'),
      createdAt: new Date().toISOString(),
      ...tx,
    };
    this.data.transactions.unshift(record);
    if (this.data.transactions.length > MAX_TRANSACTIONS) {
      this.data.transactions.length = MAX_TRANSACTIONS;
    }
    return record;
  }

  private getAdminEmails(): Set<string> {
    const raw = (process.env.ADMIN_EMAILS ?? DEFAULT_ADMIN_EMAIL).trim();
    const set = new Set<string>();
    for (const part of raw.split(',')) {
      const clean = part.trim().toLowerCase();
      if (clean && clean.includes('@')) set.add(clean);
    }
    return set;
  }

  private getAdminUids(): Set<string> {
    const raw = (process.env.ADMIN_UIDS || '').trim();
    const set = new Set<string>();
    for (const part of raw.split(',')) {
      const clean = part.trim();
      if (clean) set.add(clean);
    }
    return set;
  }

  public isIdentityAdmin(identity: VerifiedAuthIdentity): {
    isAdmin: boolean;
    reason?: 'email_unverified' | 'not_authorized';
  } {
    if (identity.customClaimAdmin === true) {
      return { isAdmin: true };
    }
    const adminUids = this.getAdminUids();
    if (adminUids.has(identity.uid)) {
      return { isAdmin: true };
    }
    const stored = this.data.users[identity.uid];
    if (stored?.role === 'admin' && identity.emailVerified === true) {
      return { isAdmin: true };
    }
    const email = (identity.email || '').trim().toLowerCase();
    if (email && this.getAdminEmails().has(email)) {
      if (identity.emailVerified === true) {
        return { isAdmin: true };
      }
      return { isAdmin: false, reason: 'email_unverified' };
    }
    return { isAdmin: false, reason: 'not_authorized' };
  }

  public getPaymentConfigStatus() {
    const enabled = String(process.env.ENABLE_PAYMENTS || '').trim().toLowerCase() === 'true';
    const provider = (process.env.PAYMENT_PROVIDER || 'razorpay').trim().toLowerCase();
    const keyIdConfigured = Boolean((process.env.RAZORPAY_KEY_ID || '').trim());
    const keySecretConfigured = Boolean((process.env.RAZORPAY_KEY_SECRET || '').trim());
    const webhookSecretConfigured = Boolean((process.env.RAZORPAY_WEBHOOK_SECRET || '').trim());
    const fullyConfigured = keyIdConfigured && keySecretConfigured && webhookSecretConfigured;

    return {
      paymentsEnabled: enabled && fullyConfigured,
      flagEnabled: enabled,
      provider,
      keyIdConfigured,
      keySecretConfigured,
      webhookSecretConfigured,
      currency: 'INR' as const,
      mode: enabled && fullyConfigured ? ('active' as const) : ('preparation-only' as const),
      message:
        enabled && fullyConfigured
          ? 'Razorpay configured and enabled.'
          : 'Payment gateway is strictly disabled pending owner approval. No live charges or automatic paid activations occur.',
    };
  }

  public getPlans(): PlanConfig[] {
    return [this.data.plans.free, this.data.plans.pro, this.data.plans.business].map((p) => ({
      ...p,
      moduleDailyLimits: { ...p.moduleDailyLimits },
      features: [...p.features],
    }));
  }

  public getPlan(planId: PlanTier): PlanConfig {
    return this.data.plans[planId] || this.data.plans.free;
  }

  public syncUserFromAuth(identity: VerifiedAuthIdentity): UserRecord {
    const now = new Date().toISOString();
    let user = this.data.users[identity.uid];
    const adminCheck = this.isIdentityAdmin(identity);
    const email = (identity.email || '').trim().toLowerCase();

    if (!user) {
      const freePlan = this.data.plans.free;
      const initialCredits = freePlan.monthlyCredits;
      user = {
        uid: identity.uid,
        email,
        emailVerified: Boolean(identity.emailVerified),
        displayName: (identity.name || email.split('@')[0] || 'User').slice(0, 80),
        role: adminCheck.isAdmin ? 'admin' : 'user',
        createdAt: now,
        lastSeenAt: now,
        wallet: {
          balance: initialCredits,
          lifetimeGranted: initialCredits,
          lifetimeUsed: 0,
          lifetimeRefunded: 0,
          updatedAt: now,
        },
        subscription: {
          planId: 'free',
          status: 'active',
          billingCycle: 'monthly',
          startedAt: now,
          expiresAt: null,
          source: 'default-free',
          autoRenew: false,
          updatedAt: now,
        },
        stats: {
          totalGenerations: 0,
          byModule: emptyModuleCounters(),
          daily: {},
        },
      };
      this.data.users[identity.uid] = user;
      this.pushTransaction({
        uid: identity.uid,
        email: user.email,
        type: 'grant',
        amount: initialCredits,
        balanceAfter: initialCredits,
        reason: 'Free Plan initial AI credits',
        status: 'completed',
        actorUid: 'system',
      });
      this.pushActivity({
        type: 'user_registered',
        actorUid: identity.uid,
        targetUid: identity.uid,
        summary: `New user joined (${user.email || identity.uid}) on Free Plan (+${initialCredits} credits)`,
      });
      this.persist();
      return user;
    }

    let dirty = false;
    if (email && user.email !== email) {
      user.email = email;
      dirty = true;
    }
    if (typeof identity.emailVerified === 'boolean' && user.emailVerified !== identity.emailVerified) {
      user.emailVerified = identity.emailVerified;
      dirty = true;
    }
    if (identity.name && identity.name.trim() && user.displayName !== identity.name.trim()) {
      user.displayName = identity.name.trim().slice(0, 80);
      dirty = true;
    }
    if (adminCheck.isAdmin && user.role !== 'admin') {
      user.role = 'admin';
      dirty = true;
    }
    user.lastSeenAt = now;
    dirty = true;

    if (this.evaluateSubscriptionExpiry(user)) {
      dirty = true;
    }

    if (dirty) {
      this.persist();
    }
    return user;
  }

  public evaluateSubscriptionExpiry(user: UserRecord, nowMs = Date.now()): boolean {
    if (
      user.subscription.planId !== 'free' &&
      user.subscription.status === 'active' &&
      user.subscription.expiresAt
    ) {
      const expMs = Date.parse(user.subscription.expiresAt);
      if (Number.isFinite(expMs) && expMs <= nowMs) {
        const prevPlan = user.subscription.planId;
        const nowIso = new Date(nowMs).toISOString();
        user.subscription = {
          planId: 'free',
          status: 'expired',
          billingCycle: 'monthly',
          startedAt: user.subscription.startedAt,
          expiresAt: user.subscription.expiresAt,
          source: user.subscription.source,
          autoRenew: false,
          updatedAt: nowIso,
        };
        this.pushActivity({
          type: 'subscription_expired',
          actorUid: 'system',
          targetUid: user.uid,
          summary: `${user.email || user.uid} ${prevPlan.toUpperCase()} subscription expired — reverted to Free Plan (no auto-charge).`,
        });
        return true;
      }
    }
    return false;
  }

  public getDailyBucket(user: UserRecord, dayKey: string): DailyUsageBucket {
    const b = user.stats.daily[dayKey];
    return b
      ? { total: b.total, creditsUsed: b.creditsUsed, byModule: { ...b.byModule } }
      : { total: 0, creditsUsed: 0, byModule: {} };
  }

  public getModuleUsageSnapshot(uid: string, module: SaasModuleKey) {
    const { dayKey, resetAt } = getUtcDayKey();
    const user = this.data.users[uid];
    const planId: PlanTier = user ? user.subscription.planId : 'free';
    const plan = this.getPlan(planId);
    const bucket = user ? this.getDailyBucket(user, dayKey) : { total: 0, creditsUsed: 0, byModule: {} };
    const used = bucket.byModule[module] || 0;
    const limit = plan.moduleDailyLimits[module];
    return {
      tier: planId,
      used,
      limit,
      remaining: Math.max(0, limit - used),
      tiers: {
        free: this.data.plans.free.moduleDailyLimits[module],
        pro: this.data.plans.pro.moduleDailyLimits[module],
        business: this.data.plans.business.moduleDailyLimits[module],
      },
      resetAt,
      scope: 'server-persistent' as const,
      billingActive: this.getPaymentConfigStatus().paymentsEnabled,
      creditCost: DEFAULT_CREDIT_COSTS[module],
      walletBalance: user ? user.wallet.balance : 0,
    };
  }

  public getWalletSnapshot(identity: VerifiedAuthIdentity) {
    const user = this.syncUserFromAuth(identity);
    const { dayKey, resetAt } = getUtcDayKey();
    const plan = this.getPlan(user.subscription.planId);
    const today = this.getDailyBucket(user, dayKey);
    const adminCheck = this.isIdentityAdmin(identity);
    const transactions = this.data.transactions
      .filter((t) => t.uid === user.uid)
      .slice(0, 50);

    return {
      user: {
        uid: user.uid,
        email: user.email,
        emailVerified: user.emailVerified,
        displayName: user.displayName,
        role: adminCheck.isAdmin ? ('admin' as UserRole) : user.role,
        createdAt: user.createdAt,
        lastSeenAt: user.lastSeenAt,
      },
      isAdmin: adminCheck.isAdmin,
      adminHint:
        !adminCheck.isAdmin && adminCheck.reason === 'email_unverified'
          ? 'Verify your Firebase email address to unlock Admin Dashboard access.'
          : undefined,
      wallet: { ...user.wallet },
      subscription: {
        ...user.subscription,
        planName: plan.name,
        monthlyPriceInr: plan.monthlyPriceInr,
        monthlyCredits: plan.monthlyCredits,
        dailyLimit: plan.dailyLimit,
        moduleDailyLimits: { ...plan.moduleDailyLimits },
      },
      usageToday: {
        dayKey,
        resetAt,
        total: today.total,
        limit: plan.dailyLimit,
        remaining: Math.max(0, plan.dailyLimit - today.total),
        creditsUsed: today.creditsUsed,
        byModule: today.byModule,
      },
      totalGenerations: user.stats.totalGenerations,
      byModuleTotal: { ...user.stats.byModule },
      creditCosts: { ...DEFAULT_CREDIT_COSTS },
      transactions,
      paymentsStatus: this.getPaymentConfigStatus(),
    };
  }

  public getUserTransactions(uid: string, maxItems = 100): CreditTransaction[] {
    const bounded = Math.max(1, Math.min(200, Math.floor(maxItems)));
    return this.data.transactions.filter((t) => t.uid === uid).slice(0, bounded);
  }

  public reserveCreditsForModule(
    identity: VerifiedAuthIdentity,
    module: SaasModuleKey,
    featureLabel: string
  ):
    | {
        ok: true;
        txId: string;
        cost: number;
        dayKey: string;
        walletBalance: number;
        moduleUsed: number;
        moduleLimit: number;
      }
    | {
        ok: false;
        httpStatus: number;
        code: string;
        error: string;
        walletBalance: number;
        requiredCredits: number;
      } {
    const user = this.syncUserFromAuth(identity);
    const { dayKey } = getUtcDayKey();
    const plan = this.getPlan(user.subscription.planId);
    const cost = DEFAULT_CREDIT_COSTS[module];

    if (!user.stats.daily[dayKey]) {
      user.stats.daily[dayKey] = { total: 0, creditsUsed: 0, byModule: {} };
    }
    const bucket = user.stats.daily[dayKey];
    const moduleUsed = bucket.byModule[module] || 0;
    const moduleLimit = plan.moduleDailyLimits[module];

    // Enforce global daily limit
    if (bucket.total >= plan.dailyLimit) {
      return {
        ok: false,
        httpStatus: 429,
        code: 'DAILY_LIMIT_REACHED',
        error: `आपकी आज की कुल दैनिक सीमा (${plan.dailyLimit} जनरेशन) पूरी हो गई है।`,
        walletBalance: user.wallet.balance,
        requiredCredits: cost,
      };
    }

    // Enforce per-module daily limit
    if (moduleUsed >= moduleLimit) {
      return {
        ok: false,
        httpStatus: 429,
        code: 'MODULE_DAILY_LIMIT_REACHED',
        error: `आपकी ${module} की आज की सीमा (${moduleLimit}/दिन) पूरी हो गई है।`,
        walletBalance: user.wallet.balance,
        requiredCredits: cost,
      };
    }

    // Enforce server-side credit balance
    if (user.wallet.balance < cost) {
      return {
        ok: false,
        httpStatus: 402,
        code: 'INSUFFICIENT_CREDITS',
        error: `अपर्याप्त AI Credits। इस अनुरोध के लिए ${cost} क्रेडिट चाहिए, आपके वॉलेट में ${user.wallet.balance} क्रेडिट शेष हैं।`,
        walletBalance: user.wallet.balance,
        requiredCredits: cost,
      };
    }

    const now = new Date().toISOString();
    user.wallet.balance -= cost;
    user.wallet.lifetimeUsed += cost;
    user.wallet.updatedAt = now;
    user.stats.totalGenerations += 1;
    user.stats.byModule[module] = (user.stats.byModule[module] || 0) + 1;
    bucket.total += 1;
    bucket.creditsUsed += cost;
    bucket.byModule[module] = moduleUsed + 1;

    // Trim old daily buckets beyond 45 days
    const dailyKeys = Object.keys(user.stats.daily).sort();
    if (dailyKeys.length > 45) {
      for (const oldKey of dailyKeys.slice(0, dailyKeys.length - 45)) {
        delete user.stats.daily[oldKey];
      }
    }

    const tx = this.pushTransaction({
      uid: user.uid,
      email: user.email,
      type: 'debit',
      amount: -cost,
      balanceAfter: user.wallet.balance,
      module,
      feature: featureLabel.slice(0, 80),
      reason: `${featureLabel} (${module})`,
      status: 'reserved',
      actorUid: user.uid,
    });

    this.persist();

    return {
      ok: true,
      txId: tx.id,
      cost,
      dayKey,
      walletBalance: user.wallet.balance,
      moduleUsed: moduleUsed + 1,
      moduleLimit,
    };
  }

  public completeCreditReservation(uid: string, txId: string): void {
    const tx = this.data.transactions.find((t) => t.id === txId && t.uid === uid);
    if (tx && tx.status === 'reserved') {
      tx.status = 'completed';
      this.persist();
    }
  }

  public refundCreditReservation(
    uid: string,
    txId: string,
    module: SaasModuleKey,
    dayKey: string,
    reason: string
  ): void {
    const tx = this.data.transactions.find((t) => t.id === txId && t.uid === uid);
    const user = this.data.users[uid];
    if (!tx || !user || tx.status !== 'reserved') return;

    const refundAmount = Math.abs(tx.amount);
    const now = new Date().toISOString();
    tx.status = 'refunded';

    user.wallet.balance += refundAmount;
    user.wallet.lifetimeUsed = Math.max(0, user.wallet.lifetimeUsed - refundAmount);
    user.wallet.lifetimeRefunded += refundAmount;
    user.wallet.updatedAt = now;
    user.stats.totalGenerations = Math.max(0, user.stats.totalGenerations - 1);
    user.stats.byModule[module] = Math.max(0, (user.stats.byModule[module] || 0) - 1);

    const bucket = user.stats.daily[dayKey];
    if (bucket) {
      bucket.total = Math.max(0, bucket.total - 1);
      bucket.creditsUsed = Math.max(0, bucket.creditsUsed - refundAmount);
      const curMod = bucket.byModule[module] || 0;
      bucket.byModule[module] = Math.max(0, curMod - 1);
    }

    this.pushTransaction({
      uid,
      email: user.email,
      type: 'refund',
      amount: refundAmount,
      balanceAfter: user.wallet.balance,
      module,
      feature: tx.feature,
      reason: `Auto-refund: ${reason.slice(0, 140)}`,
      status: 'completed',
      refId: tx.id,
      actorUid: 'system',
    });

    this.persist();
  }

  // ---- Admin Operations ----

  public getAdminOverview() {
    const users = Object.values(this.data.users);
    let freeUsers = 0;
    let proUsers = 0;
    let businessUsers = 0;
    let totalGenerations = 0;
    let totalCreditsInCirculation = 0;
    let totalCreditsUsed = 0;
    let activePaidSubscriptions = 0;
    let expiredSubscriptions = 0;

    for (const u of users) {
      this.evaluateSubscriptionExpiry(u);
      if (u.subscription.planId === 'pro') proUsers++;
      else if (u.subscription.planId === 'business') businessUsers++;
      else freeUsers++;

      if (u.subscription.planId !== 'free' && u.subscription.status === 'active') {
        activePaidSubscriptions++;
      }
      if (u.subscription.status === 'expired') {
        expiredSubscriptions++;
      }
      totalGenerations += u.stats.totalGenerations;
      totalCreditsInCirculation += u.wallet.balance;
      totalCreditsUsed += u.wallet.lifetimeUsed;
    }

    // Last 14 UTC days aggregate stats
    const dailyStats: Array<{ dayKey: string; generations: number; creditsUsed: number }> = [];
    const now = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
      const dk = d.toISOString().slice(0, 10);
      let gen = 0;
      let cred = 0;
      for (const u of users) {
        const b = u.stats.daily[dk];
        if (b) {
          gen += b.total;
          cred += b.creditsUsed;
        }
      }
      dailyStats.push({ dayKey: dk, generations: gen, creditsUsed: cred });
    }

    return {
      totalUsers: users.length,
      freeUsers,
      proUsers,
      businessUsers,
      activePaidSubscriptions,
      expiredSubscriptions,
      totalGenerations,
      totalCreditsInCirculation,
      totalCreditsUsed,
      dailyStats,
      plans: this.getPlans(),
      recentActivity: this.data.activities.slice(0, 40),
      paymentsStatus: this.getPaymentConfigStatus(),
      persistenceAvailable: this.persistenceAvailable,
    };
  }

  public listAdminUsers(options?: { search?: string; planFilter?: string; limit?: number }) {
    const search = (options?.search || '').trim().toLowerCase();
    const planFilter = (options?.planFilter || 'all').trim().toLowerCase();
    const maxItems = Math.max(1, Math.min(200, options?.limit || 100));

    return Object.values(this.data.users)
      .filter((u) => {
        if (planFilter !== 'all' && u.subscription.planId !== planFilter) return false;
        if (search) {
          const hay = `${u.email} ${u.displayName} ${u.uid}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .sort((a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt))
      .slice(0, maxItems)
      .map((u) => ({
        uid: u.uid,
        email: u.email,
        emailVerified: u.emailVerified,
        displayName: u.displayName,
        role: u.role,
        createdAt: u.createdAt,
        lastSeenAt: u.lastSeenAt,
        wallet: { ...u.wallet },
        subscription: { ...u.subscription },
        totalGenerations: u.stats.totalGenerations,
      }));
  }

  public getRecentTransactions(limit = 100): CreditTransaction[] {
    const bounded = Math.max(1, Math.min(300, Math.floor(limit)));
    return this.data.transactions.slice(0, bounded);
  }

  public adminUpdatePlanConfig(
    adminUid: string,
    planId: PlanTier,
    patch: {
      name?: string;
      tagline?: string;
      monthlyPriceInr?: number;
      monthlyCredits?: number;
      dailyLimit?: number;
      moduleDailyLimits?: Partial<PlanModuleLimits>;
      features?: string[];
    }
  ): PlanConfig {
    const plan = this.data.plans[planId];
    if (!plan) throw new Error('Invalid plan ID');

    if (typeof patch.name === 'string' && patch.name.trim()) {
      plan.name = patch.name.trim().slice(0, 60);
    }
    if (typeof patch.tagline === 'string' && patch.tagline.trim()) {
      plan.tagline = patch.tagline.trim().slice(0, 240);
    }
    if (typeof patch.monthlyPriceInr === 'number' && Number.isFinite(patch.monthlyPriceInr)) {
      const clamped = Math.max(0, Math.min(100000, Math.round(patch.monthlyPriceInr)));
      plan.monthlyPriceInr = planId === 'free' ? 0 : clamped;
    }
    if (typeof patch.monthlyCredits === 'number' && Number.isFinite(patch.monthlyCredits)) {
      plan.monthlyCredits = Math.max(0, Math.min(1000000, Math.round(patch.monthlyCredits)));
    }
    if (typeof patch.dailyLimit === 'number' && Number.isFinite(patch.dailyLimit)) {
      plan.dailyLimit = Math.max(1, Math.min(10000, Math.round(patch.dailyLimit)));
    }
    if (patch.moduleDailyLimits && typeof patch.moduleDailyLimits === 'object') {
      const keys: SaasModuleKey[] = ['chat', 'poster', 'image', 'social', 'business', 'whatsapp'];
      for (const k of keys) {
        const val = patch.moduleDailyLimits[k];
        if (typeof val === 'number' && Number.isFinite(val)) {
          plan.moduleDailyLimits[k] = Math.max(0, Math.min(10000, Math.round(val)));
        }
      }
    }
    if (Array.isArray(patch.features)) {
      const cleaned = patch.features
        .filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
        .map((f) => f.trim().slice(0, 140))
        .slice(0, 10);
      if (cleaned.length > 0) plan.features = cleaned;
    }

    plan.updatedAt = new Date().toISOString();
    plan.updatedBy = adminUid;
    this.pushActivity({
      type: 'plan_updated',
      actorUid: adminUid,
      summary: `Updated ${plan.name} (₹${plan.monthlyPriceInr}/mo, ${plan.monthlyCredits} credits, ${plan.dailyLimit}/day)`,
    });
    this.persist();
    return { ...plan, moduleDailyLimits: { ...plan.moduleDailyLimits }, features: [...plan.features] };
  }

  public adminAdjustUserCredits(
    adminUid: string,
    targetUid: string,
    delta: number,
    reason: string
  ): UserRecord {
    const user = this.data.users[targetUid];
    if (!user) throw new Error('User not found');
    if (!Number.isFinite(delta) || !Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 100000) {
      throw new Error('Credit adjustment must be a non-zero integer between -100000 and +100000.');
    }
    const cleanDelta = delta;
    const nextBalance = user.wallet.balance + cleanDelta;
    if (nextBalance < 0) {
      throw new Error(`Cannot reduce balance below 0 (current: ${user.wallet.balance}).`);
    }
    const now = new Date().toISOString();
    user.wallet.balance = nextBalance;
    if (cleanDelta > 0) {
      user.wallet.lifetimeGranted += cleanDelta;
    }
    user.wallet.updatedAt = now;

    this.pushTransaction({
      uid: user.uid,
      email: user.email,
      type: 'admin_adjust',
      amount: cleanDelta,
      balanceAfter: nextBalance,
      reason: reason.trim().slice(0, 200) || 'Admin credit adjustment',
      status: 'completed',
      actorUid: adminUid,
    });
    this.pushActivity({
      type: 'credits_adjusted',
      actorUid: adminUid,
      targetUid: user.uid,
      summary: `Adjusted ${user.email || user.uid} credits by ${cleanDelta > 0 ? '+' : ''}${cleanDelta} (balance: ${nextBalance})`,
    });
    this.persist();
    return user;
  }

  public adminUpdateUserSubscription(
    adminUid: string,
    targetUid: string,
    options: {
      planId: PlanTier;
      status?: SubscriptionStatus;
      durationDays?: number;
      grantPlanCredits?: boolean;
      note?: string;
    }
  ): UserRecord {
    const user = this.data.users[targetUid];
    if (!user) throw new Error('User not found');
    const plan = this.data.plans[options.planId];
    if (!plan) throw new Error('Invalid plan');

    const now = new Date();
    const nowIso = now.toISOString();
    const days =
      options.planId === 'free'
        ? null
        : Math.max(1, Math.min(365, Math.round(options.durationDays || 30)));
    const expiresAt =
      days === null ? null : new Date(now.getTime() + days * 86400_000).toISOString();
    const status: SubscriptionStatus =
      options.status || (options.planId === 'free' ? 'active' : 'active');

    user.subscription = {
      planId: options.planId,
      status,
      billingCycle: 'monthly',
      startedAt: nowIso,
      expiresAt,
      source: options.planId === 'free' ? 'default-free' : 'admin-grant',
      autoRenew: false,
      updatedAt: nowIso,
    };

    if (options.grantPlanCredits && plan.monthlyCredits > 0) {
      user.wallet.balance += plan.monthlyCredits;
      user.wallet.lifetimeGranted += plan.monthlyCredits;
      user.wallet.updatedAt = nowIso;
      this.pushTransaction({
        uid: user.uid,
        email: user.email,
        type: 'grant',
        amount: plan.monthlyCredits,
        balanceAfter: user.wallet.balance,
        reason: `${plan.name} credit grant (${options.note?.trim().slice(0, 100) || 'Admin'})`,
        status: 'completed',
        actorUid: adminUid,
      });
    }

    this.pushActivity({
      type: 'subscription_changed',
      actorUid: adminUid,
      targetUid: user.uid,
      summary: `Set ${user.email || user.uid} to ${plan.name} (${status}${expiresAt ? `, expires ${expiresAt.slice(0, 10)}` : ''})`,
    });
    this.persist();
    return user;
  }

  public adminUpdateUserRole(
    adminUid: string,
    targetUid: string,
    role: UserRole
  ): UserRecord {
    const user = this.data.users[targetUid];
    if (!user) throw new Error('User not found');
    if (adminUid === targetUid && role !== 'admin') {
      throw new Error('Cannot remove your own admin role.');
    }
    if (role !== 'admin') {
      const targetEmail = (user.email || '').trim().toLowerCase();
      if (this.getAdminUids().has(targetUid) || (targetEmail && this.getAdminEmails().has(targetEmail))) {
        throw new Error('Cannot demote a bootstrap admin configured in server environment (ADMIN_EMAILS/ADMIN_UIDS).');
      }
    }
    user.role = role;
    this.pushActivity({
      type: 'role_changed',
      actorUid: adminUid,
      targetUid: user.uid,
      summary: `Changed ${user.email || user.uid} role to ${role}`,
    });
    this.persist();
    return user;
  }

  // ---- Razorpay Payment Preparation & Verification Helpers (NOT active unless ENABLE_PAYMENTS=true) ----

  public verifyRazorpayPaymentSignature(
    orderId: string,
    paymentId: string,
    signature: string,
    secret: string
  ): boolean {
    if (!orderId || !paymentId || !signature || !secret) return false;
    const expected = crypto
      .createHmac('sha256', secret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');
    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length) return false;
    return crypto.timingSafeEqual(sigBuf, expBuf);
  }

  public verifyRazorpayWebhookSignature(
    rawBody: Buffer,
    signatureHeader: string,
    webhookSecret: string
  ): boolean {
    if (!rawBody || !signatureHeader || !webhookSecret) return false;
    const expected = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawBody)
      .digest('hex');
    const sigBuf = Buffer.from(signatureHeader, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length) return false;
    return crypto.timingSafeEqual(sigBuf, expBuf);
  }

  public recordPreparedPaymentOrder(order: Omit<PaymentOrderRecord, 'id' | 'createdAt' | 'updatedAt'>): PaymentOrderRecord {
    const now = new Date().toISOString();
    const rec: PaymentOrderRecord = {
      id: this.makeId('ord'),
      createdAt: now,
      updatedAt: now,
      ...order,
    };
    this.data.paymentOrders.unshift(rec);
    this.persist();
    return rec;
  }

  public hasProcessedWebhookEvent(eventId: string): boolean {
    return this.data.processedWebhookEvents.includes(eventId);
  }

  public markWebhookEventProcessed(eventId: string): void {
    if (!eventId) return;
    if (!this.data.processedWebhookEvents.includes(eventId)) {
      this.data.processedWebhookEvents.unshift(eventId);
      if (this.data.processedWebhookEvents.length > MAX_WEBHOOK_IDS) {
        this.data.processedWebhookEvents.length = MAX_WEBHOOK_IDS;
      }
      this.persist();
    }
  }

  public applyVerifiedPayment(
    orderId: string,
    paymentId: string,
    expectedUid?: string
  ): PaymentOrderRecord | null {
    const order = this.data.paymentOrders.find((o) => o.orderId === orderId);
    if (!order) return null;
    if (expectedUid && order.uid !== expectedUid) return null;
    if (order.status === 'verified') return order; // idempotent

    const user = this.data.users[order.uid];
    const plan = this.data.plans[order.planId];
    if (!user || !plan) return null;

    const now = new Date();
    const nowIso = now.toISOString();
    const expiresAt = new Date(now.getTime() + 30 * 86400_000).toISOString();

    order.status = 'verified';
    order.paymentId = paymentId;
    order.updatedAt = nowIso;

    user.subscription = {
      planId: order.planId,
      status: 'active',
      billingCycle: 'monthly',
      startedAt: nowIso,
      expiresAt,
      source: 'verified-payment',
      autoRenew: false,
      updatedAt: nowIso,
    };
    user.wallet.balance += plan.monthlyCredits;
    user.wallet.lifetimeGranted += plan.monthlyCredits;
    user.wallet.updatedAt = nowIso;

    this.pushTransaction({
      uid: user.uid,
      email: user.email,
      type: 'payment_credit',
      amount: plan.monthlyCredits,
      balanceAfter: user.wallet.balance,
      reason: `Verified Razorpay payment ${paymentId} for ${plan.name}`,
      status: 'completed',
      refId: orderId,
      actorUid: 'system',
    });
    this.pushActivity({
      type: 'payment_verified',
      actorUid: 'system',
      targetUid: user.uid,
      summary: `Verified payment ${paymentId} — activated ${plan.name} (+${plan.monthlyCredits} credits)`,
    });
    this.persist();
    return order;
  }
}

export const saasStore = new SaasStore();
