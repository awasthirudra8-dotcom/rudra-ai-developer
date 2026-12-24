import crypto from 'node:crypto';
import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { getAdminFirestore } from './firebaseAdmin.ts';
import {
  buildDefaultPlans,
  DEFAULT_CREDIT_COSTS,
  emptyModuleCounters,
  getAdminEmailsFromEnv,
  getAdminUidsFromEnv,
  getPaymentConfigStatusFromEnv,
  getUtcDayKey,
  verifyRazorpayPaymentSignatureHmac,
  verifyRazorpayWebhookSignatureHmac,
  type ActivityEvent,
  type CreditTransaction,
  type DailyUsageBucket,
  type PaymentOrderRecord,
  type PlanConfig,
  type PlanModuleLimits,
  type PlanTier,
  type SaasModuleKey,
  type SubscriptionStatus,
  type UserRecord,
  type UserRole,
  type UserSubscription,
  type UserWallet,
  type VerifiedAuthIdentity,
} from './saasStore.ts';

export const FIRESTORE_COLLECTIONS = {
  plans: 'saas_plans',
  users: 'saas_users',
  userRoot: 'users',
  walletSub: 'wallet',
  walletDoc: 'current',
  subscriptionSub: 'subscriptions',
  subscriptionDoc: 'current',
  dailyUsageSub: 'daily_usage',
  transactionsSub: 'transactions',
  paymentOrders: 'payment_orders',
  paymentEvents: 'payment_events',
  adminLogs: 'admin_logs',
} as const;

interface FirestoreUserDoc {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  role: UserRole;
  createdAt: string;
  lastSeenAt: string;
  stats: {
    totalGenerations: number;
    byModule: Record<SaasModuleKey, number>;
  };
  subscriptionPlanId: PlanTier;
  subscriptionStatus: SubscriptionStatus;
  subscriptionExpiresAt: string | null;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
}

export class FirestoreSaasStore {
  private readonly customDb?: Firestore;
  private seededPlans = false;

  constructor(db?: Firestore) {
    this.customDb = db;
  }

  private getDb(): Firestore {
    return this.customDb || getAdminFirestore();
  }

  private planRef(planId: PlanTier) {
    return this.getDb().collection(FIRESTORE_COLLECTIONS.plans).doc(planId);
  }

  private userRef(uid: string) {
    return this.getDb().collection(FIRESTORE_COLLECTIONS.users).doc(uid);
  }

  private walletRef(uid: string) {
    return this.getDb()
      .collection(FIRESTORE_COLLECTIONS.userRoot)
      .doc(uid)
      .collection(FIRESTORE_COLLECTIONS.walletSub)
      .doc(FIRESTORE_COLLECTIONS.walletDoc);
  }

  private subscriptionRef(uid: string) {
    return this.getDb()
      .collection(FIRESTORE_COLLECTIONS.userRoot)
      .doc(uid)
      .collection(FIRESTORE_COLLECTIONS.subscriptionSub)
      .doc(FIRESTORE_COLLECTIONS.subscriptionDoc);
  }

  private dailyRef(uid: string, dayKey: string) {
    return this.getDb()
      .collection(FIRESTORE_COLLECTIONS.userRoot)
      .doc(uid)
      .collection(FIRESTORE_COLLECTIONS.dailyUsageSub)
      .doc(dayKey);
  }

  private txRef(uid: string, txId: string) {
    return this.getDb()
      .collection(FIRESTORE_COLLECTIONS.userRoot)
      .doc(uid)
      .collection(FIRESTORE_COLLECTIONS.transactionsSub)
      .doc(txId);
  }

  private adminLogRef(logId: string) {
    return this.getDb().collection(FIRESTORE_COLLECTIONS.adminLogs).doc(logId);
  }

  private orderRef(orderId: string) {
    return this.getDb().collection(FIRESTORE_COLLECTIONS.paymentOrders).doc(orderId);
  }

  private webhookEventRef(eventId: string) {
    return this.getDb().collection(FIRESTORE_COLLECTIONS.paymentEvents).doc(eventId);
  }

  private async ensureDefaultPlansSeeded(): Promise<void> {
    if (this.seededPlans) return;
    const defaults = buildDefaultPlans();
    const db = this.getDb();
    await db.runTransaction(async (tx) => {
      for (const planId of ['free', 'pro', 'business'] as const) {
        const ref = this.planRef(planId);
        const snap = await tx.get(ref);
        if (!snap.exists) {
          tx.set(ref, defaults[planId]);
        }
      }
    });
    this.seededPlans = true;
  }

  private evaluateExpiry(sub: UserSubscription, nowMs = Date.now()): {
    nextSub: UserSubscription;
    expiredNow: boolean;
    prevPlan?: PlanTier;
  } {
    if (sub.planId !== 'free' && sub.status === 'active' && sub.expiresAt) {
      const expMs = Date.parse(sub.expiresAt);
      if (Number.isFinite(expMs) && expMs <= nowMs) {
        const prevPlan = sub.planId;
        return {
          expiredNow: true,
          prevPlan,
          nextSub: {
            planId: 'free',
            status: 'expired',
            billingCycle: 'monthly',
            startedAt: sub.startedAt,
            expiresAt: sub.expiresAt,
            source: sub.source,
            autoRenew: false,
            updatedAt: new Date(nowMs).toISOString(),
          },
        };
      }
    }
    return { nextSub: sub, expiredNow: false };
  }

