import { getFirebaseAdminConfigStatus } from './firebaseAdmin.ts';
import { FirestoreSaasStore } from './firestoreSaasStore.ts';
import { saasStore as jsonSaasStore, type SaasStore } from './saasStore.ts';

export type SaasStoreBackendMode = 'json' | 'firestore';

export function resolveSaasStoreBackend(): SaasStoreBackendMode {
  const raw = String(process.env.SAAS_STORE_BACKEND || 'json').trim().toLowerCase();
  if (raw === 'firestore') return 'firestore';
  return 'json';
}

export function getSaasStoreStatus() {
  const requestedBackend = resolveSaasStoreBackend();
  const firebaseAdmin = getFirebaseAdminConfigStatus();
  return {
    backend: requestedBackend,
    firebaseAdminConfigured: firebaseAdmin.configured,
    firebaseAdminSource: firebaseAdmin.source,
    firebaseProjectId: firebaseAdmin.projectId,
    firebaseDatabaseId: firebaseAdmin.databaseId,
    ...(firebaseAdmin.reason ? { firebaseAdminReason: firebaseAdmin.reason } : {}),
  };
}

let cachedFirestoreStore: FirestoreSaasStore | null = null;

/**
 * Returns the active SaaS store behind the SAAS_STORE_BACKEND feature flag.
 * Defaults strictly to 'json'. Refuses to silently fall back if 'firestore'
 * is explicitly selected without valid Service Account credentials.
 */
export function getActiveSaasStore(): SaasStore | FirestoreSaasStore {
  const backend = resolveSaasStoreBackend();
  if (backend === 'firestore') {
    const status = getFirebaseAdminConfigStatus();
    if (!status.configured) {
      throw new Error(
        `SAAS_STORE_BACKEND=firestore cannot start without valid Firebase Service Account credentials: ${status.reason}`
      );
    }
    if (!cachedFirestoreStore) {
      cachedFirestoreStore = new FirestoreSaasStore();
    }
    return cachedFirestoreStore;
  }
  return jsonSaasStore;
}