  private checkAdminInTx(
    identity: VerifiedAuthIdentity,
    storedRole?: UserRole
  ): { isAdmin: boolean; reason?: 'email_unverified' | 'not_authorized' } {
    if (identity.customClaimAdmin === true) return { isAdmin: true };
    if (getAdminUidsFromEnv().has(identity.uid)) return { isAdmin: true };
    if (storedRole === 'admin' && identity.emailVerified === true) return { isAdmin: true };
    const email = (identity.email || '').trim().toLowerCase();
    if (email && getAdminEmailsFromEnv().has(email)) {
      return identity.emailVerified === true
        ? { isAdmin: true }
        : { isAdmin: false, reason: 'email_unverified' };
    }
    return { isAdmin: false, reason: 'not_authorized' };
  }

  public async isIdentityAdmin(identity: VerifiedAuthIdentity): Promise<{
    isAdmin: boolean;
    reason?: 'email_unverified' | 'not_authorized';
  }> {
    if (identity.customClaimAdmin === true) return { isAdmin: true };
    if (getAdminUidsFromEnv().has(identity.uid)) return { isAdmin: true };
    const email = (identity.email || '').trim().toLowerCase();
    if (email && getAdminEmailsFromEnv().has(email)) {
      return identity.emailVerified === true
        ? { isAdmin: true }
        : { isAdmin: false, reason: 'email_unverified' };
    }
    const userSnap = await this.userRef(identity.uid).get();
    const storedRole = userSnap.exists ? (userSnap.data() as FirestoreUserDoc).role : undefined;
    return this.checkAdminInTx(identity, storedRole);
  }

  public getPaymentConfigStatus() {
    return getPaymentConfigStatusFromEnv();
  }

  public verifyRazorpayPaymentSignature(
    orderId: string,
    paymentId: string,
    signature: string,
    secret: string
  ): boolean {
    return verifyRazorpayPaymentSignatureHmac(orderId, paymentId, signature, secret);
  }

  public verifyRazorpayWebhookSignature(
    rawBody: Buffer,
    signatureHeader: string,
    webhookSecret: string
  ): boolean {
    return verifyRazorpayWebhookSignatureHmac(rawBody, signatureHeader, webhookSecret);
  }

  public async getPlans(): Promise<PlanConfig[]> {
    await this.ensureDefaultPlansSeeded();
    const defaults = buildDefaultPlans();
    const snaps = await Promise.all([
      this.planRef('free').get(),
      this.planRef('pro').get(),
      this.planRef('business').get(),
    ]);
    return (['free', 'pro', 'business'] as const).map((id, i) => {
      const data = snaps[i].exists ? (snaps[i].data() as PlanConfig) : defaults[id];
      return {
        ...defaults[id],
        ...data,
        moduleDailyLimits: { ...defaults[id].moduleDailyLimits, ...(data.moduleDailyLimits || {}) },
        features: Array.isArray(data.features) ? [...data.features] : [...defaults[id].features],
      };
    });
  }

  public async getPlan(planId: PlanTier): Promise<PlanConfig> {
    await this.ensureDefaultPlansSeeded();
    const defaults = buildDefaultPlans();
    const snap = await this.planRef(planId).get();
    const data = snap.exists ? (snap.data() as PlanConfig) : defaults[planId];
    return {
      ...defaults[planId],
      ...data,
      moduleDailyLimits: { ...defaults[planId].moduleDailyLimits, ...(data.moduleDailyLimits || {}) },
      features: Array.isArray(data.features) ? [...data.features] : [...defaults[planId].features],
    };
  }

  private async ensureUserInTx(
    tx: Transaction,
    identity: VerifiedAuthIdentity,
    defaults: Record<PlanTier, PlanConfig>
  ): Promise<{
    userDoc: FirestoreUserDoc;
    wallet: UserWallet;
    subscription: UserSubscription;
  }> {
    const uRef = this.userRef(identity.uid);
    const wRef = this.walletRef(identity.uid);
    const sRef = this.subscriptionRef(identity.uid);
    const [uSnap, wSnap, sSnap] = await Promise.all([tx.get(uRef), tx.get(wRef), tx.get(sRef)]);

    const now = new Date().toISOString();
    const email = (identity.email || '').trim().toLowerCase();

    if (!uSnap.exists || !wSnap.exists || !sSnap.exists) {
      const freeSnap = await tx.get(this.planRef('free'));
      const freePlan = freeSnap.exists ? (freeSnap.data() as PlanConfig) : defaults.free;
      const initialCredits = freePlan.monthlyCredits;
      const adminCheck = this.checkAdminInTx(identity);

      const userDoc: FirestoreUserDoc = {
        uid: identity.uid,
        email,
        emailVerified: Boolean(identity.emailVerified),
        displayName: (identity.name || email.split('@')[0] || 'User').slice(0, 80),
        role: adminCheck.isAdmin ? 'admin' : 'user',
        createdAt: now,
        lastSeenAt: now,
        stats: {
          totalGenerations: 0,
          byModule: emptyModuleCounters(),
        },
        subscriptionPlanId: 'free',
        subscriptionStatus: 'active',
        subscriptionExpiresAt: null,
      };
      const wallet: UserWallet = {
        balance: initialCredits,
        lifetimeGranted: initialCredits,
        lifetimeUsed: 0,
        lifetimeRefunded: 0,
        updatedAt: now,
      };
      const subscription: UserSubscription = {
        planId: 'free',
        status: 'active',
        billingCycle: 'monthly',
        startedAt: now,
        expiresAt: null,
        source: 'default-free',
        autoRenew: false,
        updatedAt: now,
      };

      const grantTxId = makeId('tx');
      const grantTx: CreditTransaction = {
        id: grantTxId,
        uid: identity.uid,
        email,
        type: 'grant',
        amount: initialCredits,
        balanceAfter: initialCredits,
        reason: 'Free Plan initial AI credits',
        status: 'completed',
        actorUid: 'system',
        createdAt: now,
      };
      const regLogId = makeId('act');
      const regLog: ActivityEvent = {
        id: regLogId,
        type: 'user_registered',
        actorUid: identity.uid,
        targetUid: identity.uid,
        summary: `New user joined (${email || identity.uid}) on Free Plan (+${initialCredits} credits)`,
        createdAt: now,
      };

      tx.set(uRef, userDoc);
      tx.set(wRef, { ...wallet, ownerUid: identity.uid });
      tx.set(sRef, { ...subscription, ownerUid: identity.uid });
      tx.set(this.txRef(identity.uid, grantTxId), grantTx);
      tx.set(this.adminLogRef(regLogId), regLog);
      return { userDoc, wallet, subscription };
    }

    const userDoc = uSnap.data() as FirestoreUserDoc;
    const wallet = wSnap.data() as UserWallet;
    let subscription = sSnap.data() as UserSubscription;
    const adminCheck = this.checkAdminInTx(identity, userDoc.role);

    const updatedUser: FirestoreUserDoc = {
      ...userDoc,
      email: email || userDoc.email,
      emailVerified:
        typeof identity.emailVerified === 'boolean'
          ? identity.emailVerified
          : userDoc.emailVerified,
      displayName:
        identity.name && identity.name.trim()
          ? identity.name.trim().slice(0, 80)
          : userDoc.displayName,
      role: adminCheck.isAdmin ? 'admin' : userDoc.role,
      lastSeenAt: now,
    };

    const exp = this.evaluateExpiry(subscription);
    if (exp.expiredNow) {
      subscription = exp.nextSub;
      const logId = makeId('act');
      const log: ActivityEvent = {
        id: logId,
        type: 'subscription_expired',
        actorUid: 'system',
        targetUid: identity.uid,
        summary: `${updatedUser.email || identity.uid} ${(exp.prevPlan || 'paid').toUpperCase()} subscription expired — reverted to Free Plan.`,
        createdAt: now,
      };
      tx.set(sRef, { ...subscription, ownerUid: identity.uid });
      tx.set(this.adminLogRef(logId), log);
    }

    updatedUser.subscriptionPlanId = subscription.planId;
    updatedUser.subscriptionStatus = subscription.status;
    updatedUser.subscriptionExpiresAt = subscription.expiresAt;
    tx.set(uRef, updatedUser);

    return { userDoc: updatedUser, wallet, subscription };
  }

  public async syncUserFromAuth(identity: VerifiedAuthIdentity): Promise<UserRecord> {
    await this.ensureDefaultPlansSeeded();
    const defaults = buildDefaultPlans();
    const res = await this.getDb().runTransaction((tx) =>
      this.ensureUserInTx(tx, identity, defaults)
    );
    return {
      uid: res.userDoc.uid,
      email: res.userDoc.email,
      emailVerified: res.userDoc.emailVerified,
      displayName: res.userDoc.displayName,
      role: res.userDoc.role,
      createdAt: res.userDoc.createdAt,
      lastSeenAt: res.userDoc.lastSeenAt,
      wallet: {
        balance: res.wallet.balance,
        lifetimeGranted: res.wallet.lifetimeGranted,
        lifetimeUsed: res.wallet.lifetimeUsed,
        lifetimeRefunded: res.wallet.lifetimeRefunded,
        updatedAt: res.wallet.updatedAt,
      },
      subscription: { ...res.subscription },
      stats: {
        totalGenerations: res.userDoc.stats.totalGenerations,
        byModule: { ...emptyModuleCounters(), ...(res.userDoc.stats.byModule || {}) },
        daily: {},
      },
    };
  }

  public async getModuleUsageSnapshot(uid: string, module: SaasModuleKey) {
    await this.ensureDefaultPlansSeeded();
    const { dayKey, resetAt } = getUtcDayKey();
    const [plans, subSnap, walletSnap, dailySnap] = await Promise.all([
      this.getPlans(),
      this.subscriptionRef(uid).get(),
      this.walletRef(uid).get(),
      this.dailyRef(uid, dayKey).get(),
    ]);
    const planMap = Object.fromEntries(plans.map((p) => [p.id, p])) as Record<PlanTier, PlanConfig>;
    const rawSub = subSnap.exists ? (subSnap.data() as UserSubscription) : null;
    const planId: PlanTier = rawSub ? this.evaluateExpiry(rawSub).nextSub.planId : 'free';
    const plan = planMap[planId] || planMap.free;
    const bucket = dailySnap.exists
      ? (dailySnap.data() as DailyUsageBucket)
      : { total: 0, creditsUsed: 0, byModule: {} };
    const used = bucket.byModule?.[module] || 0;
    const limit = plan.moduleDailyLimits[module];
    const walletBalance = walletSnap.exists ? Number((walletSnap.data() as UserWallet).balance || 0) : 0;

    return {
      tier: planId,
      used,
      limit,
      remaining: Math.max(0, limit - used),
      tiers: {
        free: planMap.free.moduleDailyLimits[module],
        pro: planMap.pro.moduleDailyLimits[module],
        business: planMap.business.moduleDailyLimits[module],
      },
      resetAt,
      scope: 'server-persistent' as const,
      billingActive: this.getPaymentConfigStatus().paymentsEnabled,
      creditCost: DEFAULT_CREDIT_COSTS[module],
      walletBalance,
    };
  }

  public async getUserTransactions(uid: string, maxItems = 100): Promise<CreditTransaction[]> {
    const bounded = Math.max(1, Math.min(200, Math.floor(maxItems)));
    const snap = await this.getDb()
      .collection(FIRESTORE_COLLECTIONS.userRoot)
      .doc(uid)
      .collection(FIRESTORE_COLLECTIONS.transactionsSub)
      .orderBy('createdAt', 'desc')
      .limit(bounded)
      .get();
    return snap.docs.map((d) => d.data() as CreditTransaction);
  }

  public async getWalletSnapshot(identity: VerifiedAuthIdentity) {
    const user = await this.syncUserFromAuth(identity);
    const { dayKey, resetAt } = getUtcDayKey();
    const [plan, dailySnap, transactions, adminCheck] = await Promise.all([
      this.getPlan(user.subscription.planId),
      this.dailyRef(user.uid, dayKey).get(),
      this.getUserTransactions(user.uid, 50),
      this.isIdentityAdmin(identity),
    ]);
    const today = dailySnap.exists
      ? (dailySnap.data() as DailyUsageBucket)
      : { total: 0, creditsUsed: 0, byModule: {} };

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
        byModule: today.byModule || {},
      },
      totalGenerations: user.stats.totalGenerations,
      byModuleTotal: { ...user.stats.byModule },
      creditCosts: { ...DEFAULT_CREDIT_COSTS },
      transactions,
      paymentsStatus: this.getPaymentConfigStatus(),
    };
  }

  public async reserveCreditsForModule(
    identity: VerifiedAuthIdentity,
    module: SaasModuleKey,
    featureLabel: string
  ): Promise<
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
      }
  > {
    await this.ensureDefaultPlansSeeded();
    const defaults = buildDefaultPlans();
    const { dayKey } = getUtcDayKey();
    const cost = DEFAULT_CREDIT_COSTS[module];

    return this.getDb().runTransaction(async (tx) => {
      const { userDoc, wallet, subscription } = await this.ensureUserInTx(tx, identity, defaults);
      const planSnap = await tx.get(this.planRef(subscription.planId));
      const plan = planSnap.exists ? (planSnap.data() as PlanConfig) : defaults[subscription.planId];
      const dRef = this.dailyRef(identity.uid, dayKey);
      const dSnap = await tx.get(dRef);
      const bucket: DailyUsageBucket = dSnap.exists
        ? (dSnap.data() as DailyUsageBucket)
        : { total: 0, creditsUsed: 0, byModule: {} };

      const moduleUsed = bucket.byModule?.[module] || 0;
      const moduleLimit = plan.moduleDailyLimits[module];

      if (bucket.total >= plan.dailyLimit) {
        return {
          ok: false as const,
          httpStatus: 429,
          code: 'DAILY_LIMIT_REACHED',
          error: `आपकी आज की कुल दैनिक सीमा (${plan.dailyLimit} जनरेशन) पूरी हो गई है।`,
          walletBalance: wallet.balance,
          requiredCredits: cost,
        };
      }
      if (moduleUsed >= moduleLimit) {
        return {
          ok: false as const,
          httpStatus: 429,
          code: 'MODULE_DAILY_LIMIT_REACHED',
          error: `आपकी ${module} की आज की सीमा (${moduleLimit}/दिन) पूरी हो गई है।`,
          walletBalance: wallet.balance,
          requiredCredits: cost,
        };
      }
      if (wallet.balance < cost) {
        return {
          ok: false as const,
          httpStatus: 402,
          code: 'INSUFFICIENT_CREDITS',
          error: `अपर्याप्त AI Credits। इस अनुरोध के लिए ${cost} क्रेडिट चाहिए, आपके वॉलेट में ${wallet.balance} क्रेडिट शेष हैं।`,
          walletBalance: wallet.balance,
          requiredCredits: cost,
        };
      }

      const now = new Date().toISOString();
      const nextBalance = wallet.balance - cost;
      const nextWallet = {
        balance: nextBalance,
        lifetimeGranted: wallet.lifetimeGranted,
        lifetimeUsed: wallet.lifetimeUsed + cost,
        lifetimeRefunded: wallet.lifetimeRefunded,
        updatedAt: now,
        ownerUid: identity.uid,
      };
      const nextBucket: DailyUsageBucket = {
        total: bucket.total + 1,
        creditsUsed: bucket.creditsUsed + cost,
        byModule: {
          ...(bucket.byModule || {}),
          [module]: moduleUsed + 1,
        },
      };
      const nextStats = {
        totalGenerations: userDoc.stats.totalGenerations + 1,
        byModule: {
          ...emptyModuleCounters(),
          ...(userDoc.stats.byModule || {}),
          [module]: (userDoc.stats.byModule?.[module] || 0) + 1,
        },
      };
      const txId = makeId('tx');
      const ledgerTx: CreditTransaction = {
        id: txId,
        uid: identity.uid,
        email: userDoc.email,
        type: 'debit',
        amount: -cost,
        balanceAfter: nextBalance,
        module,
        feature: featureLabel.slice(0, 80),
        reason: `${featureLabel} (${module})`,
        status: 'reserved',
        actorUid: identity.uid,
        createdAt: now,
      };

      tx.set(this.walletRef(identity.uid), nextWallet);
      tx.set(dRef, nextBucket);
      tx.set(this.userRef(identity.uid), { ...userDoc, stats: nextStats, lastSeenAt: now });
      tx.set(this.txRef(identity.uid, txId), ledgerTx);

      return {
        ok: true as const,
        txId,
        cost,
        dayKey,
        walletBalance: nextBalance,
        moduleUsed: moduleUsed + 1,
        moduleLimit,
      };
    });
  }

  public async completeCreditReservation(uid: string, txId: string): Promise<void> {
    const ref = this.txRef(uid, txId);
    await this.getDb().runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return;
      const data = snap.data() as CreditTransaction;
      if (data.status === 'reserved') {
        tx.update(ref, { status: 'completed' });
      }
    });
  }

  public async refundCreditReservation(
    uid: string,
    txId: string,
    module: SaasModuleKey,
    dayKey: string,
    reason: string
  ): Promise<void> {
    const tRef = this.txRef(uid, txId);
    const wRef = this.walletRef(uid);
    const uRef = this.userRef(uid);
    const dRef = this.dailyRef(uid, dayKey);

    await this.getDb().runTransaction(async (tx) => {
      const [tSnap, wSnap, uSnap, dSnap] = await Promise.all([
        tx.get(tRef),
        tx.get(wRef),
        tx.get(uRef),
        tx.get(dRef),
      ]);
      if (!tSnap.exists || !wSnap.exists || !uSnap.exists) return;
      const debitTx = tSnap.data() as CreditTransaction;
      // Strict guard: only pending 'reserved' transactions can ever be refunded.
      if (debitTx.status !== 'reserved') return;

      const wallet = wSnap.data() as UserWallet;
      const userDoc = uSnap.data() as FirestoreUserDoc;
      const refundAmount = Math.abs(debitTx.amount);
      const now = new Date().toISOString();
      const nextBalance = wallet.balance + refundAmount;

      tx.update(tRef, { status: 'refunded' });
      tx.set(wRef, {
        balance: nextBalance,
        lifetimeGranted: wallet.lifetimeGranted,
        lifetimeUsed: Math.max(0, wallet.lifetimeUsed - refundAmount),
        lifetimeRefunded: wallet.lifetimeRefunded + refundAmount,
        updatedAt: now,
        ownerUid: uid,
      });
      tx.set(uRef, {
        ...userDoc,
        stats: {
          totalGenerations: Math.max(0, userDoc.stats.totalGenerations - 1),
          byModule: {
            ...emptyModuleCounters(),
            ...(userDoc.stats.byModule || {}),
            [module]: Math.max(0, (userDoc.stats.byModule?.[module] || 0) - 1),
          },
        },
      });
      if (dSnap.exists) {
        const b = dSnap.data() as DailyUsageBucket;
        tx.set(dRef, {
          total: Math.max(0, b.total - 1),
          creditsUsed: Math.max(0, b.creditsUsed - refundAmount),
          byModule: {
            ...(b.byModule || {}),
            [module]: Math.max(0, (b.byModule?.[module] || 0) - 1),
          },
        });
      }

      const refundId = makeId('tx');
      const refundTx: CreditTransaction = {
        id: refundId,
        uid,
        email: userDoc.email,
        type: 'refund',
        amount: refundAmount,
        balanceAfter: nextBalance,
        module,
        feature: debitTx.feature,
        reason: `Auto-refund: ${reason.slice(0, 140)}`,
        status: 'completed',
        refId: txId,
        actorUid: 'system',
        createdAt: now,
      };
      tx.set(this.txRef(uid, refundId), refundTx);
    });
  }

  // ---- Admin Operations ----

  public async getAdminOverview() {
    await this.ensureDefaultPlansSeeded();
    const [usersSnap, plans, logsSnap] = await Promise.all([
      this.getDb().collection(FIRESTORE_COLLECTIONS.users).limit(1000).get(),
      this.getPlans(),
      this.getDb()
        .collection(FIRESTORE_COLLECTIONS.adminLogs)
        .orderBy('createdAt', 'desc')
        .limit(40)
        .get(),
    ]);

    let freeUsers = 0;
    let proUsers = 0;
    let businessUsers = 0;
    let activePaidSubscriptions = 0;
    let expiredSubscriptions = 0;
    let totalGenerations = 0;
    let totalCreditsInCirculation = 0;
    let totalCreditsUsed = 0;

    const walletSnaps = await Promise.all(usersSnap.docs.map((d) => this.walletRef(d.id).get()));
    usersSnap.docs.forEach((doc, idx) => {
      const u = doc.data() as FirestoreUserDoc;
      if (u.subscriptionPlanId === 'pro') proUsers++;
      else if (u.subscriptionPlanId === 'business') businessUsers++;
      else freeUsers++;

      if (u.subscriptionPlanId !== 'free' && u.subscriptionStatus === 'active') {
        activePaidSubscriptions++;
      }
      if (u.subscriptionStatus === 'expired') {
        expiredSubscriptions++;
      }
      totalGenerations += u.stats?.totalGenerations || 0;
      if (walletSnaps[idx].exists) {
        const w = walletSnaps[idx].data() as UserWallet;
        totalCreditsInCirculation += w.balance || 0;
        totalCreditsUsed += w.lifetimeUsed || 0;
      }
    });

    const dailyStats: Array<{ dayKey: string; generations: number; creditsUsed: number }> = [];
    const now = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
      dailyStats.push({ dayKey: d.toISOString().slice(0, 10), generations: 0, creditsUsed: 0 });
    }

    return {
      totalUsers: usersSnap.size,
      freeUsers,
      proUsers,
      businessUsers,
      activePaidSubscriptions,
      expiredSubscriptions,
      totalGenerations,
      totalCreditsInCirculation,
      totalCreditsUsed,
      dailyStats,
      plans,
      recentActivity: logsSnap.docs.map((d) => d.data() as ActivityEvent),
      paymentsStatus: this.getPaymentConfigStatus(),
      persistenceAvailable: true,
    };
  }

  public async listAdminUsers(options?: { search?: string; planFilter?: string; limit?: number }) {
    const search = (options?.search || '').trim().toLowerCase();
    const planFilter = (options?.planFilter || 'all').trim().toLowerCase();
    const maxItems = Math.max(1, Math.min(200, options?.limit || 100));

    let query: FirebaseFirestore.Query = this.getDb().collection(FIRESTORE_COLLECTIONS.users);
    if (planFilter === 'free' || planFilter === 'pro' || planFilter === 'business') {
      query = query.where('subscriptionPlanId', '==', planFilter);
    }
    const snap = await query.orderBy('lastSeenAt', 'desc').limit(maxItems).get();

    const filteredDocs = snap.docs.filter((d) => {
      if (!search) return true;
      const u = d.data() as FirestoreUserDoc;
      return `${u.email} ${u.displayName} ${u.uid}`.toLowerCase().includes(search);
    });

    const [wallets, subs] = await Promise.all([
      Promise.all(filteredDocs.map((d) => this.walletRef(d.id).get())),
      Promise.all(filteredDocs.map((d) => this.subscriptionRef(d.id).get())),
    ]);

    return filteredDocs.map((d, idx) => {
      const u = d.data() as FirestoreUserDoc;
      const w = wallets[idx].exists ? (wallets[idx].data() as UserWallet) : null;
      const s = subs[idx].exists ? (subs[idx].data() as UserSubscription) : null;
      return {
        uid: u.uid,
        email: u.email,
        emailVerified: u.emailVerified,
        displayName: u.displayName,
        role: u.role,
        createdAt: u.createdAt,
        lastSeenAt: u.lastSeenAt,
        wallet: w
          ? {
              balance: w.balance,
              lifetimeGranted: w.lifetimeGranted,
              lifetimeUsed: w.lifetimeUsed,
              lifetimeRefunded: w.lifetimeRefunded,
              updatedAt: w.updatedAt,
            }
          : { balance: 0, lifetimeGranted: 0, lifetimeUsed: 0, lifetimeRefunded: 0, updatedAt: u.lastSeenAt },
        subscription: s
          ? { ...s }
          : {
              planId: u.subscriptionPlanId,
              status: u.subscriptionStatus,
              billingCycle: 'monthly' as const,
              startedAt: u.createdAt,
              expiresAt: u.subscriptionExpiresAt,
              source: 'default-free' as const,
              autoRenew: false,
              updatedAt: u.lastSeenAt,
            },
        totalGenerations: u.stats?.totalGenerations || 0,
      };
    });
  }

  public async getRecentTransactions(limit = 100): Promise<CreditTransaction[]> {
    const bounded = Math.max(1, Math.min(300, Math.floor(limit)));
    const snap = await this.getDb()
      .collectionGroup(FIRESTORE_COLLECTIONS.transactionsSub)
      .orderBy('createdAt', 'desc')
      .limit(bounded)
      .get();
    return snap.docs.map((d) => d.data() as CreditTransaction);
  }

  public async adminUpdatePlanConfig(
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
  ): Promise<PlanConfig> {
    await this.ensureDefaultPlansSeeded();
    const defaults = buildDefaultPlans();
    const ref = this.planRef(planId);
    return this.getDb().runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const plan: PlanConfig = snap.exists
        ? { ...(snap.data() as PlanConfig) }
        : { ...defaults[planId] };
      plan.moduleDailyLimits = { ...defaults[planId].moduleDailyLimits, ...(plan.moduleDailyLimits || {}) };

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
        for (const k of ['chat', 'poster', 'image', 'social', 'business', 'whatsapp'] as const) {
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
      const now = new Date().toISOString();
      plan.updatedAt = now;
      plan.updatedBy = adminUid;

      const logId = makeId('act');
      tx.set(ref, plan);
      tx.set(this.adminLogRef(logId), {
        id: logId,
        type: 'plan_updated',
        actorUid: adminUid,
        summary: `Updated ${plan.name} (₹${plan.monthlyPriceInr}/mo, ${plan.monthlyCredits} credits, ${plan.dailyLimit}/day)`,
        createdAt: now,
      } satisfies ActivityEvent);
      return plan;
    });
  }

  public async adminAdjustUserCredits(
    adminUid: string,
    targetUid: string,
    delta: number,
    reason: string
  ): Promise<Pick<UserRecord, 'uid' | 'email' | 'wallet' | 'subscription' | 'role'>> {
    if (!Number.isFinite(delta) || !Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 100000) {
      throw new Error('Credit adjustment must be a non-zero integer between -100000 and +100000.');
    }
    const uRef = this.userRef(targetUid);
    const wRef = this.walletRef(targetUid);
    const sRef = this.subscriptionRef(targetUid);

    return this.getDb().runTransaction(async (tx) => {
      const [uSnap, wSnap, sSnap] = await Promise.all([tx.get(uRef), tx.get(wRef), tx.get(sRef)]);
      if (!uSnap.exists || !wSnap.exists) throw new Error('User not found');
      const userDoc = uSnap.data() as FirestoreUserDoc;
      const wallet = wSnap.data() as UserWallet;
      const sub = sSnap.exists ? (sSnap.data() as UserSubscription) : null;

      const nextBalance = wallet.balance + delta;
      if (nextBalance < 0) {
        throw new Error(`Cannot reduce balance below 0 (current: ${wallet.balance}).`);
      }
      const now = new Date().toISOString();
      const nextWallet: UserWallet = {
        balance: nextBalance,
        lifetimeGranted: delta > 0 ? wallet.lifetimeGranted + delta : wallet.lifetimeGranted,
        lifetimeUsed: wallet.lifetimeUsed,
        lifetimeRefunded: wallet.lifetimeRefunded,
        updatedAt: now,
      };
      const txId = makeId('tx');
      const logId = makeId('act');

      tx.set(wRef, { ...nextWallet, ownerUid: targetUid });
      tx.set(this.txRef(targetUid, txId), {
        id: txId,
        uid: targetUid,
        email: userDoc.email,
        type: 'admin_adjust',
        amount: delta,
        balanceAfter: nextBalance,
        reason: reason.trim().slice(0, 200) || 'Admin credit adjustment',
        status: 'completed',
        actorUid: adminUid,
        createdAt: now,
      } satisfies CreditTransaction);
      tx.set(this.adminLogRef(logId), {
        id: logId,
        type: 'credits_adjusted',
        actorUid: adminUid,
        targetUid,
        summary: `Adjusted ${userDoc.email || targetUid} credits by ${delta > 0 ? '+' : ''}${delta} (balance: ${nextBalance})`,
        createdAt: now,
      } satisfies ActivityEvent);

      return {
        uid: targetUid,
        email: userDoc.email,
        wallet: nextWallet,
        subscription: sub || {
          planId: userDoc.subscriptionPlanId,
          status: userDoc.subscriptionStatus,
          billingCycle: 'monthly',
          startedAt: userDoc.createdAt,
          expiresAt: userDoc.subscriptionExpiresAt,
          source: 'default-free',
          autoRenew: false,
          updatedAt: now,
        },
        role: userDoc.role,
      };
    });
  }

  public async adminUpdateUserSubscription(
    adminUid: string,
    targetUid: string,
    options: {
      planId: PlanTier;
      status?: SubscriptionStatus;
      durationDays?: number;
      grantPlanCredits?: boolean;
      note?: string;
    }
  ): Promise<Pick<UserRecord, 'uid' | 'email' | 'wallet' | 'subscription' | 'role'>> {
    await this.ensureDefaultPlansSeeded();
    const defaults = buildDefaultPlans();
    const uRef = this.userRef(targetUid);
    const wRef = this.walletRef(targetUid);
    const sRef = this.subscriptionRef(targetUid);
    const pRef = this.planRef(options.planId);

    return this.getDb().runTransaction(async (tx) => {
      const [uSnap, wSnap, pSnap] = await Promise.all([tx.get(uRef), tx.get(wRef), tx.get(pRef)]);
      if (!uSnap.exists || !wSnap.exists) throw new Error('User not found');
      const userDoc = uSnap.data() as FirestoreUserDoc;
      let wallet = wSnap.data() as UserWallet;
      const plan = pSnap.exists ? (pSnap.data() as PlanConfig) : defaults[options.planId];

      const nowDate = new Date();
      const now = nowDate.toISOString();
      const days =
        options.planId === 'free'
          ? null
          : Math.max(1, Math.min(365, Math.round(options.durationDays || 30)));
      const expiresAt =
        days === null ? null : new Date(nowDate.getTime() + days * 86400_000).toISOString();
      const status: SubscriptionStatus = options.status || 'active';

      const nextSub: UserSubscription = {
        planId: options.planId,
        status,
        billingCycle: 'monthly',
        startedAt: now,
        expiresAt,
        source: options.planId === 'free' ? 'default-free' : 'admin-grant',
        autoRenew: false,
        updatedAt: now,
      };

      tx.set(sRef, { ...nextSub, ownerUid: targetUid });
      tx.update(uRef, {
        subscriptionPlanId: nextSub.planId,
        subscriptionStatus: nextSub.status,
        subscriptionExpiresAt: nextSub.expiresAt,
      });

      if (options.grantPlanCredits && plan.monthlyCredits > 0) {
        wallet = {
          balance: wallet.balance + plan.monthlyCredits,
          lifetimeGranted: wallet.lifetimeGranted + plan.monthlyCredits,
          lifetimeUsed: wallet.lifetimeUsed,
          lifetimeRefunded: wallet.lifetimeRefunded,
          updatedAt: now,
        };
        const txId = makeId('tx');
        tx.set(wRef, { ...wallet, ownerUid: targetUid });
        tx.set(this.txRef(targetUid, txId), {
          id: txId,
          uid: targetUid,
          email: userDoc.email,
          type: 'grant',
          amount: plan.monthlyCredits,
          balanceAfter: wallet.balance,
          reason: `${plan.name} credit grant (${options.note?.trim().slice(0, 100) || 'Admin'})`,
          status: 'completed',
          actorUid: adminUid,
          createdAt: now,
        } satisfies CreditTransaction);
      }

      const logId = makeId('act');
      tx.set(this.adminLogRef(logId), {
        id: logId,
        type: 'subscription_changed',
        actorUid: adminUid,
        targetUid,
        summary: `Set ${userDoc.email || targetUid} to ${plan.name} (${status}${expiresAt ? `, expires ${expiresAt.slice(0, 10)}` : ''})`,
        createdAt: now,
      } satisfies ActivityEvent);

      return {
        uid: targetUid,
        email: userDoc.email,
        wallet,
        subscription: nextSub,
        role: userDoc.role,
      };
    });
  }

  public async adminUpdateUserRole(
    adminUid: string,
    targetUid: string,
    role: UserRole
  ): Promise<Pick<UserRecord, 'uid' | 'email' | 'role'>> {
    if (adminUid === targetUid && role !== 'admin') {
      throw new Error('Cannot remove your own admin role.');
    }
    const uRef = this.userRef(targetUid);
    return this.getDb().runTransaction(async (tx) => {
      const snap = await tx.get(uRef);
      if (!snap.exists) throw new Error('User not found');
      const userDoc = snap.data() as FirestoreUserDoc;
      if (role !== 'admin') {
        const targetEmail = (userDoc.email || '').trim().toLowerCase();
        if (
          getAdminUidsFromEnv().has(targetUid) ||
          (targetEmail && getAdminEmailsFromEnv().has(targetEmail))
        ) {
          throw new Error(
            'Cannot demote a bootstrap admin configured in server environment (ADMIN_EMAILS/ADMIN_UIDS).'
          );
        }
      }
      const now = new Date().toISOString();
      tx.update(uRef, { role });
      const logId = makeId('act');
      tx.set(this.adminLogRef(logId), {
        id: logId,
        type: 'role_changed',
        actorUid: adminUid,
        targetUid,
        summary: `Changed ${userDoc.email || targetUid} role to ${role}`,
        createdAt: now,
      } satisfies ActivityEvent);
      return { uid: targetUid, email: userDoc.email, role };
    });
  }

  // ---- Payment Preparation & Idempotent Verification (strictly gated by ENABLE_PAYMENTS=false) ----

  public async recordPreparedPaymentOrder(
    order: Omit<PaymentOrderRecord, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<PaymentOrderRecord> {
    const now = new Date().toISOString();
    const rec: PaymentOrderRecord = {
      id: makeId('ord'),
      createdAt: now,
      updatedAt: now,
      ...order,
    };
    await this.orderRef(order.orderId).set(rec);
    return rec;
  }

  public async hasProcessedWebhookEvent(eventId: string): Promise<boolean> {
    if (!eventId) return false;
    const snap = await this.webhookEventRef(eventId).get();
    return snap.exists;
  }

  public async markWebhookEventProcessed(eventId: string): Promise<void> {
    if (!eventId) return;
    await this.webhookEventRef(eventId).set(
      { eventId, processedAt: new Date().toISOString() },
      { merge: true }
    );
  }

  public async applyVerifiedPayment(
    orderId: string,
    paymentId: string,
    expectedUid?: string
  ): Promise<PaymentOrderRecord | null> {
    await this.ensureDefaultPlansSeeded();
    const defaults = buildDefaultPlans();
    const oRef = this.orderRef(orderId);

    return this.getDb().runTransaction(async (tx) => {
      const oSnap = await tx.get(oRef);
      if (!oSnap.exists) return null;
      const order = oSnap.data() as PaymentOrderRecord;
      if (expectedUid && order.uid !== expectedUid) return null;
      if (order.status === 'verified') return order;

      const uRef = this.userRef(order.uid);
      const wRef = this.walletRef(order.uid);
      const sRef = this.subscriptionRef(order.uid);
      const pRef = this.planRef(order.planId);
      const [uSnap, wSnap, pSnap] = await Promise.all([tx.get(uRef), tx.get(wRef), tx.get(pRef)]);
      if (!uSnap.exists || !wSnap.exists) return null;

      const userDoc = uSnap.data() as FirestoreUserDoc;
      const wallet = wSnap.data() as UserWallet;
      const plan = pSnap.exists ? (pSnap.data() as PlanConfig) : defaults[order.planId];

      const nowDate = new Date();
      const now = nowDate.toISOString();
      const expiresAt = new Date(nowDate.getTime() + 30 * 86400_000).toISOString();

      const updatedOrder: PaymentOrderRecord = {
        ...order,
        status: 'verified',
        paymentId,
        updatedAt: now,
      };
      const nextSub: UserSubscription = {
        planId: order.planId,
        status: 'active',
        billingCycle: 'monthly',
        startedAt: now,
        expiresAt,
        source: 'verified-payment',
        autoRenew: false,
        updatedAt: now,
      };
      const nextBalance = wallet.balance + plan.monthlyCredits;
      const txId = makeId('tx');
      const logId = makeId('act');

      tx.set(oRef, updatedOrder);
      tx.set(sRef, { ...nextSub, ownerUid: order.uid });
      tx.update(uRef, {
        subscriptionPlanId: nextSub.planId,
        subscriptionStatus: nextSub.status,
        subscriptionExpiresAt: nextSub.expiresAt,
      });
      tx.set(wRef, {
        balance: nextBalance,
        lifetimeGranted: wallet.lifetimeGranted + plan.monthlyCredits,
        lifetimeUsed: wallet.lifetimeUsed,
        lifetimeRefunded: wallet.lifetimeRefunded,
        updatedAt: now,
        ownerUid: order.uid,
      });
      tx.set(this.txRef(order.uid, txId), {
        id: txId,
        uid: order.uid,
        email: userDoc.email,
        type: 'payment_credit',
        amount: plan.monthlyCredits,
        balanceAfter: nextBalance,
        reason: `Verified Razorpay payment ${paymentId} for ${plan.name}`,
        status: 'completed',
        refId: orderId,
        actorUid: 'system',
        createdAt: now,
      } satisfies CreditTransaction);
      tx.set(this.adminLogRef(logId), {
        id: logId,
        type: 'payment_verified',
        actorUid: 'system',
        targetUid: order.uid,
        summary: `Verified payment ${paymentId} — activated ${plan.name} (+${plan.monthlyCredits} credits)`,
        createdAt: now,
      } satisfies ActivityEvent);

      return updatedOrder;
    });
  }
}
